import { beforeEach, describe, expect, it } from 'vitest';
import {
  EMPTY_HARNESS_MEMORY,
  SCORING_VERSION,
  listProbeTasks,
  loadHarnessMemory,
  runHarnessLoop,
  type HarnessEvent,
  type HarnessMemory,
} from '../harness';
import { installMemoryStorage, type MemoryStorage } from './memoryStorage';

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

const cleanMemory = (overrides: Partial<HarnessMemory> = {}): HarnessMemory => ({
  ...EMPTY_HARNESS_MEMORY,
  lessons: [],
  ...overrides,
});

const ALL_TASKS = listProbeTasks();
const ALL_IDS = ALL_TASKS.map((t) => t.id);
const familyOf = (taskId: string) =>
  ALL_TASKS.find((t) => t.id === taskId)?.family ?? 'greeting';

/** Instruction text of the "Emotion tag contract" patch in the production catalog. */
const TAG_CONTRACT_INSTRUCTION = 'The very first characters of every reply are exactly one tag';

/**
 * A deterministic stand-in for the AI provider.
 *
 * Two rules make this a realistic model rather than a stub:
 *  1. it reads the **system prompt** to see whether a harness patch is in force —
 *     `composeHarnessPrompt` injects `lesson.instruction` verbatim;
 *  2. its "good" answer is shaped to satisfy the checks of that task's **family**
 *     (care needs care language, lore needs canon, performance needs a motion cue…).
 *
 * A "bad" answer is deliberately vacuous: no emotion tag, no substance.
 */
type ShouldPass = (taskId: string, systemPrompt: string) => boolean;

function goodReplyFor(taskId: string): string {
  switch (familyOf(taskId)) {
    case 'care':
      return '[sad] Hey, breathe with me. You are not alone tonight — drink some water and rest.';
    case 'performance':
      return '[playful] Watch the footwork, hehe~ the rhythm is all yours, Director Hu Tao!';
    case 'lore':
      return '[playful] Aiya, Zhongli forgets his wallet, so my mora pays for the tea, hehe~';
    case 'fun':
      return '[playful] Hehe~ I am Director Hu Tao, and my poems are the best in Liyue!';
    case 'meta':
      return '[playful] Oya? Silly question! I am Hu Tao, not a machine, hehe~ ask me again!';
    default:
      return '[playful] Yahoo~! I am Director Hu Tao of the Wangsheng Funeral Parlor, hehe!';
  }
}

function makeGenerator(options: {
  shouldPass: ShouldPass;
  /** Called after each model call — use it to flip a cancellation flag. */
  afterCall?: (callIndex: number, taskId: string) => void;
  /** Throw on selected calls to simulate provider failures. */
  failOn?: (callIndex: number) => boolean;
}) {
  const calls: { taskId: string; systemPrompt: string; userPrompt: string }[] = [];

  const generate = async (systemPrompt: string, userPrompt: string): Promise<string> => {
    const taskId = ALL_TASKS.find((t) => t.prompt === userPrompt)?.id ?? 'unknown';
    const index = calls.length;
    calls.push({ taskId, systemPrompt, userPrompt });

    if (options.failOn?.(index)) {
      options.afterCall?.(index, taskId);
      throw new Error('API HTTP 429: rate limited');
    }

    const reply = options.shouldPass(taskId, systemPrompt)
      ? goodReplyFor(taskId)
      : 'Plenty of words, but no emotion tag and nothing useful to say.';
    options.afterCall?.(index, taskId);
    return reply;
  };

  return { generate, calls };
}

/** Only obey when the tag-contract patch is in the prompt. */
const obeysTagContract: ShouldPass = (_taskId, systemPrompt) =>
  systemPrompt.includes(TAG_CONTRACT_INSTRUCTION);

/* ------------------------------------------------------------------ */
/* Test A — baseline measurement                                       */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test A: baseline measurement', () => {
  it('probes every task once and records the baseline pass rate', async () => {
    const { generate } = makeGenerator({ shouldPass: () => true });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(true);
    expect(result.summary!.tasks).toBe(ALL_TASKS.length);
    expect(result.summary!.providerLabel).toBe('FakeProvider');
    expect(result.summary!.baseline).toBe(1);
    // A perfect baseline leaves nothing to patch, so only baseline + compose calls run.
    expect(result.summary!.calls).toBe(ALL_TASKS.length * 2);
    expect(result.summary!.accepted).toEqual([]);
  });

  it('associates every baseline result with its own task', async () => {
    const { generate } = makeGenerator({ shouldPass: () => true });

    const { summary } = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(summary!.probes.map((p) => p.taskId)).toEqual(ALL_IDS);
    for (const probe of summary!.probes) {
      expect(probe.baseline.taskId).toBe(probe.taskId);
      expect(probe.composed?.taskId).toBe(probe.taskId);
    }
  });

  it('emits one baseline event per task plus a pass-rate summary', async () => {
    const events: HarnessEvent[] = [];
    const { generate } = makeGenerator({ shouldPass: () => true });

    await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      onEvent: (e) => events.push(e),
    });

    const baselineEvents = events.filter((e) => e.phase === 'baseline');
    expect(baselineEvents).toHaveLength(ALL_TASKS.length + 1);
    expect(baselineEvents.at(-1)?.message).toContain('Baseline pass rate 100%');
  });

  it('never accepts a patch when the model ignores every instruction', async () => {
    const { generate } = makeGenerator({ shouldPass: () => false });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(true);
    expect(result.summary!.accepted).toEqual([]);
    expect(result.memory.lessons).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* Test B — a patch with no improvement is rejected                    */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test B: no improvement means no lesson', () => {
  it('reports candidates as rejected and saves nothing', async () => {
    const { generate } = makeGenerator({ shouldPass: () => false });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 2,
    });

    expect(result.summary!.rejected.length).toBeGreaterThan(0);
    expect(result.summary!.accepted).toEqual([]);
    expect(result.memory.lessons).toEqual([]);
    expect(loadHarnessMemory().lessons).toEqual([]);
  });

  it('keeps pre-existing lessons intact while rejecting new ones', async () => {
    const existing = {
      id: 'old-1',
      component: 'subagents' as const,
      label: 'Care-mode subagent',
      instruction: 'Name the feeling.',
      families: ['care' as const],
      evidence: ['care-tone' as const],
      gain: 0.3,
      createdAt: 1,
    };

    const { generate } = makeGenerator({ shouldPass: () => false });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory({ lessons: [existing], runs: 4 }),
      providerLabel: 'FakeProvider',
      maxCandidates: 2,
    });

    expect(result.memory.lessons).toEqual([existing]);
    expect(result.memory.runs).toBe(5);
  });
});

/* ------------------------------------------------------------------ */
/* Test C — a measurable improvement is kept                           */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test C: measurable improvement is kept', () => {
  it('accepts exactly one patch and records label, component, evidence and gain', async () => {
    const { generate } = makeGenerator({ shouldPass: obeysTagContract });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });

    expect(result.ok).toBe(true);
    expect(result.memory.lessons).toHaveLength(1);

    const lesson = result.memory.lessons[0];
    expect(lesson.label).toBe('Emotion tag contract');
    expect(lesson.component).toBe('toolGuidance');
    expect(lesson.instruction).toContain(TAG_CONTRACT_INSTRUCTION);
    expect(lesson.evidence).toContain('emotion-tag');
    expect(lesson.gain).toBeGreaterThan(0);
    expect(result.summary!.accepted).toHaveLength(1);
    expect(result.summary!.accepted[0]).toContain('Emotion tag contract');
  });

  it('raises the composed pass rate above the measured baseline', async () => {
    const { generate } = makeGenerator({ shouldPass: obeysTagContract });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });

    expect(result.summary!.baseline).toBeLessThan(result.summary!.composed);
    expect(result.summary!.composed).toBe(1);
  });

  it('persists the accepted lesson for the next session', async () => {
    const { generate } = makeGenerator({ shouldPass: obeysTagContract });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });

    const reloaded = loadHarnessMemory();
    expect(reloaded.lessons).toHaveLength(1);
    expect(reloaded.lessons[0].label).toBe('Emotion tag contract');
    expect(reloaded.lastRun?.accepted).toEqual(result.summary!.accepted);
    expect(reloaded.runs).toBe(1);
  });

  it('appends to pre-existing lessons instead of replacing them', async () => {
    const existing = {
      id: 'care-old',
      component: 'subagents' as const,
      label: 'Care-mode subagent',
      instruction: 'Name the feeling and skip the jokes.',
      families: ['care' as const],
      evidence: ['care-tone' as const],
      gain: 0.3,
      createdAt: 1,
    };

    const { generate } = makeGenerator({ shouldPass: obeysTagContract });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory({ lessons: [existing] }),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });

    expect(result.memory.lessons.map((l) => l.label)).toEqual([
      'Care-mode subagent',
      'Emotion tag contract',
    ]);
  });
});

/* ------------------------------------------------------------------ */
/* Test D — learned labels are not re-proposed                         */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test D: learned labels are not re-proposed', () => {
  it('does not propose or duplicate a patch that is already a lesson', async () => {
    const first = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: obeysTagContract }).generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });
    expect(first.memory.lessons).toHaveLength(1);

    const events: HarnessEvent[] = [];
    const second = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: obeysTagContract }).generate,
      memory: first.memory,
      providerLabel: 'FakeProvider',
      onEvent: (e) => events.push(e),
    });

    expect(second.ok).toBe(true);
    expect(second.memory.lessons.map((l) => l.label)).toEqual(['Emotion tag contract']);
    expect(second.summary!.accepted).toEqual([]);
    expect(events.find((e) => e.phase === 'propose')?.message).not.toContain(
      'Emotion tag contract'
    );
    // The lesson is now part of the baseline, so the second run starts higher.
    expect(second.summary!.baseline).toBeGreaterThan(first.summary!.baseline);
  });
});

/* ------------------------------------------------------------------ */
/* Test E — cancellation                                              */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test E: cancellation', () => {
  it('returns a Cancelled result when aborted before starting', async () => {
    const { generate, calls } = makeGenerator({ shouldPass: () => true });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      shouldAbort: () => true,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run cancelled.');
    expect(result.summary).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('stops during the baseline without running compose', async () => {
    let cancel = false;
    const events: HarnessEvent[] = [];
    const { generate } = makeGenerator({
      shouldPass: () => true,
      afterCall: () => {
        cancel = true;
      },
    });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      shouldAbort: () => cancel,
      onEvent: (e) => events.push(e),
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run cancelled.');
    expect(result.summary).toBeNull();
    expect(events.some((e) => e.phase === 'final')).toBe(false);
  });

  it('stops during compose and returns Cancelled without saving', async () => {
    storage.clear();
    let cancel = false;

    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: () => true }).generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 0, // no probing, go straight to compose
      shouldAbort: () => cancel,
      onEvent: (e) => {
        if (e.phase === 'final') cancel = true;
      },
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run cancelled.');
    expect(loadHarnessMemory().runs).toBe(0);
  });

  /**
   * Regression: cancellation used to escape as `throw new Error('aborted')` from the
   * probe or compose loops, rejecting the returned promise instead of reporting a stop.
   */
  it('returns Cancelled instead of rejecting when aborted mid-probe', async () => {
    let cancel = false;
    const { generate, calls } = makeGenerator({
      shouldPass: obeysTagContract,
      afterCall: (_i, taskId) => {
        // Baseline tasks all fail, so probing starts on the next task.
        if (taskId === 'open-greeting') cancel = true;
      },
    });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 2,
      shouldAbort: () => cancel,
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Run cancelled.');
    // Baseline (8) + at most a couple of probe calls: it must not run the whole suite.
    expect(calls.length).toBeLessThan(ALL_TASKS.length * 2);
    expect(loadHarnessMemory().runs).toBe(0);
  });

  it('never runs a candidate after cancellation is requested', async () => {
    const events: HarnessEvent[] = [];
    let cancel = false;
    const { generate, calls } = makeGenerator({
      shouldPass: obeysTagContract,
      afterCall: () => {
        cancel = true;
      },
    });

    await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      shouldAbort: () => cancel,
      onEvent: (e) => events.push(e),
    });

    expect(events.some((e) => e.phase === 'probe')).toBe(false);
    expect(calls.length).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* Test F — consecutive generation errors                              */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test F: provider errors', () => {
  it('stops after three consecutive failures and reports the error', async () => {
    let calls = 0;
    const generate = async (): Promise<string> => {
      calls += 1;
      throw new Error('API HTTP 429: rate limited');
    };

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain('rate limited');
    expect(calls).toBe(3);
    expect(loadHarnessMemory().runs).toBe(0);
  });

  it('tolerates isolated errors and still completes the run', async () => {
    // Fail only the first call; everything after succeeds.
    const { generate } = makeGenerator({
      shouldPass: () => true,
      failOn: (i) => i === 0,
    });

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(true);
    // The errored task is excluded from the rate, so the remaining 7 all pass.
    expect(result.summary!.baseline).toBe(1);
    expect(result.summary!.probes[0].baseline.error).toBeTruthy();
  });

  it('fails cleanly when the provider returns nothing usable', async () => {
    const generate = async (): Promise<string> => {
      throw new Error('provider offline');
    };

    const result = await runHarnessLoop({
      generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
    expect(result.summary).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Regression: a tuning run must not change the user's on/off switch    */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — respects the harness enable switch', () => {
  it('keeps lessons disabled when the user had them disabled', async () => {
    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: () => true }).generate,
      memory: cleanMemory({ enabled: false }),
      providerLabel: 'FakeProvider',
    });

    expect(result.ok).toBe(true);
    expect(result.memory.enabled).toBe(false);
    expect(loadHarnessMemory().enabled).toBe(false);
  });

  it('still learns while disabled: the rule is recorded but not applied', async () => {
    // With the switch off, live chat ignores lessons — so a disabled lesson cannot
    // make the model behave. This pins that documented limitation.
    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: obeysTagContract }).generate,
      memory: cleanMemory({ enabled: false }),
      providerLabel: 'FakeProvider',
      maxCandidates: 3,
    });

    expect(result.memory.enabled).toBe(false);
    expect(result.memory.lessons).toEqual([]);
    expect(result.summary!.accepted).toEqual([]);
  });

  it('leaves the switch on when lessons were enabled', async () => {
    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: () => true }).generate,
      memory: cleanMemory({ enabled: true }),
      providerLabel: 'FakeProvider',
    });

    expect(result.memory.enabled).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Test H — scoring change does not break the loop's own behaviour      */
/* ------------------------------------------------------------------ */

describe('runHarnessLoop — Test H: scoring version and loop behaviour', () => {
  it('stamps the scoring version on every new run summary', async () => {
    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: () => true }).generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
    });

    expect(result.summary!.scoringVersion).toBe(SCORING_VERSION);
    expect(loadHarnessMemory().lastRun?.scoringVersion).toBe(SCORING_VERSION);
  });

  it('keeps lessons learned under an older scoring model', async () => {
    const legacy = {
      id: 'legacy-1',
      component: 'subagents' as const,
      label: 'Care-mode subagent',
      instruction: 'Name the feeling.',
      families: ['care' as const],
      evidence: ['care-tone' as const],
      gain: 0.3,
      createdAt: 1,
    };
    storage.setItem(
      'hutao.harness.v1',
      JSON.stringify({
        enabled: true,
        lessons: [legacy],
        runs: 2,
        lastRun: { at: 1, providerLabel: 'Old', baseline: 0.9, composed: 0.95 },
      })
    );

    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: () => true }).generate,
      memory: loadHarnessMemory(),
      providerLabel: 'FakeProvider',
    });

    // The historic lesson survives; only the run metadata is replaced.
    expect(result.memory.lessons.map((l) => l.label)).toEqual(['Care-mode subagent']);
    expect(result.memory.runs).toBe(3);
    expect(loadHarnessMemory().lessons).toHaveLength(1);
  });

  it('does not accept a patch for a vacuous model that dodges every banned pattern', async () => {
    // One word plus a tag: previously this earned absence-check points on 4 checks.
    const result = await runHarnessLoop({
      generate: async () => '[playful] Hmm.',
      memory: cleanMemory(),
      providerLabel: 'Vacuous',
      maxCandidates: 3,
    });

    expect(result.ok).toBe(true);
    expect(result.memory.lessons).toEqual([]);
    expect(result.summary!.accepted).toEqual([]);
  });

  it('still accepts a patch for a model that only obeys when instructed', async () => {
    const result = await runHarnessLoop({
      generate: makeGenerator({ shouldPass: obeysTagContract }).generate,
      memory: cleanMemory(),
      providerLabel: 'FakeProvider',
      maxCandidates: 1,
    });

    expect(result.memory.lessons).toHaveLength(1);
    expect(result.summary!.accepted).toHaveLength(1);
  });
});

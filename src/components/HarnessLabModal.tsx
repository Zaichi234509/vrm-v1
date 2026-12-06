import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import {
  HARNESS_COMPONENTS,
  SCORING_VERSION,
  listProbeTasks,
  type HarnessEvent,
  type HarnessMemory,
  type HarnessRunResult,
} from '../lib/harness';

interface HarnessLabModalProps {
  open: boolean;
  memory: HarnessMemory;
  providerLabel: string;
  onClose: () => void;
  onTune: (options: {
    onEvent: (event: HarnessEvent) => void;
    shouldAbort: () => boolean;
  }) => Promise<HarnessRunResult>;
  onMemoryChange: (memory: HarnessMemory) => void;
  onReset: () => void;
}

type TabId = 'run' | 'harness' | 'suite';

const TABS: { id: TabId; label: string; icon: typeof Play }[] = [
  { id: 'run', label: 'Tune', icon: Play },
  { id: 'harness', label: 'Harness', icon: ShieldCheck },
  { id: 'suite', label: 'Probe suite', icon: FlaskConical },
];

const PROBE_TOTAL = listProbeTasks().length;

const pct = (value: number | undefined) => `${Math.round((value ?? 0) * 100)}%`;

export function HarnessLabModal({
  open,
  memory,
  providerLabel,
  onClose,
  onTune,
  onMemoryChange,
  onReset,
}: HarnessLabModalProps) {
  const [tab, setTab] = useState<TabId>('run');
  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState<HarnessEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef(false);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current = true;
    }
  }, [open]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [events]);

  const lastRun = memory.lastRun;
  // Scores are only comparable within the same scoring model.
  const staleScores = Boolean(lastRun) && lastRun!.scoringVersion !== SCORING_VERSION;
  const progress = useMemo(() => {
    const last = events[events.length - 1];
    if (!last) return { done: 0, total: 0 };
    return { done: last.done, total: last.total };
  }, [events]);

  if (!open) return null;

  const startTune = async () => {
    if (running) return;
    setRunning(true);
    setError(null);
    setEvents([]);
    abortRef.current = false;
    try {
      const result = await onTune({
        onEvent: (event) => setEvents((prev) => [...prev, event]),
        shouldAbort: () => abortRef.current,
      });
      if (!result.ok) {
        setError(result.error ?? 'The tuning run stopped early.');
      } else {
        onMemoryChange(result.memory);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const stopTune = () => {
    abortRef.current = true;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-amber-500/25 bg-[#180b0e]/97 text-stone-100 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:max-h-[90vh] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-rose-500 to-rose-700 text-white ring-1 ring-white/20">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-sm font-bold text-amber-50 sm:text-base">
                Harness² Lab
              </h2>
              <p className="truncate text-[11px] text-stone-400 sm:text-xs">
                Propose · Probe · Compose — self-tuning on {providerLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close harness lab"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-white/10 px-3 py-2 sm:px-4">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'text-stone-400 hover:bg-white/5 hover:text-stone-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {t.id === 'harness' && memory.lessons.length > 0 && (
                  <span className="rounded-full bg-rose-600/40 px-1.5 text-[10px] text-amber-100">
                    {memory.lessons.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {tab === 'run' && (
            <div className="space-y-4">
              {/* Score card */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-stone-500">Baseline</p>
                  <p className="font-display text-xl font-bold text-rose-200">
                    {lastRun ? pct(lastRun.baseline) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-400/80">
                    After compose
                  </p>
                  <p className="font-display text-xl font-bold text-emerald-300">
                    {lastRun ? pct(lastRun.composed) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-stone-500">Rules kept</p>
                  <p className="font-display text-xl font-bold text-amber-200">
                    {memory.lessons.length}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-stone-500">Runs</p>
                  <p className="font-display text-xl font-bold text-stone-200">{memory.runs}</p>
                </div>
              </div>

              {staleScores && (
                <p className="rounded-xl border border-sky-400/25 bg-sky-500/[0.08] p-3 text-[11px] leading-relaxed text-sky-100/85">
                  These scores were measured with an older scoring model (before the
                  minimum-substance rule), so they are not comparable with a new run. Your
                  learned rules are untouched — run again for fresh numbers.
                </p>
              )}

              <p className="rounded-xl border border-amber-400/20 bg-amber-500/[0.07] p-3 text-[11px] leading-relaxed text-amber-100/80">
                This runs Harness²&apos;s loop against your live provider. It probes {PROBE_TOTAL}{' '}
                chat tasks, keeps only patches that measurably raise the pass rate, and stores the
                winners as lessons that every later reply follows. Expect roughly{' '}
                {PROBE_TOTAL * 2}–{PROBE_TOTAL * 3} model calls.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startTune()}
                  disabled={running}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 px-4 text-xs font-semibold text-white shadow-lg shadow-rose-950/60 transition hover:brightness-110 disabled:opacity-50"
                >
                  {running ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {running ? 'Tuning harness…' : 'Run Propose → Probe → Compose'}
                </button>
                {running && (
                  <button
                    type="button"
                    onClick={stopTune}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-medium text-stone-300 transition hover:bg-white/5"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                )}
                {lastRun && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-medium text-stone-400 transition hover:bg-white/5 hover:text-stone-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset lessons
                  </button>
                )}
              </div>

              {(running || events.length > 0) && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-300"
                      style={{
                        width: `${
                          progress.total > 0
                            ? Math.max(4, Math.round((progress.done / progress.total) * 100))
                            : 6
                        }%`,
                      }}
                    />
                  </div>
                  <div
                    ref={logRef}
                    className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-stone-300"
                  >
                    {events.length === 0 && <p className="text-stone-500">Warming up…</p>}
                    {events.map((event, i) => (
                      <p key={i} className="flex gap-2">
                        <span className="shrink-0 text-amber-400/70">{event.phase}</span>
                        <span className="min-w-0 break-words">{event.message}</span>
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-950/40 p-3 text-xs leading-relaxed text-rose-200">
                  <strong>Run stopped:</strong> {error}
                </p>
              )}

              {lastRun && !running && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Per-task result · {lastRun.providerLabel}
                  </p>
                  <div className="space-y-1">
                    {lastRun.probes.map((probe) => {
                      const before = probe.baseline;
                      const after = probe.composed;
                      return (
                        <div
                          key={probe.taskId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="min-w-0 truncate text-stone-300">{probe.taskId}</span>
                          <span className="shrink-0 font-mono text-stone-400">
                            {before.passed}/{before.total}
                            <span className="mx-1 text-stone-600">→</span>
                            <span
                              className={
                                after && after.passed > before.passed
                                  ? 'text-emerald-300'
                                  : 'text-stone-300'
                              }
                            >
                              {after ? `${after.passed}/${after.total}` : '—'}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {lastRun.rejected.length > 0 && (
                    <p className="text-[11px] text-stone-500">
                      Dropped with no measurable gain: {lastRun.rejected.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'harness' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-stone-200">
                    Apply learned rules to live chat
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-stone-400">
                    When off, Hu Tao keeps her base prompt and your lessons are just archived.
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={memory.enabled}
                  onClick={() => onMemoryChange({ ...memory, enabled: !memory.enabled })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    memory.enabled ? 'bg-emerald-500/80' : 'bg-stone-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                      memory.enabled ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </label>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Composed harness
                </p>
                {memory.lessons.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-stone-400">
                    No learned rules yet. Run a tune pass and the winners land here.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {memory.lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-emerald-200">
                            {lesson.label}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-emerald-400">
                            +{Math.round(lesson.gain * 100)} pts
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-stone-300">
                          {lesson.instruction}
                        </p>
                        <p className="mt-1 text-[10px] text-stone-500">
                          component: {lesson.component} · evidence: {lesson.evidence.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Editable surfaces
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {HARNESS_COMPONENTS.map((component) => {
                    const count = memory.lessons.filter(
                      (l) => l.component === component.id
                    ).length;
                    return (
                      <div
                        key={component.id}
                        className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2"
                      >
                        {count > 0 ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-600" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-stone-200">
                            {component.label}
                            {count > 0 && (
                              <span className="ml-1 text-emerald-400">· {count}</span>
                            )}
                          </p>
                          <p className="truncate text-[10px] text-stone-500">{component.blurb}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-medium text-stone-400 transition hover:bg-white/5 hover:text-stone-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset all lessons
                </button>
              </div>
            </div>
          )}

          {tab === 'suite' && (
            <div className="space-y-2">
              <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-stone-400">
                These are the benchmark tasks every tune pass runs. Scoring is deterministic and
                local: emotion-tag contract, motion vocabulary, character integrity, care tone,
                length, and lore grounding.
              </p>
              {listProbeTasks().map((task) => {
                const probe = lastRun?.probes.find((p) => p.taskId === task.id);
                const check = probe?.composed;
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-stone-200">
                        {task.id}
                      </span>
                      <span className="shrink-0 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-200">
                        {task.family}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
                      “{task.prompt}”
                    </p>
                    {check && (
                      <div className="mt-1.5 space-y-0.5">
                        {check.checks.map((c) => (
                          <p
                            key={c.id}
                            className={`flex items-start gap-1.5 text-[10px] ${
                              c.pass ? 'text-emerald-300/90' : 'text-rose-300/90'
                            }`}
                          >
                            {c.pass ? (
                              <CheckCircle2 className="mt-[1px] h-3 w-3 shrink-0" />
                            ) : (
                              <XCircle className="mt-[1px] h-3 w-3 shrink-0" />
                            )}
                            <span className="min-w-0">
                              {c.label}
                              <span className="text-stone-500"> — {c.note}</span>
                            </span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              <p className="flex items-center gap-1.5 pt-1 text-[10px] text-stone-500">
                <Sparkles className="h-3 w-3 text-amber-400/70" />
                Ported from google-research/harness2 — the loop, not the Python runner.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

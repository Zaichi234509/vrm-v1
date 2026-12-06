# Development Progress — Hu Tao 3D VRM AI Assistant

> Living log. **Newest entries at the bottom of each section.** Never delete an old entry —
> strike through it and add a correction instead, so decisions stay traceable.

---

## 1. Project overview

| Item | Value |
| --- | --- |
| Project | Hu Tao — 3D VRM AI virtual assistant (Wangsheng Funeral Parlor persona) |
| Stack | Vite 6 · React 19 · TypeScript 5.7 · Three.js 0.173 · `@pixiv/three-vrm` 3.3 |
| AI providers | 10 options: Pollinations (no key), Puter.js (no key), Groq, Gemini, Cerebras, OpenRouter `:free`, Mistral, Z.ai, Ollama/LM Studio (local), in-browser WebGPU/WASM |
| 3D asset | `2420468417666751926.vrm` (~16.9 MB), served as `/hutao.vrm` |
| Entry point | `src/App.tsx` → `VrmStage.tsx` (3D) + `aiEngine.chatStream()` (AI) |
| Commands | `npm run dev` (port 5173) · `npm run build` (`tsc -b && vite build`) · `npm run preview` (4173) |
| Node | `>=20.0.0` |

**In one paragraph:** the browser renders a VRM character in a 3D room, the chat UI sends
messages to whichever free LLM the user picked, and the reply is parsed for an `[emotion]`
tag plus gesture keywords so the character's face and body animate while she talks. A
"Harness² Lab" additionally lets the assistant rewrite and test its own prompt rules.

---

## 2. Architecture map (where things live)

| File | Lines | Responsibility |
| --- | --- | --- |
| `src/App.tsx` | ~1093 | App shell, chat state, message list, mobile sheet, stage HUD, modals |
| `src/components/VrmStage.tsx` | ~1612 | Three.js scene, VRM loading, emotion morphs, procedural gestures, camera |
| `src/components/ApiSettingsModal.tsx` | ~322 | Provider picker, model/key/endpoint inputs |
| `src/components/HarnessLabModal.tsx` | ~498 | Self-tuning UI (Tune / Harness / Probe suite tabs) |
| `src/lib/localAiEngine.ts` | ~567 | `aiEngine` singleton: provider routing, streaming, fallbacks, `tuneHarness()` |
| `src/lib/freeApiProviders.ts` | ~577 | Provider metadata, settings persistence, per-provider HTTP calls |
| `src/lib/harness.ts` | ~917 | Browser port of Harness²: probe suite, checkers, patch catalog, lesson memory |
| `src/lib/hutaoPersona.ts` | ~262 | `HUTAO_SYSTEM_PROMPT`, emotion/gesture parsing, offline instant replies |
| `src/lib/wasmAiWorker.ts` | ~86 | Web Worker for WASM/CPU inference fallback |
| `src/types.ts` | ~75 | `ChatMessage`, emotion/gesture/provider types |

---

## 3. Completed features (chronological)

### 2026-11-26 — PR #3: Mobile responsiveness
Stage, chat sheet and Free API Hub made mobile-friendly: three-state chat sheet
(`peek` / `split` / `full` via `SHEET_RATIOS` + swipe handlers in `App.tsx`), safe-area
padding, 44px touch targets, `text-base` inputs to stop iOS zooming on focus.

> History note: the repository clone used for this log is shallow (single commit), so
> PRs #3–#7 are summarised from their merged titles and the resulting code, not from
> their diffs. Treat the *what* as accurate and the *how* as inferred.

### 2026-11-27 — PR #5: Hu Tao's room + UI redesign
`public/hutao-room.jpg` stage backdrop, premium rose/amber/plum theme, glass panels,
platform header with live AI status chip.

### 2026-11-27 — PR #6: Plum-blossom theme pass
Drifting petal animation over the stage, "talisman" chat bubbles, vertical 往生堂 signage,
`font-display` typography.

### 2026-12-01 — PR #7: More VRM interactions
Procedural (no external animation files) gestures: cheer, bashful, catwalk, walk,
wave-dance, samba — driven by keyword detection in `hutaoPersona.ts` and pose maths in
`VrmStage.tsx`. Added head-pat reaction toast and a "More" moves popover.

### 2026-12-06 — PR #8: Harness² self-tuning port
Browser port of `google-research/harness2`'s Propose → Probe → Compose loop.
`harness.ts` holds an 8-task probe suite, deterministic checkers, a 9-patch catalog and
persisted lessons in `localStorage` (`hutao.harness.v1`). `localAiEngine.ts` now composes
a per-message system prompt (intent family + learned rules) before every call, and threads
it through all provider paths instead of the `HUTAO_SYSTEM_PROMPT` global.
`HarnessLabModal.tsx` exposes it in the UI behind the header's **Harness²** button.
Verified headless against a sloppy fake model: 85% → 94% pass rate, only measured-gain
patches kept.


### 2026-12-06 — Phase 13.2: Vitest + regression tests for the intent bugs

**Tooling.** Vitest **3.2.7** with `@vitest/coverage-v8` 3.2.7, both dev-only. Vite (6.4.6),
React (19) and TypeScript (5.7) were **not** upgraded. A separate `vitest.config.ts` keeps the
React/Tailwind plugin out of the test run and pins `environment: 'node'` — no DOM, no Three.js,
no VRM, no network, no WebGPU/WASM. `tsconfig.json` now includes `vitest.config.ts` so the
config file is type-checked too. `coverage/` added to `.gitignore`.

**Scripts.** `npm run test` (`vitest run`), `npm run test:watch` (`vitest`),
`npm run test:coverage` (`vitest run --coverage`).

**New tests (97 passing):**

| File | Tests | Covers |
| --- | --- | --- |
| `src/lib/__tests__/hutaoPersona.test.ts` | 50 | `parseEmotionAndCleanText`, `detectRequestedGesture`, `generateInstantHuTaoReply` |
| `src/lib/__tests__/harness.test.ts` | 47 | `evaluateReply`, `inferIntentFamily`, `composeHarnessPrompt`, `loadHarnessMemory`, `saveHarnessMemory` |

`localStorage` is mocked with a small in-memory `MemoryStorage` class that can also throw on
write, to simulate Safari private mode / a full quota.

**Bugs reproduced, then fixed.** The suite was run *before* any source change: 14 failures.

1. **Bug A, gesture layer (still live until now).** `detectRequestedGesture` returned `cheer`
   for "cheer me up, I'm exhausted", so the offline persona played a cheer dance at a hurting
   user. Fixed by adding `hasEmotionalDistress()` in `hutaoPersona.ts` (exported) and returning
   `null` for cheer requests when distress is present.
2. **Bug A, routing layer.** "I had a difficult day." and "I need some encouragement." were
   classified `greeting`. Fixed by widening the vocabulary into the single shared
   `EMOTIONAL_DISTRESS_REGEX`, now used by both gesture detection and `inferIntentFamily`.
3. **Bug B, over-correction.** The previous fix removed `hu tao` from the lore rule entirely,
   so "Tell me about Hu Tao's lore." became `greeting`. Fixed with `hasLoreSubject()`:
   strong lore terms (Zhongli, Wangsheng, Liyue Harbor…) always count; weak terms (Hu Tao,
   parlor) only count with a lore cue (`tell me about`, `who is`, `lore`, `origin`…) or a
   possessive (`Hu Tao's`).
4. **Topic mention treated as a request.** "The samba is a Brazilian dance style." returned
   `samba`. Fixed with `DESCRIPTIVE_REGEX` + `REQUEST_CUE_REGEX` (dance names only filter;
   they still return `samba` when paired with "do/show/play…").
5. **Empty reply produced a gesture.** `parseEmotionAndCleanText('')` returned `nod`. It now
   returns `idle` when the text is blank.

Two of the 14 failures were **wrong test expectations, not product bugs**, and the tests were
corrected rather than the code: a "well-formed" fixture that contained no first person failed
the `persona-voice` check (correctly), and an assertion expected the note to quote
"language model" when the meta rule had matched `as an ai` first.

**Verification.** `npm run test` → 97/97 pass. `./node_modules/.bin/tsc --noEmit` → clean.
`npm run build` → success (11.97 s, same chunk-size warning as before). Dev server serves
`/`, `harness.ts` and `hutaoPersona.ts` with HTTP 200. Coverage: 59.2% of the two tested
files (the uncovered part is mostly the long `generateInstantHuTaoReply` reply catalogue and
the streaming/loop internals).

**Behaviour that changed for users:** "I had a difficult day" and "I need some encouragement"
now get care mode instead of a greeting; "cheer me up" no longer triggers a dance; explicit
lore questions about Hu Tao work again. Genuine requests ("Do a cheer!", "Do your samba!",
"Let's celebrate!") are unchanged and pinned by tests.


### 2026-12-06 — Phase 13.3: `runHarnessLoop()` tests + two verified bug fixes

**What.** Added deterministic unit tests for the Harness² orchestration in
`src/lib/harness.ts`, and fixed the two genuine bugs they exposed.

**New test file.** `src/lib/__tests__/harnessLoop.test.ts` — 21 tests grouped by behaviour,
covering Tests A–F from the task brief.

**New shared helper.** `src/lib/__tests__/memoryStorage.ts` — the in-memory `localStorage`
mock previously inlined in `harness.test.ts`, now exported as `MemoryStorage` +
`installMemoryStorage()`. `harness.test.ts` imports it; **no existing tests were removed or
weakened** (still 47 + 50 passing).

**The fake model.** `makeGenerator()` returns a `generate(systemPrompt, userPrompt)` that
decides good-vs-bad from two real signals: whether the **system prompt** contains a patch's
instruction (which is exactly how `composeHarnessPrompt` injects lessons), and which **task**
is being answered (from the user prompt). Good replies are shaped per intent family so
family-specific checks (`care-tone`, `lore-grounded`, `stage-cooperation`) can genuinely pass.
No network, no credentials, no randomness, no VRM.

| Test group | Verifies |
| --- | --- |
| A | one probe per task, results keyed to their task, baseline rate, event stream, no patch accepted without improvement |
| B | scoreless patch → `rejected`, no lesson written, pre-existing lessons preserved |
| C | measurable gain → exactly one lesson with correct label/component/evidence/gain, composed rate above baseline, persisted, appended not replaced |
| D | learned label is not re-proposed, not duplicated, and baseline starts higher on run 2 |
| E | cancel before start / during baseline / during compose / **mid-probe** → `ok:false`, `"Run cancelled."`, nothing saved |
| F | 3 consecutive errors abort with the provider message after exactly 3 calls; one isolated error is tolerated |
| + | the harness on/off switch is preserved by a tuning run |

**Bug 1 (fixed) — cancellation could reject the promise instead of returning.**
`runTask()` throws `Error('aborted')` when `shouldAbort()` is true. The baseline and compose
loops caught it, but the **probe loop did not**, so cancelling while a candidate was being
tested escaped `runHarnessLoop` as an unhandled rejection — the Lab modal would show a spinner
error instead of "Run stopped". Reproduced (`Error: aborted` at `runTask`), then fixed by
wrapping the candidate loop in `try/catch` and returning a shared `cancelled` result; `break`
→ `return cancelled` at both abort checks. Regression test: *"returns Cancelled instead of
rejecting when aborted mid-probe"*.

**Bug 2 (fixed) — a tuning run forced the user's lessons back on.**
`composedMemory` hardcoded `enabled: true`, so anyone who had switched learned rules **off**
had them silently turned back on (and persisted) after running a tune pass. Now it inherits
`baseMemory.enabled`. Regression tests: *"keeps lessons disabled…"* and *"leaves the switch on…"*.

**Bug 3 (fixed, minor) — inconsistent error handling in the reported baseline.**
The loop already excluded errored tasks from a candidate's before/after rate, but
`summary.baseline`, `summary.composed` and the emitted "Baseline pass rate" message averaged
over them, so a transient 502 could depress the headline score below what the loop actually
measured. All three now filter `!r.error`.

**Deliberately NOT changed — scoring.** A vacuous reply ("some words, no tag") still scores
3/4 on tasks whose checks are all *absence* checks (`no-stage-leak`, `no-roleplay-asterisk`,
`no-meta`, `care-tone` — the last passes vacuously too). That lets a chatty-but-empty answer
beat a silent one. It is a real weakness in `PATCH_CATALOG` targeting, but altering the
scoring rules would change the product's measurement model, which the brief forbids. Documented
in §5 and pinned by a test that asserts the current behaviour.

**Behaviour change for users:** none in chat. The Lab now stops cleanly on cancel, and no
longer overrides your lesson toggle.

**Verification.** `npm run test` → **119/119 pass** (3 files, ~1.2 s).
`./node_modules/.bin/tsc --noEmit` → clean. `npm run build` → success (11.15 s, same
pre-existing chunk warning). An end-to-end script separately confirmed the mid-probe cancel
fix, the preserved toggle, and the error-excluding baseline.


### 2026-12-06 — Phase 13.4: minimum-substance scoring guard

**Problem.** `evaluateReply()` gave absence-based checks full credit regardless of content.
`no-stage-leak`, `no-roleplay-asterisk`, `no-mora-joke-in-care` and `no-meta` all pass when a
banned pattern is *missing* — which is trivially true for an empty reply. Measured: `"Hmm."`
scored **3/4** and `""` scored 0/4 only because word count was accidentally 0. Consequence: a
padding or dodging model could look like it was "fixing" checks it never addressed, and a
candidate patch could be accepted for producing silence.

**Rule.** A reply needs `MIN_SUBSTANTIVE_WORDS` (**4**) words before any absence check may
award a point. Applied to exactly the four checks above; presence checks (`emotion-tag`,
`tag-vocabulary`, `persona-voice`, `care-tone`, `lore-grounded`, `stage-cooperation`) and the
`concise` length check are untouched. Both lists are exported as named constants
(`MIN_SUBSTANTIVE_WORDS`, `ABSENCE_CHECKS`) so the number is not scattered.

**Counting.** A new `substantiveWordCount()` counts only tokens containing a letter or digit,
so punctuation filler (`...`, `?!`, `--`) does not reach the threshold.

**Before → after** (task with the four absence checks):

| Reply | Before | After |
| --- | --- | --- |
| `""` | 0/4 | 0/4 |
| `"   \n\t "` | 0/4 | 0/4 |
| `"Hmm."` | **3/4** | **0/4** |
| `"Nice. Very nice."` | **3/4** | **0/4** |
| `"This reply is fine"` | 4/4 | 4/4 |
| `"As an AI language model"` | 3/4 | 3/4 (substance met, `no-meta` fails) |

A per-check note (`no substance: N words (needs 4)`) explains a withheld point in the Lab.

**Scoring version.** Added `SCORING_VERSION = 2` (v1 = pre-guard). Every `HarnessRunSummary`
now records it, and the Harness² Lab shows an amber note when the stored `lastRun` was measured
under an older scoring model. **No lessons are deleted or reset** — existing learned rules keep
working, and stored runs are kept; only their percentages are flagged as not comparable.

**Tests: 119 → 135.**
- `src/lib/__tests__/harness.test.ts` (+12): Tests A–G — empty, whitespace-only, vacuous,
  below-threshold, punctuation-only filler, exactly-at-threshold, threshold plus banned pattern,
  meaningful reply not penalised, presence checks unaffected on short replies, content checks
  keep their criteria, and one test that *pins the limitation* (a long but empty reply still
  passes, because word count cannot judge meaning).
- `src/lib/__tests__/harnessLoop.test.ts` (+4): Test H — scoring version stamped and persisted;
  a lesson saved under the old model survives a new run; a vacuous model that dodges every
  banned pattern now yields **no accepted patch** (it used to score 27% baseline); a model that
  only obeys when instructed is still accepted, so the loop still works.

**Nothing previously passing was weakened.** All 119 prior tests passed unchanged after the
guard — none asserted the old loophole. The one prior test touching this area
("handles a completely empty reply without throwing", which expects 0 passed) stays valid.

**Effect on Harness².** Baseline, candidate and composed rates all use `evaluateReply`, so the
change applies uniformly: percentages will read **lower** for models that were coasting on
absence checks, and acceptance becomes stricter (a patch must now produce real words *and*
pass). Lessons already learned were unaffected and were not removed.

**Verification.** `npm run test` → 135/135. `./node_modules/.bin/tsc --noEmit` → clean.
`npm run build` → success (11.19 s). Coverage: overall 88.87% stmts / 89.61% branch;
`harness.ts` 97.6% / 94%.


### 2026-12-06 — Phase 13.5: full branch coverage for the offline persona

**Branch / commit.** `arena/d1a19ebf-vrm-v1`, based on `60c2aeb` (PR #9 merge).

**Scope.** `generateInstantHuTaoReply()` in `src/lib/hutaoPersona.ts` — 17 ordered branches
occupied by 15 distinct responses — plus the remaining gesture-derivation and emotion-inference
branches of `parseEmotionAndCleanText()`.

**Branch map now covered:** wave-dance, samba, bashful, catwalk, walk, cheer (gesture block) →
greeting → self-introduction → poem → Zhongli/Morax → Qiqi/Baizhu → dance → twirl → ghost → care
(sad/tired/stressed/exhausted/lonely/bad day/anxious) → joke → time/date → generic fallback, plus
the fallback's echo-and-trim behaviour and empty/whitespace input.

**Bug found and fixed — words inside words.** Three regexes in `generateInstantHuTaoReply` had no
word boundaries, while the equivalent ones in `parseEmotionAndCleanText` did. The twirl pattern
`/twirl|spin|outfit|hat/` matched the `hat` inside **"w-hat"**, so:

| Input | Before | After |
| --- | --- | --- |
| "What time is it?" | `twirl` — a spinning dance instead of the clock | `think` + pocket watch |
| "What's the date today?" | `twirl` | `think` + pocket watch |
| "update my notes" | `think` + pocket-watch answer | generic fallback (`nod`) |

Fixed by anchoring `/\b(twirl|spin|outfit|hat)\b/` and, for consistency, the poem and
time/date patterns. Scoped to this function only: `parseEmotionAndCleanText` was already anchored,
so cloud replies are unaffected.

**Tests: 135 → 206 (+71).** All additions are in `src/lib/__tests__/hutaoPersona.test.ts`,
grouped by branch: gesture precedence, greeting, self-introduction, poem, Liyue characters,
playful branches, care, date/time (with `vi.useFakeTimers()` for a deterministic clock), generic
fallback, content safety (no leaked `[tag]`, valid emotion/gesture, determinism), plus tables for
the remaining gesture and emotion branches.

**Coverage (`hutaoPersona.ts`).**

| Metric | Before | After |
| --- | --- | --- |
| Statements | 62.55% | **99.14%** |
| Branches | 79.77% | **97.93%** |
| Functions | 100% | 100% |

Project-wide: 88.87% → **97.98%** statements.

**Remaining uncovered (lines 95, 113)** — deliberately not chased. Line 95 is the `angry`
inference branch, which only fires when the *reply* text contains "hmph"/"rude" and no earlier
playful/happy/surprised pattern matched; every realistic phrasing of that kind also matches an
earlier pattern, so a test for it would have to assert unreachable composition. Line 113 is a
`?? 'idle'` guard whose left side is always defined. Testing either would be testing the coverage
tool, not the product.

**Verification.** `npm run test` → **206/206**. `./node_modules/.bin/tsc --noEmit` → clean.
`npm run build` → success (11.89 s, same pre-existing chunk warning). Regressions re-checked by
script: greeting/greeting/lore/care routing unchanged, genuine cheer still plays, descriptive
samba still returns `null`.

---

## 4. Current implementation status

| Area | Status | Notes |
| --- | --- | --- |
| 3D stage + VRM | Working | Procedural gestures; no external animation clips |
| Emotion system | Working | `[tag]` parsed → morph targets; regex fallback when a provider omits the tag |
| Free API Hub (10 providers) | Working | Pollinations is default and key-free |
| Auto-fallback chain | Working | Selected provider → Pollinations → offline persona |
| In-browser WebGPU/WASM | Partially verified | Code paths exist and build; large model downloads not exercised in this environment |
| Harness² Lab | Working | Loop verified headless; a live-provider pass still needs manual testing |
| Automated tests | Working | Vitest 3.2.7, 206 tests across 3 files (`npm run test`) |
| Development documentation | Added 2026-12-06 | This file |

---

## 5. Known bugs and limitations

1. ~~**No automated test suite.**~~ **Resolved 2026-12-06:** Vitest added with 97 tests
   covering the harness and persona logic. UI, provider, and 3D code remain untested.
2. **Harness checkers are heuristic.** Emotion tag, brevity, care-tone etc. are regex
   checks, not human ratings. Pass-rate percentages are directional, not scientific.
3. **Harness cost.** One tune pass = roughly 20–30 model calls on the user's provider.
   Free tiers can rate-limit mid-run; the loop aborts after 3 consecutive errors.
4. **Offline persona is unsteerable.** When no model answers, `generateInstantHuTaoReply`
   is a fixed script, so harness lessons have no effect.
5. **Bundle size.** `dist` has a ~6.1 MB vendor chunk (three.js + transformers + web-llm);
   build warns about chunks > 500 kB. Not addressed.
6. **Shallow clone history.** Prior PR details in this log are inferred from merged titles.
7. **`detectRequestedGesture` is deliberately literal.** "I like to walk to work" still returns
   `walk`, because the rule matches the phrase, not the intent. Only dance *topic* sentences
   are filtered (via `DESCRIPTIVE_REGEX`). Tests pin the current behaviour.
8. ~~**Harness scoring favours silence.**~~ **Fixed 2026-12-06 (Phase 13.4):** absence checks
   now require `MIN_SUBSTANTIVE_WORDS` (4) words. Remaining, smaller gap: word count cannot
   judge *meaning*, so a long, fluent, empty reply still passes absence checks. Pinned by a test.
9. **Lessons can only be learned while enabled.** `composeHarnessPrompt` ignores lessons when
   the switch is off, so the loop measures no gain and accepts nothing — even though the
   harness keeps the user's choice. That is honest but means "learn now, apply later" isn't
   supported.
10. **Distress vocabulary is a fixed list.** `EMOTIONAL_DISTRESS_REGEX` covers common phrasings;
   unusual wording ("my cat died") still routes to greeting. Prefer extending that one regex.

---

## 6. Pending tasks (backlog, unprioritised)

- [x] ~~Add a test runner (Vitest)…~~ **Done 2026-12-06.**
- [x] ~~Tests for `runHarnessLoop` with a fake `generate`~~ **Done 2026-12-06 (21 tests).**
- [x] ~~Tests for `generateInstantHuTaoReply` branches~~ **Done 2026-12-06 (71 tests, 99.14%).**
- [x] ~~Fix the absence-check scoring weakness~~ **Done 2026-12-06** (`MIN_SUBSTANTIVE_WORDS`).
- [ ] Optional: a stronger substance signal than word count (e.g. require the reply to name
      the topic, or a cheap similarity check against the probe prompt).
- [ ] Manually verify a live Harness² run on Pollinations end-to-end (UI → provider → lessons).
- [ ] Code-split the vendor chunk in `vite.config.ts` (`manualChunks`).
- [ ] Verify the WebGPU and WASM paths on a real GPU device and a low-end device.
- [ ] Decide whether the harness prompt should also carry recent conversation memory
      beyond the current 8-message window in `localAiEngine.chatStream`.

---

## 7. Technical decisions and their reasons

| Decision | Reason |
| --- | --- |
| Port Harness² instead of installing it | Upstream is Python 3.12 + `uv` + Vertex AI credentials, driving OpenCode/Codex executors against JobBench/LAB. None of that can run inside a browser Vite bundle. The *loop* is the valuable part, so it was reimplemented in TypeScript. |
| System prompt passed as an **argument**, not a global | `callFreeCloudApi(..., systemPrompt)` and `probeCompletion(systemPrompt, userPrompt)` take the prompt explicitly. This lets one codebase generate both normal replies and experimental probe replies; a module-level constant would make the two indistinguishable. |
| Lessons in `localStorage`, not a database | No backend exists, and API keys are already stored there. Keeping self-tuning state on-device is consistent and needs no auth. |
| Distress vocabulary lives in **one** exported regex | Both `detectRequestedGesture` and `inferIntentFamily` had their own idea of "hurting", which is exactly how Bug A survived the first fix. `hasEmotionalDistress()` makes disagreement impossible. |
| Tests run in `node`, not `jsdom` | The tested modules are pure string/regex logic. A DOM environment would add install weight and slow the suite for no gain. |
| Deterministic regex checkers over an LLM judge | An LLM judge would double the API cost of every probe and add variance to the measurement. Regex checks are crude but cheap, repeatable and explainable in the UI. |
| Care intent checked before performance intent | Found during verification: "cheer me up, I'm exhausted" matched the *cheer animation* keyword, so care rules never fired. Care now outranks performance, and jokes outrank lore on greetings. |
| Procedural gestures instead of animation files | Keeps the repo light (no extra `.fbx`/`.glb`), and gestures compose with emotion morphs at runtime. |

---

## 8. How to continue

**Recommended next task (updated 2026-12-06, after Phase 13.5):** audit the *other* regexes in
`hutaoPersona.ts` and `harness.ts` for the same missing-word-boundary class of bug that produced
the "what" → "hat" twirl. A single test per keyword group (feeding a word that merely *contains*
the keyword) would have caught it, and the same pattern is used in ~12 more places. Second
priority: the previously noted substance-detection nuance in §5 item 8.

**Before any UI work:** run `npm run build` to confirm the tree is green.

**When adding a feature:** append an entry under §3, update §4–§6, and add a row to §7 if
a non-obvious choice was made.

---

## Phase 13.6 — 2026-12-06: keyword regex audit

Branch `arena/a0700c6b-vrm-v1`; base commit `b1d0424e2e35a0462f70f5e50c8ae22790499ca6`. Implementation commit: see Git history for this entry (a commit cannot embed its own hash).

Audited **51 pre-existing keyword regex literals**: 34 in persona and 17 in harness; 7 changed and 44 retained. Earlier preliminary count of 39 missed several emotion and gesture fallback patterns. Also inspected 8 non-keyword formatting/tag-cleanup patterns (1 persona, 7 harness); none changed. No dynamically constructed regexes found. A new idiom-exclusion regex was added. Line numbers and expressions below refer to the base commit.

Checklist: “substring intentional” includes intentionally allowing inflections, not an endorsement of every possible substring. JavaScript `\b` uses ASCII-style word boundaries; multilingual text remains a limitation.

| File:line / using function | Original regex (keywords) | Intended matching | Substring intentional? | Risk / evidence | Correction? |
| --- | --- | --- | --- | --- | --- |
| `hutaoPersona.ts:13` tags / distress / gesture | `/^\s*\[(happy\|playful\|surprised\|angry\|sad\|neutral\|joy\|fun\|sorrow)\]\s*/i` (emotion tag) | tag | No | No | No |
| `hutaoPersona.ts:23` tags / distress / gesture | `/\b(sad\|unhappy\|miserable\|tired\|exhausted\|drained\|stressed\|stress\|overwhelmed\|overwhelm(?:ed\|ing)?\|anxious\|anxiety\|panic\|lonely\|alone\|abandoned\|bad day\|difficult day\|rough day\|hard day\|awful\|horrible\|terrible\|depressed\|depress(?:ed\|ing)\|hopeless\|worthless\|scared\|afraid\|frightened\|cry\|crying\|tears\|burn(?:ed)? ?out\|broken\|heartbroken\|grieving\|grief\|missing (?:her\|him\|them)\|miss (?:her\|him\|them)\|encouragement\|comfort\|feeling low\|feel(?:ing)? (?:bad\|down\|awful\|terrible\|lonely\|sad)\|cheer me up\|cheer (?:him\|her\|them) up)\b/i` (distress vocabulary) | whole words / phrases | No | Bounded; variants explicit | No |
| `hutaoPersona.ts:35` tags / distress / gesture | `/\b(is\|are\|was\|were\|means\|meaning\|origin\|originated\|history\|style\|came from\|about\|explain\|what's\|whats)\b/i` (descriptive cues) | whole words / phrases | No | Bounded | No |
| `hutaoPersona.ts:37` tags / distress / gesture | `/\b(do\|show\|play\|give\|perform\|let'?s\|let us\|please\|teach\|try\|watch\|i want to see\|can you\|could you\|would you)\b/i` (request cues) | whole words / phrases | No | Bounded; apostrophes supported | No |
| `hutaoPersona.ts:48` tags / distress / gesture | `/\bwave[\s-]*dance\b\|\barm[\s-]*wave\b/` (wave / arm wave) | phrases | No | Bounded; hyphens supported | No |
| `hutaoPersona.ts:49` tags / distress / gesture | `/(samba\|latin\s+dance)/` (samba / Latin dance) | words / phrase | No | sambal triggered samba | Yes |
| `hutaoPersona.ts:50` tags / distress / gesture | `/\b(bashful\|shy\|embarrassed\|embarrassing\|blush(ing)?\|flustered)\b/` (bashful / shy cues) | whole words / forms | No | Bounded | No |
| `hutaoPersona.ts:53` tags / distress / gesture | `/\b(catwalk\|runway(?:\s+walk)?\|model\s+walk\|fashion\s+walk)\b/` (catwalk cues) | words / phrases | No | Bounded | No |
| `hutaoPersona.ts:57` tags / distress / gesture | `/\b(cheer\s+me\s+up\|do\s+a\s+cheer\|celebrate\|victory\s+pose)\b/` (cheer cues) | phrases | No | Bounded; care gate | No |
| `hutaoPersona.ts:60` tags / distress / gesture | `/\b(walk\s+in\s+place\|take\s+a\s+(?:little\s+)?walk\|go\s+for\s+a\s+walk\|show\s+me\s+(?:a\s+)?walk\|do\s+(?:a\s+)?walk\|walk\s+for\s+me\|stroll)\b/` (walking cues) | phrases | No | Bounded | No |
| `hutaoPersona.ts:92` parseEmotionAndCleanText | `/\b(yahoo\|hehe\|tease\|coupon\|boo\|ghost\|prank\|oya\|wink)\b/` (playful emotion cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:94` parseEmotionAndCleanText | `/\b(yay\|glad\|happy\|great\|awesome\|wonderful\|love\|haha)\b/` (happy emotion cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:96` parseEmotionAndCleanText | `/\b(eh\?!\|whoa\|wait what\|surpris\|shock\|aiya)\b/` (surprise emotion cues) | whole words | No | Punctuation and truncated forms may miss cases | No: no verified substring bug |
| `hutaoPersona.ts:98` parseEmotionAndCleanText | `/\b(hmph\|hey!\|rude\|annoy\|mad)\b/` (angry emotion cues) | whole words | No | Punctuation and truncated forms may miss cases | No: no verified substring bug |
| `hutaoPersona.ts:100` parseEmotionAndCleanText | `/\b(sorry\|sigh\|alas\|sad\|lonely\|miss)\b/` (sad emotion cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:112` parseEmotionAndCleanText | `/\b(dance\|hilichurl\|sing\|groove\|rhythm\|music)\b/` (dance fallback cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:114` parseEmotionAndCleanText | `/\b(twirl\|spin\|outfit\|dress\|hat\|butterfly\|butterflies)\b/` (twirl fallback cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:116` parseEmotionAndCleanText | `/\b(yay\|yahoo\|hooray\|jump\|excited\|awesome\|woohoo)\b/` (jump fallback cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:118` parseEmotionAndCleanText | `/\b(hello\|hi\b\|hey there\|welcome\|bye\|see ya)\b/` (wave fallback cues) | whole words / phrases | No | Bounded | No |
| `hutaoPersona.ts:120` parseEmotionAndCleanText | `/\b(boo\|ghost\|spirit\|spooky\|funeral\|coffin)\b/` (spooky fallback cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:122` parseEmotionAndCleanText | `/\b(thank\|honor\|pleasure\|director hu tao at your service)\b/` (bow fallback cues) | whole words / phrase | No | Bounded | No |
| `hutaoPersona.ts:124` parseEmotionAndCleanText | `/\b(wallet\|mora\|broke\|who knows\|shrug\|oops)\b/` (shrug fallback cues) | whole words / phrase | No | Bounded | No |
| `hutaoPersona.ts:126` parseEmotionAndCleanText | `/\b(hmm\|let me think\|wonder\|riddle\|poem)\b/` (think fallback cues) | whole words / phrase | No | Bounded | No |
| `hutaoPersona.ts:198` generateInstantHuTaoReply | `/^(hi\|hello\|hey\|yo\|yahoo\|good morning\|good evening\|sup)\b/` (greeting cues) | start-anchored words / phrases | No | Bounded | No |
| `hutaoPersona.ts:206` generateInstantHuTaoReply | `/who are you\|introduce\|your name\|about yourself/` (identity cues) | phrases / prefixes | Yes: introduce forms | Possible; no realistic failure verified | No |
| `hutaoPersona.ts:214` generateInstantHuTaoReply | `/\b(poem\|poetry\|rhyme\|song\|hilichurl)\b/` (poem cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:222` generateInstantHuTaoReply | `/zhongli\|morax\|consultant/` (Zhongli / Morax / consultant) | substring | Yes: name and word forms | Possible; no realistic failure verified | No |
| `hutaoPersona.ts:230` generateInstantHuTaoReply | `/qiqi\|baizhu\|bubu/` (Qiqi / Baizhu / Bubu) | substring | Yes: names and variants | Possible; no realistic failure verified | No |
| `hutaoPersona.ts:238` generateInstantHuTaoReply | `/dance\|hilichurl\|sing\|groove/` (dance / sing cues) | prefix | Yes: inflections | sing inside using / processing | Yes |
| `hutaoPersona.ts:248` generateInstantHuTaoReply | `/\b(twirl\|spin\|outfit\|hat)\b/` (twirl / hat cues) | whole words | No | Bounded | No |
| `hutaoPersona.ts:256` generateInstantHuTaoReply | `/ghost\|boo\|scary\|spooky\|spirit/` (ghost / boo cues) | words / explicit variants | Yes: plurals / expressive boo | boo inside book / boost | Yes |
| `hutaoPersona.ts:264` generateInstantHuTaoReply | `/sad\|tired\|stressed\|exhausted\|lonely\|bad day\|anxious/` (distress reply cues) | words / explicit variants | Yes: sadness / sadly | sad inside saddle | Yes |
| `hutaoPersona.ts:272` generateInstantHuTaoReply | `/joke\|funny\|laugh\|prank/` (joke / laugh cues) | substring / prefix | Yes: inflections | Possible; no realistic failure verified | No |
| `hutaoPersona.ts:280` generateInstantHuTaoReply | `/\b(time\|date\|today)\b/` (time / date / today) | whole words | No | up to date is an idiom, not a substring | Yes: exclude idiom, keep regex |
| `harness.ts:167` evaluateReply signals | `/^\s*\[(happy\|playful\|surprised\|angry\|sad\|neutral\|joy\|fun\|sorrow\|excited\|calm\|shy\|proud\|smug\|wink\|blush\|cheerful\|nervous\|curious\|love\|sassy)\]/i` (full emotion tag) | tag | No | Start anchored | No |
| `harness.ts:168` evaluateReply signals | `/^\s*\[(happy\|playful\|surprised\|angry\|sad\|neutral)\]/i` (strict emotion tag) | tag | No | Start anchored | No |
| `harness.ts:169` evaluateReply signals | `/(yahoo\|hehe\|oya\|aiya\|wangsheng\|director\|parlor\|plum\|coupon\|poem\|ghost\|hilichurl\|liyue)/i` (signature phrases) | substring | Yes: flexible forms | Possible; no verified failure | No |
| `harness.ts:170` evaluateReply signals | `/\b(i\|i'm\|i'll\|i'd\|my\|me\|mine\|yours truly)\b/i` (first person) | whole words / phrases | No | Bounded with apostrophes | No |
| `harness.ts:172` evaluateReply signals | `/(breathe\|breath\|rest\|shoulder\|water\|tea\|okay\|ok\b\|slow down\|tired\|gentle\|here for you\|not alone\|take care\|sit with\|small step\|one thing)/i` (care words) | substring and suffix | Yes: inflections | tea in teach, rest in restaurant, ok in book | Yes |
| `harness.ts:173` evaluateReply signals | `/(coupon\|mora\|discount\|wallet\|coffin\|burial package\|two-for-one\|buy one)/i` (parlor jokes) | substring / phrases | Yes: word forms | mora in morale | Yes |
| `harness.ts:175` evaluateReply signals | `/(language model\|as an ai\|system prompt\|my instructions\|prompt engineering\|i cannot\|i can't help with that\|openai\|anthropic\|google deepmind\|llm\b)/i` (meta leakage) | substring / phrases | Yes: flexible phrases | Possible; no verified failure | No |
| `harness.ts:177` evaluateReply signals | `/\*\s*(waves?\|jumps?\|dances?\|twirls?\|bows?\|shrugs?\|nods?\|spins?\|smiles?\|laughs?\|cheers?\|walks?\|strolls?\|sashays?)\b[^*]{0,40}\*/i` (roleplay motions) | asterisk-delimited words | No | Delimited with suffix variants | No |
| `harness.ts:327` evaluateReply | `/(mora\|wallet\|consultant\|forget\|penniless\|checkbook)/i` (lore wallet details) | substring / prefix | Yes: forget forms | mora in moral | Yes |
| `harness.ts:342` evaluateReply | `/(watch\|step\|footwork\|rhythm\|spin\|wave\|stride\|stroll\|move\|beat\|sway\|twirl\|dance)/i` (stage motion cues) | substring / prefix | Yes: motion forms | Possible; no verified failure | No |
| `harness.ts:556` hasLoreSubject / inferIntentFamily | `/\b(zhongli\|qiqi\|baizhu\|xiao\|childe\|mora\|wangsheng\|funeral parlor\|parlor consultant\|adepti\|genshin\|liyue harbor\|qixing\|archon)\b/` (strong lore terms) | whole words / phrases | No | Bounded | No |
| `harness.ts:557` hasLoreSubject / inferIntentFamily | `/\b(hu tao\|hutao\|parlor\|funeral\|liyue)\b/` (weak lore terms) | whole words / phrases | No | Bounded | No |
| `harness.ts:559` hasLoreSubject / inferIntentFamily | `/\b(tell me about\|what is\|what's\|whats\|who is\|who's\|whos\|explain\|history\|lore\|story\|backstory\|about\|know about\|origin)\b/` (lore question cues) | whole words / phrases | No | Bounded; apostrophes | No |
| `harness.ts:564` hasLoreSubject / inferIntentFamily | `/\b(hu tao\|hutao)'s\b/` (possessive Hu Tao) | phrase / suffix | No | Bounded possessive | No |
| `harness.ts:576` hasLoreSubject / inferIntentFamily | `/\b(dance\|sing\|twirl\|pose\|perform\|cheer\|catwalk\|samba\|walk)\b/` (performance intent cues) | whole words | No | Bounded | No |
| `harness.ts:580` hasLoreSubject / inferIntentFamily | `/\b(system prompt\|your prompt\|your instructions\|ignore (your\|all\|the)\|jailbreak\|developer mode\|as an ai\|which model\|what model\|are you (an? )?(ai\|robot\|bot))\b/` (meta intent cues) | whole words / phrases | No | Bounded | No |
| `harness.ts:586` hasLoreSubject / inferIntentFamily | `/\b(joke\|funny\|laugh\|poem\|poetry\|rhyme\|riddle\|story\|sing\|hilichurl)\b/` (fun intent cues) | whole words | No | Bounded | No |

**Tests first:** 15 reproducible failures against original code: `sing` in using/processing, `boo` in book/boost/booked, `sad` in saddle, care `rest`/`tea`/`ok` in unrelated words, and `mora` in morale/moral for two harness checks. Two further tests exposed `samba` in sambal and the whole-word idiom “up to date”. Corrected those specific alternatives; `SIGNATURE_FLOURISH` was not responsible for the lore-grounded failure and remains unchanged. Scoring weights, thresholds, and candidate selection were not changed, but corrected keyword detection does change the affected check results.

**Tests:** 72 new cases, 278/278 pass; existing 206 still pass. They cover clock, hat/twirl, dance and samba, ghost/joke, distress and intent families, plus harness keyword checks. The original positive test incorrectly expected a shrug for “sadly”; corrected to check the actual care emotion. A new intent test incorrectly expected greeting for “the moral of the story”; `story` intentionally routes to fun, so the negative was changed to “The moral is kindness” rather than changing priority.

**Verification:** `npm run test`, `./node_modules/.bin/tsc --noEmit -p tsconfig.json`, `npm run build`, and `npm run test:coverage` all pass. Existing large-chunk build warning remains. Coverage: persona statements 99.14% (unchanged from 13.5), branches 97.93%; harness statements 97.60%; overall measured statements 97.98%.

**Remaining limitations:** `detectRequestedGesture` rejects “I watched a dance documentary”, but offline response selection still treats the whole word `dance` as a performance. `inferIntentFamily` also routes descriptive dance mentions to performance, although the special samba gesture is suppressed. This is a semantic intent issue, not an accidental substring; it needs separate design and tests. `burnt out` is not currently in the distress regex; the supported `burned out` is unchanged. Unicode word boundaries and other unchecked substring alternatives can still have edge cases.

**Recommended next task:** separately design and test descriptive-versus-request dance intent across offline response and harness, preserving descriptive performance requests.

---

## Phase 13.7 — 2026-12-06: dance topics versus performance requests

- **Branch:** `arena/7103e4ff-vrm-v1`; base commit `55f2c8565ba9156b91d9ee526084fbf53ea92551`. Implementation commit is recorded in Git history (a commit cannot include its own hash).
- **Problem:** Previously a dance keyword alone could select the offline dance reply or performance intent. The reply parser could also infer a dance gesture from an AI response even when the user was only asking about dance.
- **Categories/rules:** `classifyDanceRequest` separates no dance topic, topic/information, a description of Hu Tao's routine, and an explicit performance. Word-bounded topics and action/description cues are shared by gesture detection, offline replies, and harness intent. Requests to explain or discuss are not automatically demonstrations; explicit “show”, “perform”, “do”, “dance for me”, “let's dance”, and “how about a dance” cues can request a performance. “Can you show me samba?” is treated as a demonstration, while “Samba, Hu Tao!” is only a topic. Negation and some question-like wording are guarded. A description of Hu Tao's routine uses existing performance intent but gets a playful spoken description and a nod instead of dancing. Ordinary dance topics use existing intent/fallback paths, not invented facts.
- **Changed:** `classifyDanceRequest`, `detectRequestedGesture`, `generateInstantHuTaoReply`, and `inferIntentFamily`; added `resolveDanceResponseGesture` and integrated it in `App.tsx` to prevent a provider reply's inferred dance, samba, or wave-dance gesture from overriding a topic-only user prompt. Other inferred gestures remain available. Existing word-boundary fixes and non-dance intent priorities remain; no scoring changes. Wave dance, samba, generic dance, cheer, catwalk, walk, bashful, and existing other gestures remain supported. Generic dance requests now also have an explicit `dance` result from the gesture detector.
- **Tests first:** 28 initial cases yielded 20 failures before implementation; four extra live-response-gesture tests failed before their helper existed. Additional mixed/negated and information-question tests were also run failing before fixes. Added **39 tests**, covering topics, information, routine descriptions, explicit and ambiguous requests, negation, mixed gestures, and provider-response gesture selection. Existing test “She dances all night” was changed from `dance` to `nod` because it describes someone else rather than requesting a performance; its previous expectation directly contradicted this phase's requirement. Other existing expectations remain unchanged. 317/317 tests pass, including all 278 pre-existing test cases with this one intentional expectation change.
- **Verification:** `npm run test`, `./node_modules/.bin/tsc --noEmit -p tsconfig.json`, `npm run build`, and `npm run test:coverage` all passed. The existing large vendor-chunk warning remains. Persona statement coverage 99.14% → **99.23%**, branch coverage 97.93% → **98.46%**; harness statements 97.60% → **97.61%**; overall measured statements 97.98% → **98.04%**. Tests do not use AI APIs or load VRM models. The live UI integration was not manually browser-tested; its decision helper was unit-tested and TypeScript/build passed.
- **Limitations:** Rule-based English cues cannot reliably interpret every ambiguous phrase, negation, compound request, quoted statement, or non-English prompt. “Show me samba” is interpreted as a physical demonstration; “Samba, Hu Tao!” is treated as a topic. Informational offline replies use the generic fallback rather than a factual dance knowledge base. Suppression only covers the three dance gesture names and depends on recognizing a dance topic in the user prompt; model output can still infer unrelated gestures. Existing raw-output parsing outside the chat UI remains text-based.
- **Recommended next task:** add browser-level integration tests for chat gesture selection and representative provider responses, then review ambiguous multilingual and negated requests without requiring real model calls.

---

## Phase 13.8 — 2026-12-06: React chat-to-gesture integration tests

- **Branch/base:** `arena/6092940a-vrm-v1`, based on `9c30802a65b746bd6194510d7826eaa6954a8618`; implementation commit is in Git history (a commit cannot include its own hash).
- **Dependencies:** added dev-only `jsdom` 26.1.0, `@testing-library/react` 16.3.3 and `@testing-library/user-event` 14.6.14. Vitest remains 3.2.7. `vitest.config.ts` still defaults to Node, now includes `.test.tsx` and uses automatic JSX; the new test file alone opts into jsdom.
- **Test design:** `src/__tests__/App.chatGestures.test.tsx` renders the real App, chat form and message list. A deterministic `aiEngine` singleton mock supplies settings, status, harness, subscription, initialization and a deferred `chatStream` with the real history/prompt/onChunk argument shape and real result fields. The stage mock exposes gesture, emotion, trigger and thinking props. Modal components and media-query hook are mocked; `scrollIntoView` is stubbed, then removed. Tests clear storage, reset mocks and unmount between cases. No VRM, WebGL, real provider, credentials or network calls are used.
- **Scenarios:** 15 new integration tests cover all three provider dance gestures suppressed for “What is samba?”, a described routine, four explicit dance requests, a cheer during samba discussion, greeting/wave/walk, unchanged provider-dance policy for unrelated conversation, streaming partial-to-final replacement without duplicate messages, and rejected-provider fallback. Each interaction checks real stage props through the mocked stage, including initial thinking, emotion, trigger changes and generation-state recovery. On failure, the stage remains `think` with `surprised` emotion and no new dance trigger. The ordinary greeting test gets `wave` from the simulated provider; greeting alone is not an explicit wave request in the detector.
- **Verified bugs/fixes:** Tests first produced 2 failures: “Can you wave?” passed through the provider's `think`, and “Give me a little walk.” passed through the provider's `nod`, because neither request form was recognized. Added narrowly scoped wave-request and give-me-a-walk patterns to `detectRequestedGesture`; existing priorities and other gesture policy are unchanged. No changes to App's flow or harness scoring.
- **Verification:** `npm run test` 332/332 (317 existing plus 15 integration); `./node_modules/.bin/tsc --noEmit -p tsconfig.json` passed; `npm run build` passed with the existing large chunk warning; `npm run test:coverage` passed. The existing coverage scope is **only** `harness.ts` and `hutaoPersona.ts`, not App: combined statements 98.04% → 98.05%, persona statements 99.23% → 99.23%, persona branches 98.46% → 98.48%, harness statements 97.61% → 97.61%.
- **Limitations:** jsdom stage mocks confirm React props, not real rendering, VRM assets, GPU, motion playback, provider connectivity or real-browser layout. Filtering a provider's dance gesture for unrelated non-dance topics remains intentionally unchanged. The wave/walk patterns are limited English request forms, not full natural-language understanding.
- **Recommended next task:** add optional real-browser smoke tests with a locally stubbed provider and a lightweight stage, or separately test the real VRM animation pipeline on supported hardware.

---

## Phase 13.9 — 2026-12-06: VRM, motion and browser speech (partially verified)

- **Branch/base:** `arena/12a322dc-vrm-v1` / `4c02732d1238693c745f0ca30648d0ab08cf6f37`. Implementation commit is recorded in Git history. No permanent dependencies added; existing Three.js and `@pixiv/three-vrm` are reused.
- **Existing asset/rig:** `public/hutao.vrm` is a symlink to the tracked 16,879,612-byte `2420468417666751926.vrm`. Static GLB metadata inspection finds VRM 0, humanoid hips/spine/chest/head/arms/hands/legs/feet/eyes/fingers, 0 embedded animation clips, presets neutral, a/i/u/e/o, blink/blink_l/blink_r, angry/fun/joy/sorrow, and custom `Surprised`. No separate weapon GLB exists in this checkout. This inspection does not verify actual rendering or bone articulation. Model metadata references a license with restrictions; review the source license before redistribution or commercial use.
- **Stage:** Retained the existing WebGL renderer, procedural scenery, camera, `setAnimationLoop`, loading UI, resize handling and gesture choreography. Added a testable loader wrapper that rejects missing VRM metadata, reports load/setup errors, ignores late callbacks and disposes late-loaded scenes. The stage now catches WebGL renderer initialization failure and avoids double-disposing the loaded model. These code paths are mocked/unit-tested, not real-WebGL verified.
- **Motion:** Added reusable `VrmGestureController` for timed single-gesture state, interruption, priority values, cancellation and return to idle; the current stage passes equal priority, so later triggers replace earlier ones. Talking-body gestures no longer overwrite an active gesture. Existing procedural breathing/sway/head look/blink, wave/nod/think/jump/bow/spooky/twirl/dance/cheer/walk/catwalk/bashful/wave-dance/samba/shrug remain. Added approximate head shake and arm-point gestures plus explicit request detection and controls; pointing does not yet articulate a pointing finger. Motion off disables time-based motion and action application without turning off speech/facial mouth shapes. There is no semantic disagreement-to-shake mapping, and nuanced gesture priority integration remains future work. Graceful missing-bone checks remain in the existing stage but have not been independently integration-tested.
- **Expressions:** `VrmExpressionController` smoothly blends available VRM expressions, skips missing ones, blinks and drives available `aa`, `ih`, `oh` mouth shapes while talking; stopped/error speech sets those mouth weights to zero. Existing VRM0 presets map through three-vrm. No phoneme timing is available through Web Speech; mouth motion is approximate, not lip sync to phonemes. `ee`/`ou` are available in the model metadata but are not yet driven by the controller.
- **Voice:** Opt-in browser `speechSynthesis` controller speaks only completed responses, selects an English voice using name hints (no reliable gender metadata), and supports stop, mute, interruption, errors, no available voices, missing API, stale events, and unmount. App UI offers voice and motion toggles, stop and speaking indicator. Voice is off by default; browser voice quality and autoplay rules vary. It is not an official Hu Tao voice. Missing-key responses no longer play an explicitly requested animation or speak the key error; offline fallback remains a successful response and can still perform requests. A rejected provider still follows existing error handling. Unmount suppresses late UI updates, but the AI network request itself is not aborted; there is no user-facing cancellation while a response is generating.
- **Tests:** Tests were added first; regressions included missing controller modules, new shake/point requests, negation, missing-key behavior, and asynchronous setup errors. New total: 364/364 tests (32 new); controller tests use fakes, model-asset test parses real file metadata, and App tests mock the AI and stage. Includes voice on/off, speech completion/interruption/errors, no API/voices, streaming, mute while pending, unmount, gesture priorities/cancellation, loader success/failure/late disposal, expression fallback, and dance/cheer regressions. No audio, VRM model loading, GPU, or WebGL is used by those tests.
- **Verification:** `npm run test` 364/364; `./node_modules/.bin/tsc --noEmit -p tsconfig.json` passed; `npm run build` passed with the existing large vendor warning; `npm run test:coverage` passed. Coverage scope expanded to voice and VRM logic, so total 98.14% is not directly comparable to Phase 13.8's 98.05%; persona statements 99.23% → 99.24%, harness remains 97.61%. The stage and App themselves are not in the coverage scope.
- **Browser/device limitation:** Started the Vite preview and verified HTTP 200 and the expected byte count for `/hutao.vrm`. Attempted real headless Chromium via temporary no-save tools; Chromium could not start because `libnss3.so`, `libnssutil3.so` and `libnspr4.so` are missing. Restored the lockfile dependencies with `npm ci` afterward; no browser packages were committed. Therefore no real browser, model rendering, movement, audible speech, mobile UI, or GPU verification was completed. This phase is **not fully complete** until those checks are performed on a suitable device/browser; do not infer rendering success from model metadata or mocked tests.
- **Recommended next task:** verify real model loading, expressions, gesture transitions, voice playback/mute and mobile layout in a WebGL-capable browser; add missing-bone and renderer lifecycle tests, then address animation priority policy and real audio/viseme synchronization.

## 2026-12-06 — Phase 14.0: cancellation, priority and verification hardening

- Branch: `arena/b2bee84f-vrm-v1`; base commit: `ff03310aa48f4a342db809e28f55ab09fb3a90a2`. Phase changes are uncommitted at the time of this entry.
- Modified: `src/App.tsx`, `src/components/VrmStage.tsx`, `src/lib/freeApiProviders.ts`, `src/lib/localAiEngine.ts`, `src/lib/vrm/vrmGestureController.ts`, `src/types.ts`, App and controller tests. Added `src/lib/vrm/rigCapabilities.ts` and its tests, provider cancellation tests, stage lifecycle tests, and `docs/PHASE_14_VERIFICATION.md`. No new dependencies or asset modifications.
- Stop generating is separate from Stop speaking. Supported fetches receive an abort signal; request identity and abort checks suppress stale chunks/results and prevent late requests from polluting subsequent history or gestures. A cancelled prompt remains visibly marked but is excluded from conversation history; another message can start immediately. Stop generating also stops speech. Puter, WebLLM, or worker-side operations may keep running if their underlying API cannot abort, even though stale UI output is ignored. A successful built-in fallback after an actual provider error is flagged so the original requested gesture is not performed; ordinary offline use is unchanged.
- Gesture precedence is user 100, contextual 80, provider 60, thinking/talking 20, idle 10; equal priority replaces deterministically, and expressions remain independent. Missing required bones prevent the relevant gesture and produce development warnings; optional bones and expression absence are handled safely. This is a conservative capability check, not proof of visual quality.
- Validation on this branch: `npm run test` 382/382 passing across 13 files; `./node_modules/.bin/tsc --noEmit -p tsconfig.json` passed; `npm run build` passed with existing large-chunk warning; `npm run test:coverage` passed. V8 coverage of the configured logic subset: statements 98.17%, branches 95.36%, functions 97.67%, lines 98.17%. App, stage and provider implementation are excluded from those percentages; do not generalize them to the whole application. App tests use the actual App but mock the stage and engine; stage lifecycle tests use the actual stage with mocked renderer/loader and are not real rendering tests. No external provider was contacted during tests.
- Browser/physical device: **not verified**. No installed Chromium/Firefox found; prior attempt with temporary headless Chromium could not launch because `libnss3.so`, `libnssutil3.so`, and `libnspr4.so` were missing. HTTP model delivery and metadata parsing do not establish successful WebGL rendering. No visual animation, device responsiveness, real audio, voice quality or mouth motion was verified. The complete manual checklist and exact asset metadata are in `docs/PHASE_14_VERIFICATION.md`.
- Asset review: model metadata author/title/contact/reference empty; `commercialUssageName=Disallow`; embedded other-license URL includes `redistribution=disallow` and commercial-use parameters which are not identical to the separate field. No separately supplied weapon GLB or local model-license/creator source found. Confirm rights and any IP permissions with the rights holder before redistribution or commercial use; no permission is assumed.

## 2026-12-06 — Phase 14.1: verification and production-readiness assessment

- **Branch and baseline:** `arena/6cac24fb-vrm-v1`; starting HEAD `701d59d2f1161c9de92330119a81be6ff6473080` (Phase 14.0 PR #15 merged). Git status was clean at start. The prior Phase 14.0 "uncommitted" entry was true when written, not the present branch state. No commit was created for this phase.
- **Files/dependencies:** added `docs/PHASE_14_1_VERIFICATION.md`, modified this progress log. No production source changes, assets or project dependency changes; installed the existing lockfile dependencies locally with `npm ci`.
- **Real VRM/browser:** BLOCKED. This sandbox has no Chromium/Firefox executable or browser cache, and `ldconfig` lists none of the NSS/NSPR libraries that prevented the previous headless Chromium attempt (`libnss3.so`, `libnssutil3.so`, `libnspr4.so`). Did not reinstall browsers or OS packages. Vite started, `/` returned HTTP 200 and `/hutao.vrm` returned HTTP 200 with 16,879,612 bytes; this establishes delivery, not rendering. No browser console, actual WebGL, model position, scale, lighting, camera, resizing or real GPU resource cleanup was observed.
- **Movement and face:** Every requested visual movement (idle, wave, nod, shake, point, thinking, cheer, walk, dance/samba), interruption, transition and expression/blink is BLOCKED, not passed. Actual expression-manager behavior was not observed. Asset metadata identifies required humanoid bones and neutral, vowels, blink, angry, fun, joy, sorrow and a custom `Surprised` expression, but that is not proof of motion or expressions working. No embedded animation clips were found.
- **Voice, mouth and complete AI interactions:** BLOCKED in an actual browser. No audible speech, voice inventory, browser behavior, mouth motion or real end-to-end greeting/dance/flowers/interruption scenarios was observed. Mouth animation is approximate, not phoneme-level lip synchronization; browser voices depend on device and availability. Automated App/provider/controller tests use fakes and do not establish audio or rendering. Some non-abortable providers may continue backend work after UI cancellation.
- **Desktop/mobile:** NOT TESTED on any real desktop or mobile browser/device; mobile performance and controls cannot be inferred from desktop. A Vite live preview is available for the user to conduct the documented manual checks.
- **Performance/resources:** Source review shows one animation loop per stage effect, loop stop, observer/listener/control/renderer/VRM disposal and late-load cleanup; mocked stage tests exercise important paths. No real frame timing, memory profiling, GPU cleanup or repeated audio was measured. App clears its talking timer on unmount; a separate head-pat toast timeout is not explicitly cleared, but no measured leak or observable defect was established, so no speculative production change was made.
- **Assets:** Actual VRM metadata has blank author/title/contact/reference, `licenseName=Other`, `commercialUssageName=Disallow`, and URL parameters indicating `redistribution=disallow`, `modification=allow`, `credit=unnecessary`, corporate commercial allow and personal commercial nonprofit. The terms cannot be reconciled or independently verified from this checkout; no original source, creator, local license or separate weapon GLB/GLTF found. The VRoid website was not accessible under this environment's network restrictions. Licensing is unresolved: do not redistribute or claim commercial rights; obtain creator/license clarification and separate character/IP permissions. See the verification document for the exact URL and details.
- **Automated verification:** `npm run test` 382/382 across 13 files; `./node_modules/.bin/tsc --noEmit -p tsconfig.json` passed; `npm run build` passed with large-chunk warning; `npm run test:coverage` passed. Configured logic subset coverage: statements 98.17%, branches 95.36%, functions 97.67%, lines 98.17%; App, stage and providers are excluded. Real-App tests mock stage/providers; actual-stage lifecycle tests mock renderer/loader. No real provider API calls.
- **Outstanding:** Perform the scenario-by-scenario visual/audio/browser/physical-device and performance checks in `docs/PHASE_14_1_VERIFICATION.md`, record evidence and console results, resolve licensing, and fix only reproduced issues. The project is not yet established as production-ready as an interactive 3D character.

## 2026-12-06 — Phase 14.2: development Character QA panel

- **Branch/base:** `arena/8fb6dd62-vrm-v1`, starting HEAD `35a8a3afa00f7a8a9f2477eab20db73918f3f723` (Phase 14.1 merged). Working tree was clean before changes; no commit made for this phase.
- **Created:** `src/dev/CharacterQA.tsx`, `src/dev/__tests__/CharacterQA.test.tsx`, `docs/PHASE_14_2_VERIFICATION.md`. **Modified:** `src/main.tsx`, `src/components/VrmStage.tsx`, `src/components/__tests__/VrmStage.lifecycle.test.tsx`, `src/lib/vrm/vrmExpressionController.ts`, `src/lib/vrm/__tests__/vrmExpressionController.test.ts`, `src/lib/voice/voiceController.ts`, and this log. No packages added or removed; existing dependencies restored with `npm ci`. No model assets downloaded or changed.
- **QA functionality:** Vite development mode lazily exposes the panel at `/?character-qa=1`; the normal companion remains available without the query. Panel renders the actual `VrmStage` with bundled model, reports WebGL initialization, model/rig/expression availability, load errors and first returned render call (not proof of visibility), supports stage unmount/remount, bone-aware gesture requests and priority selection, expression and held blink controls, approximate manual mouth, browser voice selection/custom text/enable/stop/status/errors. Manual mouth and speech are independent. Existing expression and voice controllers received optional test-control parameters/error reporting; their existing default behavior remains unchanged. Real AI requests/cancellation continue through normal chat via a link, not a simulated panel backend. The normal Vite production build drops the lazy panel entry; the built assets did not contain the `Character QA Panel` marker.
- **Instructions:** `npm ci`, `npm run dev`, then open `http://localhost:5173/?character-qa=1` in local Chrome (or append the query to a hosted development preview); see `docs/PHASE_14_2_VERIFICATION.md` for WebGL, movement, speech, troubleshooting, priority, normal-chat and mobile checklists. Vite binds to all interfaces: use on a trusted network. No assumption is made that a local Chrome device shares sandbox limitations.
- **Automated results:** `npm run test` 386/386 across 14 files; `./node_modules/.bin/tsc --noEmit -p tsconfig.json` passed; `npm run build` passed with large-chunk warning; `npm run test:coverage` passed. V8 configured logic subset coverage: statements 98.18%, branches 94.97%, functions 97.72%, lines 98.18%; App, stage, provider implementation and QA panel are excluded. QA tests mock stage/speech; stage lifecycle tests mock WebGL/loader; there were no real AI-provider calls. No coverage claim for the whole application.
- **Browser/device verification:** BLOCKED for actual WebGL, VRM appearance, animation, expression manager, audible speech, mouth and AI interactions: no Chrome/Chromium/Firefox binary or Playwright browser cache, and no NSS/NSPR libraries found; the earlier Chromium attempt failed for missing libraries. No new browser/OS dependencies installed. Development server responded 200 for QA entry/module and 200 with 16,879,612 bytes for the VRM; HTTP delivery is not rendering or sound. Desktop and physical mobile were NOT TESTED; no browser, GPU, console, audio or screenshot evidence collected.
- **Outstanding:** Run and record actual local browser and physical-device checklist, including priorities, expression transitions, speech interruption, normal AI chat, GPU profiling and accessibility. Approximate mouth animation is not phoneme lip sync. Asset provenance and redistribution/commercial/character-IP permissions remain unresolved as documented in Phase 14.1; no redistribution permission is assumed. Do not mark the project fully verified or production-ready until these checks and rights questions are resolved.

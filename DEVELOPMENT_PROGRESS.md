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
| Automated tests | Working | Vitest 3.2.7, 97 tests across 2 files (`npm run test`) |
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
8. **Distress vocabulary is a fixed list.** `EMOTIONAL_DISTRESS_REGEX` covers common phrasings;
   unusual wording ("my cat died") still routes to greeting. Prefer extending that one regex.

---

## 6. Pending tasks (backlog, unprioritised)

- [x] ~~Add a test runner (Vitest)…~~ **Done 2026-12-06.**
- [ ] Add tests for `generateInstantHuTaoReply` branches not yet covered (only 4 of its ~14
      branches are asserted), and for `runHarnessLoop` with a fake `generate` function.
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

**Recommended next task (updated 2026-12-06):** test `runHarnessLoop` in `src/lib/harness.ts`
with an injected fake `generate` function — it already takes one, so a full Propose → Probe →
Compose pass can be asserted deterministically in ~50 ms, including "rejected patches leave
no lesson behind" and "a second run does not re-propose learned patches". That is the last
large piece of untested business logic. Also raise `generateInstantHuTaoReply` coverage
(only 4 of ~14 branches are asserted today).

**Before any UI work:** run `npm run build` to confirm the tree is green.

**When adding a feature:** append an entry under §3, update §4–§6, and add a row to §7 if
a non-obvious choice was made.

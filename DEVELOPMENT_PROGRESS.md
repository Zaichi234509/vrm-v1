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
| Automated tests | **None** | No test runner in `package.json`; the headless harness check was ad-hoc |
| Development documentation | Added 2026-12-06 | This file |

---

## 5. Known bugs and limitations

1. **No automated test suite.** Every verification so far has been `tsc -b` + `vite build`
   + one-off headless scripts. A regression could reach `main` unnoticed.
2. **Harness checkers are heuristic.** Emotion tag, brevity, care-tone etc. are regex
   checks, not human ratings. Pass-rate percentages are directional, not scientific.
3. **Harness cost.** One tune pass = roughly 20–30 model calls on the user's provider.
   Free tiers can rate-limit mid-run; the loop aborts after 3 consecutive errors.
4. **Offline persona is unsteerable.** When no model answers, `generateInstantHuTaoReply`
   is a fixed script, so harness lessons have no effect.
5. **Bundle size.** `dist` has a ~6.1 MB vendor chunk (three.js + transformers + web-llm);
   build warns about chunks > 500 kB. Not addressed.
6. **Shallow clone history.** Prior PR details in this log are inferred from merged titles.

---

## 6. Pending tasks (backlog, unprioritised)

- [ ] Add a test runner (Vitest) covering `harness.ts` scoring, `hutaoPersona.ts` parsing,
      and intent routing — the three pure-logic modules that are cheap to test.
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
| Deterministic regex checkers over an LLM judge | An LLM judge would double the API cost of every probe and add variance to the measurement. Regex checks are crude but cheap, repeatable and explainable in the UI. |
| Care intent checked before performance intent | Found during verification: "cheer me up, I'm exhausted" matched the *cheer animation* keyword, so care rules never fired. Care now outranks performance, and jokes outrank lore on greetings. |
| Procedural gestures instead of animation files | Keeps the repo light (no extra `.fbx`/`.glb`), and gestures compose with emotion morphs at runtime. |

---

## 8. How to continue

**Recommended next task:** add Vitest and write unit tests for the three pure-logic
modules (`src/lib/harness.ts` scoring + routing, `src/lib/hutaoPersona.ts` parsing).
Rationale: these modules are where the subtle bugs actually appeared (the care/lore
routing bug), they need no browser or network, and tests would have caught it.

**Before any UI work:** run `npm run build` to confirm the tree is green.

**When adding a feature:** append an entry under §3, update §4–§6, and add a row to §7 if
a non-obvious choice was made.

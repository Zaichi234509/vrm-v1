# Hu Tao — 3D VRM AI Virtual Assistant

An interactive 3D web virtual assistant featuring **Hu Tao** (77th Director of Wangsheng Funeral Parlor), powered by your uploaded `.vrm` model (`2420468417666751926.vrm`) and a built-in **Free AI API Hub** curated from [`OuterSpacee/free-ai-apis`](https://github.com/OuterSpacee/free-ai-apis).

## Supported Free AI APIs ($0 / No Credit Card)

Click **Free APIs** in the top-right of the chat panel to switch between:

1. **Pollinations Free Cloud AI** (`Auth: None` — default, works immediately with zero API key & zero model download)
2. **Puter.js Browser Cloud AI** (`Auth: None` — `@heyputer/puter.js` for GPT-4o Mini, Claude 3.5 Haiku, Gemini 2.0 Flash)
3. **Groq Cloud** (`Free Key` — ultra-fast Llama 3.3 70B & 8B)
4. **Google AI Studio / Gemini** (`Free Key` — Gemini 2.5 Flash & 2.0 Flash)
5. **Cerebras Inference** (`Free Key` — 1M free tokens/day on Llama 3.3 70B)
6. **OpenRouter (`:free` models)** (`Free Key` — DeepSeek V3, Llama 3.3 70B, Gemma 3 27B, Qwen 2.5 72B)
7. **Mistral AI (La Plateforme)** (`Free Key` — Mistral Small & Nemo)
8. **Z.ai (Zhipu GLM)** (`Free Key` — free `glm-4.5-flash`)
9. **Ollama / LM Studio** (`Local` — connect to `http://localhost:11434/v1`)
10. **In-Browser WebGPU / WASM** (`Offline` — `@mlc-ai/web-llm` & `@huggingface/transformers`)

## Harness² Lab — self-tuning prompt (`Flask` button)

Based on [`google-research/harness2`](https://github.com/google-research/harness2), the research framework for *recursive agent harnessing*: instead of retraining weights, you rewrite the agent's harness (system prompt, guardrails, memory, tool guidance, subagents, skills, scripts, plugins) and keep only the edits that measurably help.

The upstream project is a Python 3.12 benchmark runner, so it cannot execute inside this Vite app. Its core loop is ported to the browser in `src/lib/harness.ts` and runs against whichever free provider you have selected:

1. **Baseline** — the current harness answers an 8-task probe suite (greeting, performance, care, lore, fun, meta).
2. **Propose** — failed checks select candidate patches from a catalog keyed to the eight harness components.
3. **Probe** — every candidate is re-generated for real on the failing tasks and scored by a deterministic checker (emotion-tag contract, motion vocabulary, no scripted stage directions, character integrity, care tone, brevity, lore grounding). Only patches that raise the pass rate are kept.
4. **Compose** — kept rules are re-verified across the suite, then persisted in `localStorage` as lessons. Every later chat message gets a prompt composed for its inferred intent (care / performance / meta / lore / fun / greeting) plus the learned rules.

Open it with the **Harness²** button in the header. A full pass costs roughly 20–30 model calls; the Lab shows the per-task before/after scores, and you can toggle the learned rules off or reset them at any time.

## Hu Tao VRM Interactions

- Tap Hu Tao to trigger a randomized head-pat reaction.
- Use the stage **Moves** rail for quick emotes, then open **More** for Cheer, Bashful, Catwalk, Walk, Wave Dance, Samba, and Rest.
- You can also ask for the new performances in chat; they use procedural humanoid poses and play locally without downloading extra animation files. Walk is an in-place cycle.
- Drag to orbit, pinch or scroll to zoom, and use the camera presets to reframe the stage.

## Running Locally

```bash
npm install
npm run dev
```

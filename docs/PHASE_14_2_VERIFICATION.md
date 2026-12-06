# Phase 14.2 — Character QA panel and verification record

Date: 2026-12-06. Branch: `arena/8fb6dd62-vrm-v1`; starting commit: `35a8a3afa00f7a8a9f2477eab20db73918f3f723`. Statuses: **PASS** actually verified; **FAIL** actually observed malfunction; **BLOCKED** unable to perform due to environment; **NOT TESTED** not performed. Mocked tests are not visual/audio verification.

## Running locally in Chrome

1. Install Node.js 20 or newer and npm. From the project directory run `npm ci`, then `npm run dev`. This installs the existing lockfile dependencies; no new package is needed. The Vite server binds to `0.0.0.0`, so use it only on a trusted network and do not expose it or credentials publicly.
2. In Chrome on the same computer open `http://localhost:5173/?character-qa=1` (use the port printed by Vite if 5173 is occupied). In the hosted development preview, append `?character-qa=1` to the preview URL. The ordinary companion is at the same address without the query string. The QA entry is compiled out of the normal production build; `npm run preview` serves the production app, not the panel.
3. Open Chrome DevTools Console and record warnings/errors. In a separate tab, `chrome://gpu` reports Chrome's GPU and WebGL status. Hardware acceleration, GPU drivers and browser policies can affect results. A stage "render call observed" only means `renderer.render` returned once, possibly before the model loaded; it does **not** establish visible/correct pixels. Look at the character yourself.
4. Confirm model ready, humanoid availability, expression names, WebGL initialization, visible character, scale, orientation, lighting and camera. Record load errors and screenshot if safe. If the model is unsupported or loading fails, do not call the result a success. Use Unmount stage/Remount stage and resize the window while watching console and performance/memory tools.
5. Click Idle, Wave, Nod, Shake head, Point, Thinking, Cheer, Walk, Dance and Samba. Observe pose, naturalness, snapping, overlap and return to idle. Test high-priority Dance followed immediately by lower-priority Nod, and the reverse order; equal priority replaces. The panel submits requests through the existing gesture controller, but a click does not report whether an active higher-priority gesture rejected it. Unsupported/missing-bone controls are disabled, not marked as passed. Idle cancels the active gesture.
6. Try Neutral, Happy, Sad, Angry, Surprised, Blink on/off and Manual mouth on/off. Unavailable expressions are disabled based on the loaded expression manager. Watch transitions and combinations of emotion and gestures. Manual blink is a held override; release it to resume normal blinking. Turn off manual mouth **and** stop speech to check mouth reset. Talking is approximate, not phoneme synchronization.
7. Enable voice, select an available browser voice or automatic, enter custom text and press Speak. Listen for audio and watch the speaking indicator and mouth. Stop speaking mid-sentence and disable voice; confirm mouth resets. Voices may load asynchronously, differ across devices, require interaction or be unavailable. `speechSynthesis.getVoices()` in DevTools is an independent inspection. No specific voice or official Hu Tao voice is guaranteed. Report errors shown by the panel and console.
8. Follow **Return to normal companion / AI chat** for actual AI interactions. Try “Hello Hu Tao!”, “Can you dance for me?”, and “What do you think about flowers?”. Test motion and voice disabled, Stop speaking and Stop generating during a genuinely in-flight request, then send another message and check for stale text. The panel does not simulate AI requests or replace normal chat. Some providers cannot guarantee backend computation/network activity stops; do not share keys in evidence.
9. Repeat layout, controls and audio checks on a physical phone in portrait and landscape. Record its model, OS/browser/version, GPU if known, results and console evidence. Desktop emulation is not physical mobile testing.

### Troubleshooting

- Model never loads: check Console/Network for `/hutao.vrm` and VRM errors; preserve the bundled symlink/asset. An HTTP 200 alone is not proof that the VRM loaded.
- Black or blank stage: check WebGL initialization, `chrome://gpu`, hardware acceleration, browser/GPU drivers and console. Try resizing or another supported browser/device. An observed render call does not prove the camera sees the model.
- Gesture/expression disabled: wait for model readiness and inspect listed expressions and missing-bone warnings. Disabled means this panel cannot safely submit that control, not that the character has visually passed or failed.
- No audio: verify OS output, Chrome tab/site sound, voice enabled, text, available voices and user-gesture/autoplay rules. Some voices populate later; inspect playback errors. Manual mouth can remain on after speech stops until explicitly toggled off.
- For performance, use DevTools Performance/Memory and monitor repeated stage unmount/remount and several minutes of rendering. A stable mock test does not prove absence of GPU leaks.

## Actual run and status checklist

Sandbox: Linux, Node 22.22.3; no installed Chromium/Chrome/Firefox executable, no Playwright browser cache and no `libnss3.so`, `libnssutil3.so` or `libnspr4.so` in the `ldconfig` listing. Previous temporary headless Chromium launch failed on those libraries; no browser or OS packages were reinstalled. Browser, OS hardware/GPU and physical device for a real test: **none available**. No browser console, audio recording or screenshot obtained. Server responded 200 for `/`, `/?character-qa=1`, `/src/dev/CharacterQA.tsx`, and `/hutao.vrm` (16,879,612 bytes); HTTP success is not rendering evidence.

| Check | Status | Actual evidence |
| --- | --- | --- |
| Development server, QA URL/module, model file HTTP delivery | PASS | HTTP checks above; no browser execution |
| Real WebGL/model visibility, positioning, lighting, camera, resize | BLOCKED | No usable browser in sandbox |
| Actual idle/wave/nod/shake/point/thinking/cheer/walk/dance/samba | BLOCKED | No visual observation |
| Actual expressions/blinking and reset during gesture | BLOCKED | No actual expression manager/browser observation |
| Actual speech voice selection, playback, mute/stop and mouth reset | BLOCKED | No supported browser/audio device observed |
| Real AI greeting/dance/conversation, cancellation and disabled controls | BLOCKED | No real browser session/provider calls |
| Actual mount/unmount, frame rate, GPU memory and audio cleanup | BLOCKED | No browser profiling |
| Physical desktop and mobile browser/device tests | NOT TESTED | No physical devices available |
| Automated regression, TypeScript, build, coverage | PASS | See below; test doubles do not establish real rendering/audio |
| Panel excluded from normal production build | PASS | Vite `import.meta.env.DEV` gates lazy entry; searched built assets for `Character QA Panel` and found none. This is a build artifact check, not browser verification. |

To update a real-browser row record: date, device/OS, browser/version, GPU, exact scenario, expected behavior, actual result, console messages and safe screenshot/audio evidence. Only use PASS for behavior genuinely observed.

## Automated results and limitations

`npm run test`: 386/386 tests in 14 files. QA tests use a mocked stage and browser speech API; stage lifecycle tests use a mocked WebGL renderer/loader. They validate routing, state, missing capabilities, voice selection/error/interruption and teardown, not actual visual motion or audible speech. Existing AI tests mock provider/stage; no real provider was called. `./node_modules/.bin/tsc --noEmit -p tsconfig.json`: PASS. `npm run build`: PASS with large-chunk warning. `npm run test:coverage`: PASS, V8 statements 98.18%, branches 94.97%, functions 97.72%, lines 98.18%; only configured harness, persona, VRM and voice logic files, excluding App, stage, providers and QA panel. The scope is not whole-app coverage.

## Asset rights

The bundled model's creator/source and permissions remain unresolved. Its metadata marks commercial usage disallowed and its other-license URL includes `redistribution=disallow`; other URL parameters are more nuanced. No separate weapon GLB was found. Do not redistribute or assume commercial/character-IP rights. See `docs/PHASE_14_1_VERIFICATION.md` for metadata and the permissions still requiring confirmation.

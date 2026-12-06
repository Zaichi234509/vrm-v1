# Phase 14.1 — real-browser verification record

Date: 2026-12-06. Branch: `arena/6cac24fb-vrm-v1`; starting commit: `701d59d2f1161c9de92330119a81be6ff6473080`.

**Status meanings:** PASS = actually performed and behaved as expected; FAIL = actually performed and malfunctioned; BLOCKED = attempted/planned but the environment could not perform it; NOT TESTED = no test performed. Automated mocks never count as a visual or audio PASS.

## Environment and evidence

- Sandbox: Linux, Node 22.22.3. No `chromium`, `chromium-browser`, `google-chrome`, `google-chrome-stable`, `firefox`, `firefox-esr`, existing Playwright browser cache, or `/tmp/chromium` was found. `ldconfig` did not report `libnss3.so`, `libnssutil3.so`, or `libnspr4.so`. In Phase 13.9, a temporary Chromium download was attempted and failed to start because those libraries were missing. We did not repeat the browser install or install OS dependencies this phase. No browser console or WebGL context could be inspected.
- A Vite development server started successfully. `GET /` returned HTTP 200 and `GET /hutao.vrm` returned HTTP 200 with 16,879,612 bytes. This is delivery evidence only, **not model loading/rendering evidence**. No screen capture, frame time, memory measurement or sound recording was obtained.
- No desktop browser, mobile browser or physical device was tested by the agent. The live preview may be opened on a user's device, but that alone does not provide agent-observed results.

## Actual visual, interaction and audio checks

All rows below are **BLOCKED** in this sandbox except physical-device-specific rows marked **NOT TESTED**. Expected behavior is not an observed result. To complete a row, replace its status only after an actual test and record browser/version, OS, device/GPU, scenario, expected and actual result, date, console findings, and a screenshot or recording when safe. Never record private messages or credentials.

| Scenario | Expected behavior | Status / actual result |
| --- | --- | --- |
| Real VRM load, WebGL, visibility, position, scale, lighting, camera | Character loads visibly and is correctly lit and framed without errors | BLOCKED — no browser; HTTP response and metadata only |
| Animation loop and resize | Continuously rendered stage; camera/framing adapt without clipping or duplicate loops | BLOCKED — not observed |
| Stage mount/unmount/remount and resource cleanup | One working stage; resources/loops/listeners released on removal and recreated on remount | BLOCKED — actual browser/GPU cleanup not measured; mocked lifecycle tests pass |
| Console | No WebGL, VRM-load, bone, animation, memory or unhandled-exception errors | BLOCKED — browser console unavailable |
| Idle | Subtle, natural breathing/head movement without snapping | BLOCKED — no actual pose observed |
| Wave | Right arm and forearm produce a natural wave, then settle | BLOCKED |
| Nod | Head nods and returns to idle | BLOCKED |
| Shake | Head moves side to side and returns | BLOCKED |
| Point | Arm/forearm move to a pointing pose; no finger-point guarantee | BLOCKED |
| Thinking | Head/body pose reads as thinking without conflicting with higher-priority gestures | BLOCKED |
| Cheer | Excited upper-body motion returns to idle | BLOCKED |
| Walk | Visible walking motion without unnatural snapping | BLOCKED |
| Dance and samba | Choreography plays without idle interruption, overlaps, snapping or clipping; returns to idle | BLOCKED |
| Each interrupted movement | Higher priority interrupts, lower does not; no stuck pose after completion | BLOCKED — controller/mocked-stage assertions are not visual validation |
| Neutral, happy, sad, angry, surprised | Actual expression transitions/reset are visible and remain compatible with gestures | BLOCKED |
| Blink | Natural blink frequency, no conflict with emotion | BLOCKED |
| Talking mouth | Mouth moves during speech and returns to neutral on completion, stop and error; no emotion conflict | BLOCKED — approximate animation only, not phoneme synchronization |
| Browser voices | Voice can be enabled/disabled; available voices inspected; feminine-sounding English voice preferred where available | BLOCKED — name-based heuristic, no reliable browser gender metadata or universal voice availability |
| Playback | One completed reply spoken once, not streamed fragments; speaking state ends with audio | BLOCKED — mocked Web Speech tests only |
| Stop speaking/mute | Audible playback stops, mouth closes, future speech suppressed while muted; unrelated generation continues | BLOCKED |
| Stop generating | Supported network request aborts; late text/gesture ignored; speech stops; input immediately usable | BLOCKED in a real browser; fake-provider/App tests pass. Some backend computation may continue |
| Greeting: “Hello Hu Tao!” | In-character reply, greeting gesture, and with voice enabled audible speech/mouth motion | BLOCKED — no real end-to-end session |
| Explicit: “Can you dance for me?” | Appropriate response and dance, protected from idle interruption | BLOCKED — real movement unobserved |
| Conversation: “What do you think about flowers?” | Normal reply, no accidental dance, appropriate emotion/subtle gesture | BLOCKED |
| New message while speaking / generation interruption | Independent stop controls, no stale reply replaces new response, state settles | BLOCKED |
| Voice and motion disabled | No audible response or character gestures, chat remains usable | BLOCKED — facial/mouth behavior can be independent of motion toggle |
| Desktop layout/performance | Visible stage and usable chat/controls during continuous rendering | NOT TESTED — no desktop browser/device |
| Mobile portrait/landscape layout/performance | Character, camera, chat and accessible voice/stop controls remain usable | NOT TESTED — no physical mobile device; desktop does not prove mobile performance |
| Long-run frame rate, memory and repeated playback | Stable resource usage, no duplicated loops or repeated voice | BLOCKED — no real-browser profiler or audio device |

## Steps for a real tester

1. Open the running live preview on a WebGL-capable desktop browser with audio, or locally run `npm ci` then `npm run dev` and open the shown URL. For a mobile physical device, serve on a reachable host and follow appropriate network security precautions. Do not expose provider keys.
2. Open developer tools/console before load. Record OS/device, GPU, browser/version and the time. Check the entire model, lighting and framing; change camera/height and resize. Record errors, warnings and evidence, not just whether `/hutao.vrm` downloads.
3. Try all movement controls available in the stage/More menu and explicit chat requests where controls are unavailable. For each row above inspect the intended bone movement, naturalness, overlap, snapping, interruption and return to idle; note any unsupported movement rather than claiming success.
4. Try neutral, happy, sad, angry and surprised moods, blinking and expressions while gesturing. Inspect face during speech and after finish, Stop speaking, mute, generation cancellation and errors. Check for stuck morphs. The bundled metadata lists `neutral`, `a/i/u/e/o`, `blink`, `blink_l/r`, `angry`, `fun`, `joy`, `sorrow`, and custom `Surprised`; this metadata does not prove the actual expression manager works.
5. Enable voice using a user gesture, inspect `speechSynthesis.getVoices()` in the browser console (names/languages vary and may load asynchronously), and send a message. Check audible output, one playback after completion, speaking indicator and mouth. Disable voice and repeat. Voice is not official Hu Tao and approximate mouth motion is not phoneme-level lip sync. Browser autoplay policy, installed voices, OS, output device and asynchronous voice loading affect results.
6. Run the greeting, dance, flowers, interruption and disabled-control scenarios in the table. A provider may require configuration or access; never share keys. Try Stop generating while a request is genuinely in flight, then send another message, checking for late updates. Stop speaking alone must not cancel that request. Repeat when possible for each provider; aborting the UI cannot guarantee remote computation stops.
7. Test a physical phone in portrait and landscape, including chat sheet, voice, stop controls, camera and continuous-render performance. Check accessibility with keyboard/screen reader where available. Record actual results separately from desktop.
8. In a browser performance/memory profiler, sample frame times and memory over several minutes, repeated app reloads and stage removal/remount, inspect canvas/WebGL resources, timers and speech behavior. Be precise about how remount was performed. Never infer GPU leak absence from mock calls.

## Implementation and automated evidence (not browser verification)

- The stage uses one `renderer.setAnimationLoop` per effect and cleanup sets it to null, disconnects the `ResizeObserver`, removes pointer/control listeners, disposes controls, textures, loaded VRM and scene resources, then disposes the renderer and attempts context loss. Loader cancellation disposes late-loaded scenes. The real stage lifecycle suite mocks the WebGL renderer, controls and loader; it verifies loop stop/remount, observer/listener cleanup, late disposal, load error, a missing-bone warning and priority routing. It does not measure real frame rate or GPU memory.
- The App cleans up the active abort controller, voice controller and talking timer on unmount; voice cancellation invalidates stale speech callbacks. Head-pat toast uses a separate timeout, not explicitly cleared on unmount; no measured leak or user-visible defect has been established. Repeated speech and browser/OS voice behavior remain to be checked on a device.
- 382 Vitest tests pass. They include real App with mocked stage/provider, real stage with mocked WebGL/loader, and controller/rig tests. There were no real AI-provider calls or real speech playback. `tsc` and production build pass; Vite warns about large chunks. Coverage is only the configured harness, persona, voice and VRM logic subset: 98.17% statements, 95.36% branches, 97.67% functions, 98.17% lines; App, stage and provider implementations are excluded.

## Asset licensing and provenance

`public/hutao.vrm` is a symlink to tracked `2420468417666751926.vrm`. The VRM 0 metadata has blank title, author, contact and reference. `licenseName` is `Other`, `commercialUssageName` is `Disallow`, and both other-license URLs point to:

https://hub.vroid.com/license?allowed_to_use_user=everyone&characterization_allowed_user=everyone&corporate_commercial_use=allow&credit=unnecessary&modification=allow&personal_commercial_use=nonprofit&redistribution=disallow&sexual_expression=allow&version=1&violent_expression=allow

The embedded URL parameters state `credit=unnecessary`, `modification=allow`, `redistribution=disallow`, `corporate_commercial_use=allow` and `personal_commercial_use=nonprofit`; these do not resolve the separate commercial-disallow field or prove creator/character-IP authority. We could not access the VRoid license website from this network, and found no local standalone license or provenance, creator, attribution instructions or original model download URL. README calls it an uploaded model; the available checkout history does not identify its source. No separate weapon GLB/GLTF is present in the checkout. There may be modeled accessories within the VRM; their rights are not independently identified.

**License status: unresolved. Do not redistribute these assets or claim commercial permission.** Obtain the original creator/source, applicable license and written clarification of redistribution, modification, attribution and commercial terms; separately confirm permission from the rights holders for Hu Tao and related character/IP. This is a technical metadata review, not a legal determination. Assets were not changed or redistributed during this phase.

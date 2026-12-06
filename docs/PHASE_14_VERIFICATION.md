# Phase 14.0 — manual VRM, movement and voice verification

These are **uncompleted checks**, not claims that the features work. Use a WebGL-capable
browser with sound enabled. Record device, operating system, browser/version, GPU, date,
results, and any console errors. Do not upload credentials or private chat messages.

## Setup and model

1. Run `npm ci`, then `npm run dev`; open the live app on the device. Use an authorized
   AI provider or the existing offline fallback. Do not paste credentials into a report.
2. Confirm Hu Tao loads, the loading overlay disappears and no model/WebGL error appears.
   Check actual visibility, orientation, scale, lighting, head/hands/feet and camera framing.
3. Resize wide/narrow and rotate a mobile device; verify framing, chat usability, controls,
   and no broken or duplicated stage. Reload and navigate away/back; watch for errors.

## Movement and expression

4. Watch idle breathing, head movement and blinking; try Wave, Nod, Shake Head, Point,
   Thinking, Cheer, Walk, Dance and Samba. Check transitions, clipping, interruption and
   return to idle. Point is an approximate arm pose, not a verified finger point.
5. Select happy, sad, angry, surprised and neutral moods; confirm changes and transitions.
   Verify mouth movement and closure when speech completes or is interrupted. A model may
   not support every expression; note missing-rig warnings and actual observed behavior.
6. Discuss “What is samba?” and request “Do your samba!”; verify discussion does not dance,
   while the explicit request does. Check a cheer request, normal provider response and
   failed-provider fallback. Toggle Motion off/on and confirm voice remains independent.

## Speech and generation cancellation

7. Enable voice after a user interaction. Verify one completed response is spoken (not
   repeated streaming fragments), speaking indicator appears, speech completes and the
   mouth closes. Test voice off, Stop speaking, interruption by a new message and unmount.
8. While text is streaming, use **Stop generating**. Check partial text is removed, the
   stopped user message is marked, thinking stops, and a new message can be sent at once.
   Verify late output does not reappear or trigger a gesture. Stop speaking must not stop
   generation. Repeat with available providers; Puter/WebGPU/WASM may continue backend work.
9. Record whether sound actually played, voice availability, browser autoplay issues,
   console errors and observed performance. Do not mark this complete from mocked tests.

## Asset provenance

The tracked `2420468417666751926.vrm` is exposed through `public/hutao.vrm`. Its VRM 0
metadata has empty author, title, contact and reference fields, `commercialUssageName` set
to `Disallow`, and an `otherLicenseUrl` and `otherPermissionUrl` pointing to:

https://hub.vroid.com/license?allowed_to_use_user=everyone&characterization_allowed_user=everyone&corporate_commercial_use=allow&credit=unnecessary&modification=allow&personal_commercial_use=nonprofit&redistribution=disallow&sexual_expression=allow&version=1&violent_expression=allow

The URL parameters say redistribution is disallowed and include more nuanced commercial
terms than the separate metadata field. No accompanying model license, creator identity,
original download URL or separate weapon GLB was found in this checkout. Those details and
how the embedded terms apply to the character/IP require verification with the rights holder;
do not infer redistribution or commercial permission from the filename or public availability.

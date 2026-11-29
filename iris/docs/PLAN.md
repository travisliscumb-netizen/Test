# IRIS staged plan, test matrix, costs and risks

Stages follow the master spec. **A stage is done only when its exit gate is met with evidence.**
Size is relative: S, M, L or XL.

## Milestones and exit gates

### Stage 0: audit and plan (this document set)
- Exit gate: audit, architecture alternatives, plan, test matrix, risks and owner decisions
  delivered. Blocking questions asked. Baseline untouched.
- Status: **complete.** D1–D4 decided 2026-11-29. Stage 1 starts when the private repository
  exists.

### Stage 1: foundation (XL)
- **Scaffold:** `iris/` with Vite, strict TypeScript and Preact; a separate Vercel project with
  deployment protection (after D4).
- **Domain engine:** event envelope, validator, reducer, undo semantics, clusters. Property-based
  tests: shuffled, duplicated and truncated logs must give identical or explicitly flagged state.
- **Store:** append-only IndexedDB, snapshots, quota and failure paths (NOT SAVED), encrypted
  export and import, migration framework.
- **Route import:** port the parser with its tests; import the November 23 route from the
  authorised source into private storage (after D2); integrity checks equal to or stronger than
  ASTRA's 8.
- **Access:** passkey auth plus the PRF spike on device; passphrase fallback.
- **Basic cockpit:** landscape and portrait shells, the DOM critical layer (next stop, verbatim
  note, DONE, UNDO, LATER, BLOCKED, return list, search), lifecycle resume overlay, wake lock.
- **Exit gate:**
  - All 162 stops and 18 notes are byte-identical through import, storage, export and restore.
  - Zero silent data loss under injected storage failure and reload.
  - The offline restart test passes.
  - Browser suite passes on Playwright **WebKit** and Chromium with iPhone profiles.
  - Preview URL delivered.
  - A parked iPhone check covers install, unlock, offline reopen and export.

### Stage 2: voice and proactive intelligence (L)
- **Voice plumbing:** audio session state machine; push-to-talk on every screen; Media Session
  Bluetooth-button spike.
- **Clip bank:** generation, verification and offline playback.
- **Provider spike:** OpenAI Realtime mini versus Gemini Live on the device.
- **Tool gateway** carrying the full command set from the spec.
- **Alert scheduler:** priority classes, dedupe, interruption, mute, repeat, verbosity.
- **Exit gate:**
  - Measured command accuracy and latency on a recorded corpus mixed with tractor noise.
  - Zero wrong-stop commits and zero duplicate commits in the adversarial voice suite.
  - Mic denial, network loss and failed save each have a tested, honest failure path.
  - The owner approves the provider and its budget cap.

### Stage 3: GPS and map (L)
- **Positioning:** sampler, filter, motion classifier, proximity evidence, cluster mode, note-timing
  scheduler, replay with diagnostic overlays, calibration profiles with rollback.
- **Map:** imagery fix (F3) with same-zoom device captures; offline vector basemap; layers; GPS
  accuracy indicator.
- **Exit gate:**
  - The simulator passes every GPS scenario in the matrix with zero automatic completions.
  - Same-zoom imagery comparison captured on the device.
  - **Four-adjacent-driveway field test performed by the operator** before GPS prompts are relied
    on.

### Stage 4: forecasting, history, equipment and intel (M)
- **Forecasting:** ETA with confidence and "why it changed"; first-pass versus all-work finish;
  backtest harness.
- **Equipment:** registry, incident logging with occurrence-versus-report time.
- **Intel:** City and ECCC adapters with freshness states; windrow candidates.
- **Exit gate:**
  - Backtests report error by segment.
  - No invented weather or history (provenance on every number).
  - Cost report for any server component.

### Stage 5: immersive 3D pass and integration (L)
- **Scene:** IRIS core states, readiness-driven boot, 3D map layers, dimensional panels.
- **Display modes:** night red/dim, sunlight contrast.
- **Quality governor:** tiers and context-loss recovery.
- **Exit gate:**
  - Frame-time traces on the operator's iPhone.
  - Battery drain per hour measured manually against a baseline.
  - The flat-safe tier is verified by forcing context loss.
  - Reduced motion, Dynamic Type and VoiceOver pass on critical controls.

### Stage 6: field (operator-led)
1. Full synthetic simulation.
2. Parked preflight.
3. Daytime dry run of about 20 stops.
4. First real storm in Ted's order, followed by export and debrief.
5. Three-storm calibration review.

**Never marked passed without the operator's evidence.**

## Test matrix

| Area | Cases | Tooling | Stage |
|---|---|---|---|
| Route integrity | 162 rows byte-identical in order; 18 notes exact; endpoints; no duplicates; import, export and restore round-trip; damaged-file refusal | Node test, private fixtures (never committed) | 1 |
| Event engine | Idempotent replay; shuffled or duplicated logs; undo and redo of every type; undo resolves to the operator work event; stale state version rejected; backward clock step harmless; hash-chain break detected | Property-based tests | 1 |
| Persistence | Quota exceeded; transaction abort; IndexedDB unavailable (honest in-memory mode); reload mid-write; migration up and down | Fake IndexedDB and WebKit | 1 |
| Lifecycle | iOS reload mid-shift → resume overlay restores GPS, audio, mic and wake lock; update available mid-shift is deferred, never forced | Playwright WebKit plus device | 1 |
| Commands (touch) | DONE, UNDO, LATER, BLOCKED with reason, reopen, retry now, return list, search, notes (original separate from dated additions), street observation, windrow watch, shift start, pause and end, export | Playwright | 1 |
| Voice | "First driveway done, moving to second"; "undo that"; "car blocking this driveway"; "how many left"; "repeat the note"; ambiguous, stale and duplicate utterances; destructive confirmations; mic denied; network loss mid-utterance; failed save; barge-in | Recorded corpus × tractor noise at 0, 5, 10 and 20 dB SNR; device | 2 |
| Alerts | Priority ordering; dedupe; suppression while manoeuvring; mute and repeat; no chatter in clusters | Simulator | 2 |
| GPS | Four adjacent stops; missed and duplicate completion; drift; backing; turning; road pass-through; long driveway; corner lot; poor signal (>30 m); dropouts; stale fixes | Deterministic simulator on synthetic and private geometry | 3 |
| Note timing | Finish 10–15 s before arrival where physically possible; adjacent-stop behaviour | Simulator, then field | 3 |
| Map | Same-zoom imagery captures; entrance pins; offline basemap; layer toggles; accuracy ring | Device screenshots | 3 |
| Forecast | Zero completions; midnight; time zones; pauses; breakdowns; undo; revisits; first-pass versus all-work | Unit tests plus backtest | 4 |
| Intel | Live, cached, stale, unavailable and simulated states; dry radar versus radar failure; LASTSERVICED never shown as "plowed" | Recorded fixtures | 4 |
| Equipment | "Left blower shear pin broke and I replaced it" → one missing-detail question; occurrence versus report time; season totals | Unit tests plus voice corpus | 4 |
| 3D and performance | Boot ≤4 s and skippable; context loss → flat-safe with DONE working; quality tiers; reduced motion | Device traces | 5 |
| Privacy | No route strings, keys or tokens in the repo, `dist/`, logs or test output; server logs redacted | Build gate plus log scan | all |

Proposed numeric targets, to be replaced after baseline measurement on the device:

- DONE tap to durable write to UI: ≤100 ms p95.
- Clip playback start: ≤300 ms.
- Cloud voice from push-to-talk release to the first confirmation audio: ≤1.2 s p50, ≤2.0 s p95.
- Core-command intent accuracy: ≥97% at 10 dB SNR. Anything ambiguous asks rather than acts.
- Automatic completions and wrong-stop commits: **0**.
- Cockpit frame time p95 ≤20 ms at tier 3, otherwise the tier steps down.

## Costs (monthly unless stated; indicative; nothing purchased)

| Item | Estimate | Note |
|---|---|---|
| Vercel hosting | $0 Hobby / $20 Pro | Hobby terms restrict commercial use. Verify before production |
| Vercel Functions, Blob storage | $0 within free tier at this scale | Auth, route delivery, session minting |
| Cloud voice (push-to-talk gated) | about $0.50–$4 per shift | Depends on provider and context. Hard daily cap enforced server-side |
| Clip bank synthesis | <$1 per route version | One-time per route import |
| Imagery | $0 | City source, pending licence confirmation |
| Wake word | $0 (openWakeWord) or commercial Porcupine licence | Optional, later |
| Native app | $0 | Not built |

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Existing public route exposure (F1) | already occurred | high | Owner decision: private repo, treat as disclosed; IRIS keeps data out of git |
| iOS reloads the app mid-shift | high | high | Resume overlay, watchdogs, event-sourced state; tested in Stage 1 |
| Mic re-prompt every launch | high | medium | Prompt only from a tap; voice-off state is clear and touch always works |
| Bluetooth audio degrades with the mic open | medium | medium | Device test; prefer phone speaker or a wired headset; session state machine |
| WebGL context loss or thermal throttling | medium | medium | DOM critical layer; quality governor; on-demand rendering |
| GPS cannot separate adjacent stops | certain (F4) | medium | Cluster mode; order-plus-command advancement |
| Cloud voice cost overrun | low | medium | Push-to-talk gating; server caps; usage log; kill switch |
| Model mis-hears "done" for the wrong stop | medium | high | Commands bound to stop ID and state version; confirmations; announce only after the durable write |
| Imagery licence disallows caching | medium | low | Vector basemap is the guaranteed offline layer |
| Vercel Hobby terms | medium | low | Verify; Pro if needed |

## Owner decisions

| ID | Decision | Blocks | Recommendation / outcome |
|---|---|---|---|
| D1 | Meaning of "all 3D, no 2D" | Stage 1 UI | **Decided:** 3D-first, 2D-safe |
| D2 | Repository and route protection | Stage 1 import | **Decided:** new private repository plus passkey; route never in git. Waiting for the owner to create the repository |
| D3 | Which ASTRA is the fallback | Field plan | **Decided:** ASTRA 1.2 with effects OFF; rehearse export before the first storm |
| D4 | Create a separate Vercel project `iris` | Stage 1 preview | **Approved:** created and linked once the private repository exists, with deployment protection |
| D5 | Voice provider and budget cap | Stage 2 | Decide after the device spike |
| D6 | Wake word | Stage 2+ | Defer; push-to-talk first |
| D7 | Server-side City collector | Stage 4 | Phone-only until 3 storms show value |
| D8 | Speak parentheticals in notes | Stage 2 | Speak everything; expand abbreviations only |
| D9 | City imagery licence inquiry | Stage 3 offline cache | Send the inquiry now |
| D10 | Retention policy | Stage 1 export | Defaults in ARCHITECTURE.md D12 |
| D11 | Visual palette | Stage 5 | Derive from the six-subsystem colours on deep navy; test sunlight and red night mode |
| D12 | Performance and battery targets | Stage 5 | Set after measuring ASTRA on the same phone |

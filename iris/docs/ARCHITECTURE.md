# IRIS architecture: alternatives, recommendations, decisions

Status: **Stage 0.** Nothing here is built. Evidence references point to `AUDIT.md` (F1–F9) or
to cited research.

**Owner decisions recorded 2026-11-29:**

| Decision | Outcome |
|---|---|
| D1 | 3D-first, 2D-safe |
| D2 | New private repository, passkey access, route never in git |
| D3 | ASTRA 1.2 with effects OFF is the fallback |
| D4 | Create a separate Vercel project `iris` with deployment protection, linked to the private repository once it exists |

All other decisions marked *owner* are still open.

## 1. Principles that resolve conflicts

1. **The operator's DONE never depends on anything optional.** That includes the GPU, network,
   cloud voice, City feeds, GPS and the 3D renderer. Every core action has a large touch path that
   works offline with the renderer dead.
2. **Deterministic core, probabilistic edges.** A pure, versioned domain engine owns all state.
   Voice, GPS, AI and feeds only *propose* typed commands or prompts. They never mutate state
   directly.
3. **Say it only after it is durable.** No success sound, word or animation fires before the
   event is committed to storage.
4. **Verbatim means verbatim.** Ted's notes and addresses are spoken from stored text through a
   deterministic text-to-speech path, never generated or paraphrased by a language model.
5. **Measure on the phone.** Performance, audio, imagery and battery claims are provisional until
   measured on the operator's iPhone. Safari exposes neither battery nor thermal state (F7), so
   those measurements are manual.

## 2. System shape

```
 ┌───────────────────────────── iPhone (installed PWA, foreground) ─────────────────────────────┐
 │                                                                                              │
 │  Inputs                    Proposers                    Deterministic core                   │
 │  ─────────                 ─────────                    ──────────────────                   │
 │  touch ──────────────────────────────────────────┐                                           │
 │  mic ─► audio session ─► voice gateway ─► intent ─┤                                          │
 │  GPS ─► sampler ─► filter ─► motion/proximity ────┼─► command validator ─► event log ─► reducer ─► state
 │  City/ECCC ─► intel adapters (provenance) ────────┘   (stop ID, state       (IndexedDB,     (pure fold)
 │                                                        version, idempotency) append-only,      │
 │                                                                              hash-chained)     │
 │  Outputs  ◄──── alert scheduler (priority, dedupe, manoeuvre suppression) ◄─────────────────────┤
 │  speech: verbatim clip bank (offline) │ cloud voice (conversation) │ system TTS (fallback)      │
 │  screen: DOM critical layer (always) + 3D scene (core, map, panels; quality-governed)           │
 └────────────────────────────────────────────────────────────────────────────────────────────────┘
                  │ authenticated HTTPS (only when online)
 ┌────────────────▼─────────── Vercel Functions (IRIS project only) ─────────────────────────────┐
 │ passkey auth │ route delivery │ realtime voice session minting (caps, cost log) │ backup (opt) │
 └───────────────────────────────────────────────────────────────────────────────────────────────┘
```

Module boundaries (`iris/src/`):

| Module | Owns | Depends on |
|---|---|---|
| `domain/` | Route model, stable property IDs, event schema, commands, validator, reducer, undo, clusters, queries ("how many left") | nothing (pure TS, no DOM) |
| `store/` | Append-only log, snapshots, quota and failure handling, migrations, encrypted export and import | `domain` |
| `gps/` | Raw sample capture, filter, motion classifier, proximity evidence, note-timing scheduler, replay, calibration profiles | `domain` |
| `alerts/` | Priority classes, dedupe, suppression, speech queue with interruption | `domain`, `gps` |
| `voice/` | Audio session state machine, push-to-talk, provider adapters, tool gateway, clip bank, availability states | `domain`, `alerts` |
| `intel/` | City ArcGIS and ECCC adapters, freshness states, windrow candidates | `domain` |
| `forecast/` | ETA, history profiles, backtests | `domain` |
| `equipment/` | Registry, incidents, service reminders (events in the same log) | `domain` |
| `render/` | Three.js scene, IRIS core, boot sequence, MapLibre plus 3D layers, quality governor, context-loss recovery | read-only state |
| `ui/` | DOM critical layer, layouts (portrait admin, landscape cockpit), themes, accessibility | everything, read-only plus commands |
| `server/` | Vercel Functions | none client-side |

## 3. Decisions and alternatives

### D1. What "all 3D, no 2D" means *(owner, blocking Stage 1)*

The owner asked for everything to be "well rounded 3-D, no 2-D". The master spec also requires a
2D map fallback, reduced-motion fallback, glanceability, and graceful degradation on device limits.
Those conflict if the request is read literally.

| Option | What it is | Evidence for | Evidence against |
|---|---|---|---|
| A. Literal: everything in WebGL | Text as SDF meshes, buttons as 3D objects, no DOM UI | Maximum visual unity | iOS reclaims WebGL contexts under memory pressure; on context loss DONE would vanish (violates principle 1). Text in perspective is harder to read at a glance from a moving seat. VoiceOver and Dynamic Type need DOM text. Continuous GPU load for 8–10 h with no battery or thermal API (F7) |
| **B. 3D-first, 2D-safe (recommended)** | One spatial scene: persistent IRIS core, pitched 3D map with depth layers, panels that live in the same perspective and lighting. Critical text and controls are crisp DOM elements placed in 3D with CSS transforms synced to the WebGL camera | Looks and moves as one 3D world. DONE survives renderer death. Accessible, legible, glove-sized | More engineering: two compositing layers kept in sync |
| C. Spec as written | 2D-first UI, 3D only where it carries information | Cheapest, most robust | Does not meet the owner's stated intent |

Recommendation B. There is no visible flat UI during normal operation. The flat-safe tier
activates only on WebGL loss, sustained frame-time collapse, or the iOS Reduce Motion setting.
This is a safety property, not a style choice.

### D2. Where IRIS lives and how the route is protected *(owner, blocking Stage 1)*

| Option | Code | Route data | Offline unlock | Risk |
|---|---|---|---|---|
| A. This public repo (`iris/`), route never in git | public | Served by an authenticated Vercel Function from private storage; encrypted at rest on the phone | Passkey with the WebAuthn PRF extension derives the device key (Face ID), offline | Code is public; data is not |
| **B. New private repo, same data model as A (recommended)** | private | as A | as A | Lowest exposure. The owner creates the repo; this session attaches it |
| C. This public repo, strong-passphrase seal (Argon2id, ≥60-bit passphrase) | public | Ciphertext committed publicly | Type the passphrase once per install | Ciphertext is public forever; gloved typing |
| D. ASTRA's 4-digit PIN | — | — | — | **Rejected** (F1) |

WebAuthn PRF support for iCloud Keychain passkeys in Safari 18+ is **unverified on the
operator's device**. Stage 1 includes a spike, with a passphrase fallback. Note that iOS keeps
Home Screen app cookies and storage separate from Safari, so passkey registration happens inside
the installed app.

### D3. Which ASTRA is the fallback *(owner, blocking the field plan only)*

The options are ASTRA 1.0 (pinned, with the field defects in F2) or 1.2 (fixed, plus gamification,
unpinned). IRIS modifies neither and never shares their storage origin. Recommendation: keep
whichever is installed on the phone as the fallback for now. Before the first storm, rehearse
exporting from it.

### D4. Hosting isolation *(owner approval to create a project)*

| Option | Isolation | Notes |
|---|---|---|
| **A. New Vercel project `iris`, root directory `iris/`, build only IRIS branches, deployment protection on (recommended)** | Separate domains, env vars, secrets and logs | Voice API keys never exist in ASTRA's project |
| B. Previews of `operation-blackgate-2` (ASTRA's approach) | Shared project and env-var scope | Voice keys would be available to every branch preview of that project |

Caveat to verify: Vercel's Hobby plan terms restrict commercial use. Operating a business route
may require Pro ($20/month per seat). Check before production use.

`operation-blackgate-2` currently builds every branch. Pushes to the IRIS branch will create
harmless static previews there. Changing that project's settings would touch ASTRA's
infrastructure, so it is left alone.

### D5. Voice provider *(owner, Stage 2; no paid commitment before a measured spike)*

| Option | Shape | Indicative price (secondary sources, Oct–Nov 2026; confirm on vendor pages) | Notes |
|---|---|---|---|
| OpenAI Realtime (gpt-realtime-2.1 / -mini) | Speech-to-speech over WebRTC, ephemeral client token | $32/$64 per M audio tokens in/out (flagship); $10/$20 (mini). About $0.05–0.15 per conversation-minute flagship, $0.02–0.05 mini | Strong tool calling, barge-in. Older realtime model names retire 2027-01-20 |
| Gemini Live (3.8 Live) | Speech-to-speech over WebSocket | $3/$12 per M audio tokens. About $0.023/min before context re-billing | Cheapest headline. Re-bills context per turn |
| Cascaded STT → LLM with tools → TTS (e.g. Deepgram Voice Agent) | Three streaming stages | About $0.065–0.075/min (Deepgram standard) | Most control, more latency, more moving parts |
| On-device only (Web Speech API, or a WASM grammar recogniser) | Local | $0 | Command-grade at best; iOS Home Screen support unverified |

Recommendation: a provider-agnostic gateway. In Stage 2, spike OpenAI Realtime mini and Gemini
Live **on the operator's iPhone** with recorded tractor noise. Measure command accuracy, latency
and cost, then choose with the owner.

Constraints that hold whichever provider is chosen:

- **Gate cloud audio by push-to-talk or a local voice-activity detector.** Streaming the mic for a
  10 h shift would cost roughly 10–40× more and sends ambient cab audio off the phone.
  - Push-to-talk estimate: 15–30 billed audio minutes per shift, about $0.50–$4 per shift
    depending on model and context. To be measured.
- **Verbatim clip bank.** When a route version is imported, synthesise every address, every note
  and a phrase bank once, in IRIS's chosen female voice. Cost is under $1 per route version.
  - Store the clips on the phone and verify each by transcription round-trip and operator review.
  - Play them offline with Web Audio; the clip's duration feeds the note-timing scheduler (D7).
  - The cloud model calls `repeat_note(stopId)`. The client plays the clip and the model does not
    re-speak the note.
- The server mints short-lived session tokens behind passkey auth, enforces a hard daily cap, and
  logs usage without content. No raw audio is recorded by default.
- **Hey IRIS** wake word is an optional later experiment. Porcupine Web needs a commercial
  licence and cross-origin isolation; openWakeWord on iOS Safari is unverified. Push-to-talk comes
  first: a large on-screen control on every screen, plus a Stage 2 spike on a Bluetooth media
  button (Media Session API) as a glove-friendly physical push-to-talk.

### D6. Storage

| Option | For | Against |
|---|---|---|
| **IndexedDB append-only log plus snapshots (recommended)** | Proven on Safari in ASTRA; tiny; transactional per write | Hand-written queries for history |
| SQLite-WASM on OPFS | SQL for analytics | Worker plus SyncAccessHandle complexity, ~1 MB WASM, same eviction rules |

Event envelope (fixes F5):

```ts
interface EventEnvelope<P> {
  v: 1;                      // event schema version
  id: string;                // UUIDv7
  seq: number;               // device-monotonic, gap-free; ordering key (not wall clock)
  device: string;
  shift: string;
  route: { id: string; version: string; sha256: string };
  tWall: number;             // ms epoch, display and reporting only
  tMono: number;             // performance.timeOrigin + performance.now(), for intervals
  stateVersion: number;      // version the command was validated against
  command: string;           // command ID (causation)
  idem: string;              // idempotency key: hash(command type, target, stateVersion)
  source: 'touch' | 'voice' | 'prompt' | 'import' | 'system';
  confidence?: number;       // voice intent confidence when source = 'voice'
  prev: string;              // SHA-256 of the previous envelope (corruption detection)
  payload: P;
}
```

Undo targets an explicit event ID. Spoken "undo that" resolves to the most recent **operator
work event** (done, defer, blocked, reopen, note), never to view-state events such as focus. IRIS
says what it will undo, and asks for confirmation if the target is older than a threshold or not
the current stop.

### D7. GPS, proximity and note timing

- Lifecycle is a state machine, built on the 1.1 lessons: resume on `pageshow`, `visibilitychange`
  and focus; a watchdog on silence; fixes older than 35 s rejected; filter restart after gaps; one
  "tap to resume IRIS" overlay that restores audio, mic, GPS and wake lock in a single gesture
  after iOS reloads the app.
- Raw samples are immutable and batch-written. Derived tracks are recomputable and stored
  separately.
- The motion classifier covers stationary, working (slow with heading reversals, which means
  backing), turning and transit. Prompts are suppressed while manoeuvring, except safety notes.
- **Proximity is evidence, not a trigger.** Each candidate in the window (current stop plus the
  next k) gets a likelihood from accuracy-weighted distance to the parcel and driveway polygons,
  dwell, heading against the driveway axis, and a strong route-order prior. Transitions use
  hysteresis.
- **Cluster mode** precomputes runs of stops with entrances ≤30 m apart (6 runs of ≥4 on this
  route, F4). It announces the cluster and its notes once and advances only on explicit
  completion. GPS is used only for "entered cluster" and "left cluster with work pending".
- **Note timing:** speak when the along-road ETA is ≤ clip duration + 12.5 s + playback latency.
  If the stop is already closer than that when the previous stop completes, speak right after the
  completion confirmation. Field-tune against the 10–15 s target. Never claim sub-GPS precision.

### D8. Spoken notes *(owner)*

Proposed default: speak the full note text, expanding abbreviations only, so parentheticals are
spoken. ASTRA dropped parentheticals (F6). The owner confirms or overrides per note.

### D9. Imagery *(owner, for a licence inquiry)*

Keep the City of Barrie 2023 10 cm ortho. Fix the rendering (F3): request one level above display
zoom, cap at z20, apply night treatment as an overlay, not by darkening the image. Compare captures
at identical zoom on the device.

Email the City to confirm terms for app use and for offline caching. Until confirmed, cache only
tiles the operator actually views, and keep the offline vector basemap built from City roads as
the guaranteed layer.

Google Photorealistic 3D Tiles are not recommended for the cockpit: online only, restrictive
caching terms, per-session cost, unverified Barrie coverage, and heavy on a phone.

### D10. 3D rendering stack

- **Three.js on WebGL2** as the primary path. WebGPU is opt-in only after device testing, because
  of the iOS 26 WebGPU stability reports.
- **Map:** MapLibre GL v5 with a pitched, heading-up camera, plus a Three.js custom layer that
  **shares MapLibre's WebGL context**. That layer draws the route ribbon, translucent driveway
  volumes, the entrance beacon, the tractor and the cluster brackets.
  - City building footprints, if published, give extrusions for spatial context. To verify.
  - Terrain is skipped unless it proves useful: Barrie's relief is modest.
- **IRIS core:** an instanced particle and shell form with real lighting. Its states are idle,
  listening, thinking, speaking, alert, offline and degraded. It persists across screens.
- **Boot:** six constellations bound to **real** readiness checks: route integrity, event ledger,
  position, voice and audio, map and imagery cache, City and weather intel.
  - Each brightens on pass, ambers on warn and reds on fail as its check resolves, then they
    converge into the core.
  - At most ~4 s, skippable, never blocks. The reduced-motion version is a static diagram of the
    same checks.
- A **quality governor** sets tiers 3→2→1 from frame-time percentiles. Rendering is on demand
  (animate only on state change or transition, idle core at low rate). Glow uses additive sprites,
  not full-screen bloom.
- **UI framework:** Preact plus signals for the DOM layer, Three.js used imperatively.
  - Stable DOM nodes prevent the 1.0 "buttons rebuilt every second, taps lost" class of bug.
  - React Three Fiber was rejected: reconciler overhead in the frame loop and bundle size buy
    nothing here.

### D11. City collector *(owner)*

The options are phone-only capture (every 75 s while open, as ASTRA does) or an authorised
server-side collector for continuous history.

A 75 s cadence exceeds what Vercel Cron offers on Hobby (to verify) and GitHub Actions schedules
(5 min minimum, best effort). A collector would need a small always-on host or a coarser cadence.
Nothing is activated without approval. Per-street timing stays low-confidence until at least three
recorded residential-plowing storms.

### D12. Retention and privacy *(owner)*

Proposed defaults:

- **Raw GPS:** kept on the phone for 2 seasons, exported encrypted.
- **Server:** stores no GPS and no audio. It holds route data and, if the owner chooses, encrypted
  backups only.
- **Logs:** redacted to IDs and counts.

## 4. Proposed architecture decision records (ADRs)

| ADR | Decision | Status |
|---|---|---|
| 001 | IRIS is a new app; ASTRA is reference and fallback only | accepted (spec) |
| 002 | IRIS lives in a new private repository; route data never in git; passkey access with offline PRF unlock | **accepted** 2026-11-29 (D2) |
| 003 | Event envelope with monotonic seq, state version, idempotency, hash chain | proposed |
| 004 | Verbatim speech via pre-rendered clip bank; models never speak notes | proposed |
| 005 | 3D-first, 2D-safe rendering with DOM critical layer | **accepted** 2026-11-29 (D1) |
| 006 | Proximity as evidence with route-order prior; cluster mode | proposed |
| 007 | Provider-agnostic voice gateway, push-to-talk-gated cloud audio | proposed (D5) |
| 008 | City 2023 10 cm ortho at z20, no image darkening | proposed (D9) |
| 009 | Separate Vercel project `iris` with deployment protection | **accepted** 2026-11-29 (D4) |
| 010 | ASTRA 1.2 (`4ed8a14`, effects OFF) is the field fallback; IRIS never modifies it | **accepted** 2026-11-29 (D3) |

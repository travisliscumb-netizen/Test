# IRIS Stage 0 audit

Date: 2026-11-29. Auditor: Claude Code session on branch `claude/nice-dijkstra-doixbi`.
Scope: the handoff package, the eight reference screenshots, the ASTRA source at the pinned
commit, the live ASTRA preview, the Vercel project, the private November 28 backup, and the
external services IRIS depends on.

Nothing in ASTRA was modified. ASTRA was inspected in a detached worktree outside the repository.
Customer data was read only to compute counts and hashes. No row, note or address was printed,
logged or committed.

Status labels: **verified** (run or observed in this session), **documented** (claimed by earlier
work, not re-run), **unverified** (needs the phone, the field, or access not yet granted).

---

## 1. Findings that change the plan, most severe first

### F1. The customer route is published in a public repository behind a guessable PIN (P0, verified)

- `travisliscumb-netizen/Test` is **public** (GitHub API: `"visibility": "public"`).
- `astra-snow/public/data/route.sealed.json` holds the full route (addresses, verbatim notes,
  parcel and driveway geometry) as AES-GCM-256 ciphertext. Its key is wrapped by a **4-digit PIN**
  through PBKDF2-SHA256 at 600,000 iterations.
- The whole PIN space is 10⁴ × 6×10⁵ = 6×10⁹ PBKDF2 iterations. That is seconds on one consumer
  GPU and minutes on a CPU. ASTRA's own README states the weakness.
- The same file is served by the ASTRA preview, which has **no Vercel deployment protection**
  (verified: HTTP 200 without authentication; project `passwordProtection` and `ssoProtection`
  disabled).
- Git history is permanent. Re-sealing with a stronger secret protects future copies only. Anyone
  who already cloned the repository keeps the PIN-protected copy.

**Consequence for IRIS:** route data must not be committed to this repository in any form unless
the owner chooses a strong secret (see ARCHITECTURE.md, decision D2). The existing exposure is an
owner decision. Options include making the repository private and treating the route as already
disclosed. IRIS cannot fix it.

### F2. Three ASTRA lines exist; the pinned "fallback" has field defects (P1, verified)

| Line | Where | Status |
|---|---|---|
| ASTRA 1.0 | `claude/snow-ops-next-gen-k8i6qx` @ `0a41174` (pinned in the handoff) | Deployed `dpl_Gc2CC2ndyTzgzAEqTRe8NS2mhneL`, READY |
| ASTRA 1.1 / 1.2 | `claude/funny-feynman-vlpyhx` @ `4ed8a14`, descends from `0a41174` | Deployed 2026-11-29, not mentioned in the handoff |
| Screenshot UI | none: a Claude-artifact prototype ("Window overview", six-cluster intro) | Not present in any branch |

ASTRA 1.1's commit message records defects present in the pinned 1.0:

- GPS was never restarted after iOS reloaded the installed app mid-shift. That meant no position
  and no arrival or "mark it done?" prompts until a new shift.
- The UNDO bar and leaving-prompt buttons were rebuilt every second, so taps were lost.
- Speech could stop after `speechSynthesis.cancel()` on WebKit, leaving audio stuck "interrupted".
- The manifest locked the installed app to portrait, so the landscape layout was unreachable from
  the Home Screen.

1.1/1.2 fix these but add an untested gamification layer (XP, combos, confetti). **Owner decision
D3:** which ASTRA is installed on the working phone and serves as the fallback. IRIS touches neither.

### F3. "Blurry imagery" is a rendering defect, not a data-source problem (P1, verified)

ASTRA uses the City's `Barrie_Ortho_2023_10cm_Cache_WebMercator` service: 10 cm source,
256 px tiles. Service metadata lists levels 0–23. Tiles exist through z22. z23 returns 404.

At Barrie's latitude the ground resolution is z19 21.3 cm/px, z20 10.7 cm/px and z21 5.3 cm/px.
ASTRA requests 256 px tiles at the map's integer zoom with no device-pixel-ratio compensation.
At its driveway zoom (~19.3) on a 3× iPhone, each 21 cm source pixel is stretched about 4×. It
then applies `raster-brightness-max 0.62`, `raster-saturation -0.35` and `raster-opacity 0.82`.

Measured on a public building in downtown Barrie (not a customer), with the same 60 × 40 m
footprint rendered at 1170 px. Sharpness is the variance of the Laplacian; higher is sharper:

| Panel | Source | Sharpness |
|---|---|---|
| A. z19 + ASTRA dimming (current behaviour) | 21.3 cm/px, ×4.2 upscale | 21.6 |
| B. z19 without dimming | 21.3 cm/px, ×4.2 | 19.4 |
| C. **z20 native** | 10.7 cm/px, ×2.1 | **47.2** |
| D. z21 | 5.3 cm/px, ×1.0 | 179.8 (server-upsampled, see below) |

Native-pixel sharpness falls from z20 (498) to z21 (311) to z22 (159). Levels above z20 are
therefore upsampled by the server and add no information. **z20 is the honest ceiling.**

The fix is to request one level above display zoom (e.g. declare `tileSize: 128`), cap the source
at `maxzoom: 20`, and move night dimming out of the image. Re-measure in MapLibre on the actual
iPhone before calling it HD.

The licence is open. The service publishes no licence text, and `exportTilesAllowed` is false.
**Bulk offline caching of City imagery needs written confirmation from the City (decision D9).**
Runtime caching of tiles already viewed is lower risk but should be confirmed in the same request.

Tool: `iris/tools/audit/imagery-compare.py`. The comparison image stays private because the City
licence is unverified.

### F4. Route geometry makes GPS-only stop discrimination physically impossible in clusters (P1, verified)

Computed from the private geocoded backup. Only aggregates are reported here.

- Consecutive driveway-entrance spacing: p10 14 m, p25 18 m, **median 37 m**, p75 87 m, p90 125 m.
- **19 consecutive pairs are under 15 m apart.** That is below the horizontal accuracy an iPhone
  typically reports between houses and trees.
- 39 runs of ≥2 consecutive stops with entrances ≤30 m apart. **6 runs of ≥4**, including one of
  8 stops.

**Consequence:** in clusters, advancement must be driven by route order plus explicit operator
commands. GPS can say "you are in this cluster" and "you left it with work pending". It cannot say
"you are at the third house rather than the second". Per-property learning helps only for
well-separated stops. The spec's mandatory four-adjacent-driveway test describes six real places
on this route.

### F5. Engine contract gaps against IRIS requirements (P1, verified by reading `src/data/events.ts`)

1. **Ordering by device wall clock.** Events are sorted by `t` (ms epoch). An undo applies only if
   `target.t <= undo.t`. A backward clock step (NTP correction, manual change) can silently drop an
   undo or reorder completions. IRIS needs a monotonic per-device sequence plus causal references.
2. **No state version.** Commands are not bound to an expected state version, so stale or
   duplicated voice commands cannot be rejected deterministically.
3. **One undo stack for everything.** `focus`, `plan`, `driveway` and `street` events share the
   stack with `done`. "Undo that" can reverse a focus change instead of the completion the
   operator meant.
4. **Event metadata.** Events carry no provenance (touch, voice, prompt or import), no schema
   version per event, no route version, and no integrity chain.
5. Deduplication is by event ID only. Two physical taps produce two IDs, and the 0.7 s debounce
   lives in the UI. IRIS needs idempotency keys derived from (command, stop, state version).

### F6. Spoken notes are not verbatim (P2, verified, owner decision D8)

`speakable()` deletes parenthetical asides and lowercases capitals before speaking. The IRIS spec
requires "Repeat the note" to be verbatim. Abbreviation expansion ("Cres" spoken as "Crescent") is
pronunciation, not a content change. Dropping parentheticals is a content change. The default
proposed for IRIS is to speak all note content and expand abbreviations only, pending owner
confirmation.

### F7. Platform limits the spec assumes away (P2, research, unverified on device)

- **Battery and thermal state cannot be read by a web app on iOS.** Safari does not implement the
  Battery Status API and exposes no thermal state. Battery per hour must be measured manually on
  the device. Thermal stress can only be inferred from frame-time degradation.
- **Microphone permission does not persist for Home Screen apps.** WebKit bug 327237 (filed
  2026-10-12, open) reports a re-prompt on every launch. The prompt must come from a tap.
- **Audio routing:** opening the mic switches the iOS session to play-and-record. Bluetooth output
  then uses the hands-free profile, at lower quality. Open WebKit bugs report output stuck on the
  receiver (282939) and crackling tones while echo cancellation is active on iOS 26.2+ (326286).
- **WebGPU on iOS 26 ships with stability bugs.** WebKit reports call it "unusable" on some
  devices. WebGL2 must be the primary 3D path.
- ASTRA's `Permissions-Policy` blocks the microphone (`microphone=()`), so IRIS needs its own
  deployment headers.

### F8. Test evidence: what reproduced

| Claim | This session |
|---|---|
| Typecheck | **verified** clean |
| Unit tests 52/52 | **verified** 52/52 (Node 22.23.5) |
| Build + privacy gate | **verified** pass (app 34 KB gz, MapLibre 285 KB gz, dist 3.34 MB) |
| Integrity 8/8 | not reproducible: needs `private/route.json` and `private/route.key` |
| Browser 20/20 | not reproducible: needs the key and PIN. It also ran **Chromium** with iPhone viewport emulation, not WebKit |
| 1,296 simulated visits | not reproducible: needs `private/route.json` |
| Live preview | **verified** loads, service worker registers. Landscape PIN pad overflows the viewport (title and bottom row clipped) |

### F9. Route integrity (verified against the private November 28 backup)

All four backup files match their Dropbox content hashes byte for byte. Script:
`iris/tools/audit/verify-route.mjs`. It prints counts only.

| Check | Result |
|---|---|
| Rows | 162, equal to `expectedCount` |
| Source email | subject "ROUTE NOV 23/26", sent 2026-11-23T20:23:56Z (3:23 PM Eastern) |
| First and last stop match the recorded endpoints | yes / yes |
| Duplicate rows | none |
| Geocoded CSV verbatim line byte-identical to the source row, in order | 162/162 |
| Notes | **18**, each an exact substring of its row |
| ASTRA parser re-run independently | 162 rows, 18 notes, identical note text, identical City street keys |
| Driveway outlines mapped | 156/162 |
| Stops with no open question | 134 by raw count. **152** once 20 informational flags ("street suffix not written, inferred from the City street list") are excluded. Blocking items: 6 no-polygon, #3, #32, #141, #116, as documented |
| Plow class on route stops | 146 residential, 16 secondary |
| Distinct City streets | 21 |

The documented 152 holds, but only under that definition. Twenty stops depend on street-suffix
inference, and IRIS must keep that provenance visible.

---

## 2. Reference screenshots (8, kept private)

All eight show the Claude app's artifact viewer ("Ask or edit", "Share"), not Safari or a Home
Screen app:

- **IMG_1633:** "Window overview" dashboard with six glassy cards (Map, Information, Properties,
  Plow Tracker, Weather, Equipment). Each has a status line.
- **IMG_1634:** "Route command" screen with dimmed aerial, numbered stop pins, a turn card, a
  current-stop card and progress. The aerial is visibly soft, consistent with F3.
- **IMG_1635–1644:** a startup sequence. Six coloured node-and-edge constellations orbit inside
  three ellipses. They collapse into a tangle, shrink, and land on the six card icons as the
  dashboard fades in.

What works: each subsystem has an identity colour, the boot sequence resolves into the working
UI, and the palette is restrained on a deep navy field.

What does not:

- The animation is flat 2D. It has no depth, lighting or parallax.
- The boot is purely decorative. Nothing ties it to subsystem readiness.
- The cards are generic dashboard tiles, the "flat dashboard" pattern the spec rejects.
- The overview has no primary action.

The six-subsystem idea is worth keeping. Its implementation is not.

At least one screenshot contains a customer address. They stay out of the repository.

---

## 3. What IRIS should reuse, and why

| Asset | Reuse | Justification |
|---|---|---|
| Route parser (`route-parse.ts`) | Port with its tests | Independently reproduced 162/162 rows and 18/18 notes today. Matches against the City's own street list |
| Geocoded route data (entrance, curb, parcel, driveway polygons) | Reuse the data after re-verification | Built from City address points, parcels and 2016 driveway polygons, reviewed on 10 cm imagery. Rebuilding has no benefit |
| City ArcGIS and ECCC knowledge (`MUNICIPAL-DATA.md`) | Reuse the facts; rewrite the adapters | Verified semantics (LASTSERVICED = plow **or** salt, overwritten, no history). Adapters need provenance and freshness states |
| Kalman filter concept | Port, with the 1.1 gap-restart fix | Sound and tested. Needs gap handling and stale-fix rejection |
| ETA math (log-normal shrinkage, mean factor, bounded pace) | Reuse concepts; re-validate | Statistically sound. Must be re-validated against real storms |
| Privacy gate in the build | Reuse the pattern | Prevents publishing private strings |
| UI, copilot state machine, map module | **Do not port** | IRIS needs a different interaction model (voice, clusters, 3D, state-versioned commands). Lessons from the 1.1 fixes carry over; the code does not |

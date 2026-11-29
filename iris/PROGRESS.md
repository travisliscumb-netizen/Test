# IRIS progress log

## 2026-11-29: Stage 0 audit and plan

Branch `claude/nice-dijkstra-doixbi` (based on `main` @ `e848eec`). Only `iris/` and a root
`CLAUDE.md` pointer were added. No ASTRA file, branch or Vercel setting was changed.

**Read:**
- The handoff package: START-HERE, master prompt, CLAUDE, CHECKLIST, PROGRESS, the six-page
  ASTRA handoff and all 8 screenshots.
- ASTRA source at `0a41174` in a detached worktree outside the repository.
- ASTRA 1.1 and 1.2 commit history on `claude/funny-feynman-vlpyhx`.
- The live ASTRA preview.
- The Vercel project and deployments.
- The private November 28 Dropbox backup (counts and hashes only).

**Tests actually run:**

| Test | Result |
|---|---|
| ASTRA typecheck | pass |
| ASTRA unit tests | 52/52 pass (Node 22.23.5) |
| ASTRA build and privacy gate | pass |
| Route verification against the private backup (`iris/tools/audit/verify-route.mjs`) | 16/17. The one failure is a definition difference, reconciled in AUDIT F9 |
| Dropbox content hashes of the 4 backup files | 4/4 match |
| Live ASTRA preview in Chromium, iPhone 14 portrait and landscape | loads; service worker registers; landscape PIN pad overflows |
| Imagery comparison at z19–z22 (`iris/tools/audit/imagery-compare.py`) | z20 is the native ceiling (AUDIT F3) |

**Not run:**
- ASTRA integrity 8/8, e2e 20/20 and the simulator: they need the private route key and PIN,
  correctly absent from git.
- Anything on a physical iPhone.

**Deliverables:** `docs/AUDIT.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `IRIS-SPEC.md`
(redacted copy), `CLAUDE.md`, `CHECKLIST.md`, audit tools.

**Owner decisions (answered 2026-11-29):**

| Decision | Outcome |
|---|---|
| D1 | 3D-first, 2D-safe |
| D2 | New private repository, passkey access, route never in git |
| D3 | ASTRA 1.2 with effects OFF is the field fallback |
| D4 | Create a separate Vercel project `iris` with deployment protection |

**ASTRA 1.2 fallback check (`4ed8a14`, detached worktree, read-only):**
- Typecheck: clean.
- Unit tests: 64/64.
- Build and privacy gate: pass.
- Synthetic-fixture browser suite: 17/17. It includes GPS restart after a mid-shift reload,
  foreground restart, the watchdog, UNDO and prompt buttons not rebuilt by the tick, effects OFF
  persisting across reload, and landscape layout.
- Limits: the suite runs Chromium, not WebKit. The real-route suite needs the private key. Not
  tested on the phone.

**Rollback:** delete `iris/` and the root `CLAUDE.md` on this branch. Nothing else changed.

**Next actions:**
1. Owner creates an empty **private** GitHub repository (suggested name `iris`).
2. Attach the repository to the session and move these Stage 0 documents there. This public
   folder is then reduced to a pointer, with the owner's OK.
3. Create the Vercel project `iris`, linked to the private repository, with deployment protection.
4. Begin Stage 1.

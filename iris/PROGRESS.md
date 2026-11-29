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

**Blocking owner decisions:**
- D1: meaning of "all 3D, no 2D".
- D2: repository and route protection.
- D3: which ASTRA is the fallback.
- D4: creating a separate Vercel project.

**Rollback:** delete `iris/` and the root `CLAUDE.md` on this branch. Nothing else changed.

**Next action:** Stage 1 foundation once D1, D2 and D4 are answered.

# IRIS: permanent project instructions

Read `IRIS-SPEC.md` before any work. It is the requirements baseline. Then read
`docs/AUDIT.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md` and the latest `PROGRESS.md` entry.

## Non-negotiables
- ASTRA is the fallback. Never modify `astra-snow/`, the ASTRA branches
  (`claude/snow-ops-next-gen-k8i6qx`, `claude/funny-feynman-vlpyhx`) or the Vercel project
  `operation-blackgate-2`. Never push to `main`.
- Ted's route has 162 stops in his order, with his numbering, and 18 notes kept verbatim. Original
  notes are stored separately from dated operator additions. An operator overlay must be reversible
  in one action.
- Only an explicit operator command (touch or voice) marks a stop DONE. GPS, AI and City feeds may
  prompt; they never complete.
- Success is announced only after a durable write. Failures are shown and spoken, never hidden.
- Every core action works with no network, no AI and no WebGL.

## Privacy (this repository is public)
- No route rows, addresses, notes, coordinates of customer properties, keys, PINs, tokens or
  screenshots of the app with customer data, in any commit, build output, log or test output.
- Private inputs live outside git (`iris/private/` is ignored) or in the private store chosen
  under decision D2.
- Audit and verification tools print counts and hashes only.
- Synthetic fixtures use invented properties, never real customers.

## Engineering rules
- Domain engine: pure TypeScript, no DOM, ordered by monotonic `seq`, every command validated
  against the state version, idempotency keys required.
- Ted's notes and addresses are spoken only from stored text through the verbatim clip bank or a
  deterministic TTS fallback. A language model never speaks them.
- 3D is quality-governed. The DOM critical layer must work with the WebGL context lost.
- Test on Playwright WebKit, not only Chromium. Physical-device and field results are recorded
  only with operator evidence.
- No paid service, production deployment, scheduled collector or new external account without
  owner approval.

## Keep current
`CHECKLIST.md`, `PROGRESS.md` (every milestone: commit, preview URL, tests actually run and
their results, regressions, rollback, owner decisions) and the ADR table in
`docs/ARCHITECTURE.md`.

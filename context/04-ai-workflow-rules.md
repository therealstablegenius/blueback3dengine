# 04 — AI Workflow Rules

<!-- Howard 6-file context: read tracker + unit spec first, mark in progress, implement only the unit, stop/ask on auth/schema/billing, summarize diffs+verification -->

Howard's 6-file context methodology: plan in context/ before prompting,
build from the ground up, verify with receipts.

## Working rules

- Read context/01–06 before editing. Update 06-progress-tracker at every
  milestone; it is the source of truth for what is done and what is gated.
- Zero dependencies unless justified in writing here. Node built-ins only
  so far (crypto, test runner). CommonJS, consistent with blueback-casino.
- Every fix ships with a test that would have caught the bug. Adversarial
  cases included (tamper, forged verdict, cabinet claim mismatch).
- Run `npm test` and `node src/demo.js` before closing any unit. Report
  exact pass counts; never round a failure into a claim.
- Targeted edits only. Never snapshot-overwrite a repo or a live system.
  Nothing pushes or deploys without Howard's explicit go-ahead.
- Verify what exists before rebuilding it. The audit findings are a
  checklist, not a suggestion list.
- Warn once about a risk, then honor Howard's decision without re-flagging.
- Nothing outward in Howard's name without him seeing exact text first.
  Blueback properties stay separate from the campaign, always.

## Unit flow

1. State the unit and its gate (what proves it done).
2. Build the smallest real thing that proves the concept.
3. Tests green, demo run, evidence exported and witnessed.
4. Tracker updated; limits and unproven parts named plainly.
5. Howard reviews; only then push/deploy/next unit.

## Unit discipline

- Read 06-progress-tracker + the active specs/ unit before editing.
- Mark the unit In Progress in the tracker; implement only that unit.
- Stop and ask on auth, schema, billing, outward sends, or photo use.
- Close with exact diffs, commands run, test counts, remaining risks.

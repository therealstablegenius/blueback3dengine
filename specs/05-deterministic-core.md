# Unit 05: Deterministic Core — Causal Op Ring

Status: QUEUED — scaffold landed 2026-12-18 (Howard-supplied). Unit 03 remains the active unit.

## Goal
A deterministic op-log core for presence/settlement event staging: ops
arrive out of order from multiple origins and fold, in fixed
topological order, to identical state on every replica.

## Contract (Howard-supplied)
- Lane: "hard" | "soft" | "best-effort" (deadline classes from the
  architecture principles: hard/soft/best-effort DAG lanes).
- CausalOp: tick, originId, seq, lane, slotId, payload.
- compareCausalOps: total order — tick, then lane rank
  (hard < soft < best-effort), then originId, then seq.
- CausalOpRing: fixed capacity; push returns false on overflow —
  explicit rejection, no silent drops, ever.
- drainSorted: empties the ring in causal order.
- foldSlotState: folds ops into per-slot state in causal order.

## Invariants
- Same op set, any arrival order → identical folded state
  (convergence test).
- Overflow is signaled, never swallowed (overflow test).
- Settlement itself stays on the AXIOM0 evidence chain; this ring is
  staging for presence/settlement events, not a second settlement path.

## Files in Scope
- src/engine/causal-ring.ts (canonical reference, Howard-supplied)
- tests/causal-ring.test.ts (vitest reference, Howard-supplied)
- src/causal-ring.js (JS equivalent, running in this build)
- test/core.test.js (node port of the two vitest cases — what ran)

## Done Checklist
- [x] Convergence: out-of-order ops fold to identical state (node port, green)
- [x] Wraparound/overflow: explicit false, no silent drops (node port, green)
- [ ] Vitest/TS run of the reference files (no TS toolchain in build VM)
- [ ] Wire ring into presence transport (later unit, with Liveblocks go-ahead)

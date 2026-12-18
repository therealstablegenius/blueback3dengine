# 02 — Architecture

<!-- Howard 6-file context: stack/runtime, layer boundaries, invariants (never break) -->

Stack: Node >=18 zero-dependency core (`src/`); browser floor (`floor/`) with pure-JS crypto port; Three.js 0.160.0 pinned for the walkthrough only.

## The verdict contract (the center)

```
checkpoint digest IN  ->  signed verdict OUT
```

- **Checkpoint digest** = SHA-256 over canonical `{machineId, count, head}`
  of the evidence chain at a moment in time. It commits to the exact
  evidence state; change any record and the digest changes.
- **Verdict** = Ed25519 signature over `{checkpointDigest, spinId, decision
  (SETTLE|REFUSE), reasons, mode, issuedAt}`. Asymmetric on purpose: the
  Oriole and any player verify with the published public key; only the
  verdict authority can sign.
- **Modes:** `live` requires `AXIOM0_VERDICT_PRIVATE_KEY_PEM` in the
  environment — no key, no verdicts, no settlement (fail-closed).
  `sandbox` is explicit opt-in, generates an ephemeral keypair, and labels
  every export sandbox. Secrets live in the environment only, never in code.

Ownership question for Howard: in production, does the verdict authority
live inside his AXIOM0 service (this core becomes its client, digest out /
verdict in over an API), or does this module become the reference
implementation AXIOM0 adopts? The contract is the same either way; the
trust boundary moves. Not decided — see 06.

## Spin lifecycle (settlement gate)

1. **COMMIT** — server seed generated, `seedHash` sealed into evidence,
   bet escrowed. The outcome is fixed before the bet is live, and provably so.
2. **REVEAL** — seed published into evidence; reels derived deterministically
   (HMAC-SHA256, rejection sampling, no modulo bias) from seed + spinId +
   client nonce. Anyone can recompute the reels from the record.
3. **VERDICT** — gate recomputes: chain integrity, seed-vs-commitment,
   payout from published paytable, cabinet claim (if any) vs derived truth.
   Checkpoint digest computed over evidence including the reveal; verdict
   signed over it.
4. **SETTLE or REFUSE** — SETTLE credits the derived payout. REFUSE pays
   nothing, refunds escrow if the chain is trustworthy, and freezes the
   floor if the chain itself is broken. No silent overwrite, ever: the
   refusal and its reasons are records too.

## Modules

- `src/axiom0-core.js` — canonical JSON, SHA-256 evidence chain, full-field
  export + verifier, checkpoint digest, verdict authority/verification.
- `src/machine.js` — published weights/paytable, exact RTP by enumeration,
  deterministic reel derivation, honest net classification.
- `src/settlement.js` — `CasinoFloor`: lifecycle + gate + freeze semantics.
- `src/oriole.js` — witness over exported evidence only: chain, commitments,
  derivation, payouts, balances, digests, signatures → SINGS / SILENT.
- `src/ezmerelda.js` — narration from settled records only; guardrails;
  Ollama advisory behind rate cap with local fallback.
- `src/demo.js` — CLI end-to-end, including a tamper demonstration.

## Boundaries that must not blur

- Ezmerelda/Ollama never in the settlement path; remove them and settlement
  is bit-identical.
- The Oriole never reads floor memory; export + public key only.
- Payouts derive from published math; cabinet claims are checked, never trusted.
- PeerPay is the future payout rail (authorization → direct payout) and
  plugs in *after* a SETTLE verdict, never before. Not wired in prototype.

## Invariants (never break)

- Settlement only on a signed SETTLE verdict bound to the checkpoint digest.
- Oriole independence: export + public key only, no floor memory.
- Ezmerelda/Ollama never in the settlement path; settled records only.
- Published math is the settled math; partial returns are net losses.
- Play credits permanently; no campaign content in Blueback properties.

## Architecture principles (Howard-supplied, 2026-12-18)

Governing principles, adopted as staged direction — not a mandate to
build the full engine in this build. Tooling-tax caution is the
staging rationale: implement cheap already-scoped pieces, stage the
rest behind real need.

1. **Determinism-first spatial/causal graphs** — causal delta logs +
   content-addressed chunks (typed ops slot_id/tick/intent_hash, fold
   in fixed topological order), speculative branch pinning on CoW
   Merkle trees O(log N) discard, constraint-certified physics.
2. **Zero-copy frame-paced compute scheduling** — budget-aware DAG
   lanes (hard/soft/best-effort deadlines, frame-time shedding),
   triple-buffered SharedArrayBuffer ring handoffs, temporal
   reprojection for state with velocity+jerk + critically damped
   springs.
3. **Hierarchical streaming & semantic LOD** — semantic culling to
   statistical summaries, virtualized residency pools with
   predictive prefetch.
4. **Local-first edge/offline** — WAL-backed client authority,
   CRDT/op-log sync, auditable agent sandboxes (capability-scoped
   read+propose, invariant-validated before commit).

Honest breakage notes (Howard): FP determinism drift; tooling
tax/overkill risk.

### Mapping to this build

- Causal delta log ≈ AXIOM0 evidence chain: append-only records,
  checkpoint digests, deterministic derivation in the settlement
  path (commit/reveal/HMAC) — determinism alignment already holds
  where money-shaped state moves.
- Auditable agent sandboxes ≈ Ezmerelda/Oriole capability boundaries:
  propose/narrate and witness, never settle; invariant-validated
  before commit is the settlement gate itself.
- Semantic LOD ≈ rack animation scoping guardrail (viewport/LOD/
  reduced-motion gating) and virtualized rack residency.
- WAL/local-first ≈ local presence state + evidence export;
  persistence/CRDT sync staged future work.
- Frame-paced scheduling, CoW Merkle branch pinning, SharedArrayBuffer
  rings, constraint-certified physics: staged, not built here.

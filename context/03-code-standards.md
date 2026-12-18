# 03 — Code Standards: Honest Machine, Honest Evidence

<!-- Howard 6-file context: language, naming, imports, errors, tests/checks -->

Language: JavaScript, CommonJS in `src/`, browser globals in `floor/`, zero dependencies (Three.js CDN pinned for walkthrough only). Errors fail closed with reasons in the record. Every fix ships with a test; `npm test && node src/demo.js` before closing a unit, exact counts reported.

## Honest-machine rules (inherited, non-negotiable)

- Play credits only until every regulatory gate below is cleared by Howard.
- Published math is the real math: weights and paytables in code are the
  ones rendered to the player; RTP is exact (enumerated) or labeled with
  its simulation provenance. No hardcoded drift.
- Partial returns are net losses, labeled as such everywhere — UI,
  narration, records. No win sounds for losing spins.
- No extraction mechanics: no engineered near-misses, no loss-disguised-as-win
  celebration, no chase prompts, no "due/hot/streak" language from any voice
  on the floor, human or model.
- Ezmerelda never urges another spin, a bigger bet, or chasing losses.
  Generated lines pass the guardrail filter or the local brain speaks.
- Ollama is never faked. Unreachable, capped, or unsafe → local fallback,
  labeled as such.
- Rate cap: 1 advisory call / 10s, 200 / day, enforced in the module.
  Client-side caps are labeled client-side; only a server cap is called enforced.

## Evidence standards

- Every state change that matters is a record: session open, commit, reveal,
  settlement, refusal. Records are append-only; corrections are new records,
  never edits.
- Exports carry every field the chain commits to. An export that cannot
  recompute its own chain is a bug, not evidence (2026-12-18 audit lesson).
- Verdicts bind to checkpoint digests; signatures verify against the
  published public key. Sandbox verdicts are labeled sandbox everywhere.
- Refusals state reasons in the record. A frozen floor stays frozen until a
  human resolves the discrepancy; code never papers over it.
- Secrets via environment only. No keys in code, chat, files, or memory.

## Regulatory honesty gates (future gates, NOT claims)

None of the following is held, filed, or implied by this prototype:

1. **Gaming licensing** — jurisdiction, license class, suitability. Howard's call.
2. **RNG certification** — independent lab testing of the outcome derivation
   and seed handling. Deterministic derivation is auditable, not certified.
3. **Responsible gaming** — limits, reality checks, self-exclusion, age/identity
   verification, problem-gambling resources; design with the regulator's rules,
   not around them.
4. **Money movement** — PeerPay authorization + licensed payout provider,
   KYC/AML, tax reporting. Sandbox/provider-test only until then.
5. **Security audit** — independent review of verdict-key custody, seed
   generation, and the settlement gate before any real-money thought.

Simulation ≠ proof. Sandbox ≠ production. A singing Oriole proves the record
recomputes — it does not prove a license, a certification, or a fair business.
Say exactly that, every time.

## Rack + multiplayer sync guardrails (Howard, 2026-12-18 — binding)

1. **Throttle presence broadcasts.** Coalesce cursor/slot-hover updates
   to ~16–33ms (requestAnimationFrame or trailing throttle) so rooms
   don't saturate on rack scrubs. Implemented: `createPresenceCoalescer`
   in floor/rack.js (24ms window, latest-wins, trailing delivery),
   local presence in the shape Liveblocks will consume later.
2. **Scope animations to active rooms.** Pause ping/pulse animation
   when a rack node is outside the viewport or zoomed out past the
   LOD threshold. Implemented: `animationGate` + IntersectionObserver
   + visibilitychange in floor/rooms.js; reduced-motion required.
3. **Preserve layout invariants.** Slot-to-room assignments are
   server/storage state; visual-only slot-highlight animations stay
   local to client presence, never persisted/broadcast as state.
   Implemented: `createRackStore` separates assignments (persisted)
   from presence highlights (ephemeral); tested.

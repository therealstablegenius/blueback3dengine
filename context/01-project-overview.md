# 01 — Project Overview: A Casino Built on AXIOM0

<!-- Howard 6-file context: summary, measurable goals, core user flow, out of scope -->

**Vision (Howard, 2026-12-18):** AXIOM0 is the floor itself. Every spin is an
AXIOM0 event: seed committed before the bet, outcome revealed after, payout
derived from published math, ledger entry sealed into the evidence chain. The
machine cannot pay what the record doesn't prove. Invariants are gates, not
decoration — if the evidence doesn't verify, the cabinet doesn't settle.

**The cast:**
- **AXIOM0** decides what is true. Checkpoint digest in → signed verdict out.
- **Ezmerelda** hosts and narrates, speaking only from settled records.
  Ollama advises inside the rate cap (1 call/10s, 200/day). Neither touches
  money or math; neither is in the settlement path.
- **The Oriole** is the oracle/witness bird. It shares no memory with the
  floor, re-verifies everything from the exported record alone, sings when
  the record proves itself, and goes silent when something doesn't reconcile.
  Silence is the alarm.

**Why this is different:** the industry model depends on the player not being
able to check. This floor is built so a player, a regulator, or a witness
process can independently recompute every spin from the exported evidence —
commitment, reveal, reels, payout, balance, verdict signature.

**What exists (prototype core, this repo):** evidence chain + checkpoint
digest + Ed25519 verdicts (`src/axiom0-core.js`), one cabinet with exact
enumerated RTP (`src/machine.js`, Oriole Classic, 93.74%), settlement gate
(`src/settlement.js`), Oriole witness (`src/oriole.js`), Ezmerelda boundary
(`src/ezmerelda.js`), CLI demo (`src/demo.js`), 21 tests.

**Built on, not rebuilt:** blueback-casino (honest-machine rules, guardrails,
SHA-256 chain lessons from the 2026-12-18 audit), peer-pay (ledger-first,
authorization before money moves), blueback-gaming root stack (commit/reveal
RNG, oracle replication pattern). Audit: `~/workspace/blueback-gaming-audit-2026-12-18.md`.

**Honest status:** play credits only — **not playing for cash, by Howard's
decision (2026-12-18), a permanent design constraint, not a phase.** No real
money, no cash prizes, no deployment, no licensing, no RNG certification. Sandbox verdicts use an ephemeral key and
prove the mechanism only. See 03-code-standards for what is never claimed, and
06-progress-tracker for the gates that remain Howard's calls.

## Measurable goals

- Every spin recomputable from exported evidence alone (Oriole SINGS).
- Exact RTP published from enumeration: 93.74%.
- Tests green with exact counts reported at every unit close.
- Phone-width fit before any web unit is called shipped.

## Core user flow

Enter a room -> spin (commit shown -> reveal -> verdict -> settle) ->
Ezmerelda narrates the settled record -> Oriole witnesses the export ->
export/verify it yourself -> leave any time, limits honored.

## Explicitly out of scope

Real money, cash prizes, PeerPay wiring, licensing path (Howard,
2026-12-18: not playing for cash). Campaign content/photos anywhere
in the casino (Blueback/campaign wall). Fake streams, fake Ollama,
extraction mechanics.

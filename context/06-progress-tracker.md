# 06 — Progress Tracker

Source of truth. Update at every milestone.

## Current phase / active unit

Phase: 777 play mode declutter (Howard 2026-12-18 03:49 CST: standard 777 slot, remove everything else while playing, same wall, game is the attraction). Math unchanged (classic seven/bell/bar/cherry/lemon already; exact RTP 93.74% enumerated), presentation reskinned; play mode hides masthead/host/graph/dealer/evidence/math/nav, proof behind menu, Oriole mini indicator stays, exit to hallway obvious. **Active unit: specs/03-rack-slots.md
(Unit 03: Rack Slot Highlights & Liveblocks Presence Sync) — In
Progress.** Local transport now; Liveblocks adapter stub pending
Howard's key/go-ahead. Unit 04 (3D asset pipeline, spec truncated as
received) queued, not active. Dealer/Ezmerelda presence built;
Howard phone acceptance pending.
Reconciliation: LOD/offscreen animation pausing is out of scope for
Unit 03 per Howard's spec; it stays a recorded guardrail in
03-code-standards for a later unit, not Unit 03 acceptance.

## Done

- [x] 2026-12-18 — Vision set by Howard: casino built on AXIOM0, with an Oriole.
- [x] 2026-12-18 — 6-file context set drafted (this folder) + README + AGENTS.
- [x] 2026-12-18 — Prototype core built locally at `~/workspace/axiom0-casino/`:
  - `src/axiom0-core.js` — evidence chain (SHA-256, full-field export,
    verifier), checkpoint digest, Ed25519 verdicts, live fail-closed /
    explicit sandbox modes.
  - `src/machine.js` — Oriole Classic 3-reel, exact RTP 93.74% by
    enumeration, deterministic commit/reveal derivation, honest net labels.
  - `src/settlement.js` — commit → reveal → verdict → settle/refuse gate;
    claim-mismatch refusal with escrow refund; broken-chain floor freeze.
  - `src/oriole.js` — independent witness from export + public key only;
    SINGS / SILENT with reasons.
  - `src/ezmerelda.js` — settled-record narration, expanded guardrails,
    Ollama advisory behind 1/10s + 200/day cap, local fallback, never faked.
  - `src/demo.js` — CLI end-to-end incl. tamper → Oriole silent.
  - Tests: **21/21 passing** (`npm test`), demo verified.
- [x] 2026-12-18 — Connected rooms built: Casino Floor + Blueback TV
  Lounge + ELI Studio (demo pads, tap-for-sound) + first-person
  Walkthrough (Three.js 0.160.0 pinned, pointer lock/WASD desktop,
  drag-look + move buttons phone). Ezmerelda animated host in every
  room; Howard dealer presence via generated portrait from his non-campaign
  profile reference (Howard confirmed 2026-12-18; campaign photos never
  used — Blueback/campaign wall stands).
- [x] 2026-12-18 — Phone-first floor built (`floor/`): Oriole Classic wired
  through the real settlement gate in the page (commit hash shown before
  reveal, verdict + settle/refuse in the open), Oriole SINGS/SILENT presence,
  Ezmerelda from settled records only, evidence export + witness + tamper
  demo, exact RTP 93.74% on the cabinet, honest partial-return labels,
  loss limit + reality check every 20 spins, leave always one tap, CSP,
  textContent-only. Browser crypto is pure-JS (`floor/crypto-lite.js`:
  SHA-256/HMAC/SHA-512/Ed25519, constants derived, signatures interoperable
  with node:crypto) so the gate does not weaken to fit the browser.
  Sandbox ephemeral verdict key, labeled in UI and every export.
  Tests: **40/40 passing** (21 core + 19 floor/TV/rooms/rack/presence). Blueback TV Casino
  Edition integrated above the floor (custom controls, guide, tap-for-
  sound, Channel 2 default, verified sources, pending slates). Page JS executed
  end-to-end in a DOM harness (spin → settle → Oriole sings → tamper
  silent → re-witness sings → leave); phone-width fit enforced by CSS
  rules + tests (fluid ≤520px container, no fixed width >390px, ≥48px
  targets, 360px breakpoint). No headless browser on the build VM, so
  no screenshot claim; Howard's phone is the acceptance test.

## Deliberately not claimed

- No real money, no license, no RNG certification, no security audit.
- Sandbox verdicts (ephemeral key) prove mechanism only.
- Ollama live path untested against a real endpoint from the build VM;
  advisory tested with injected fetch (safe/unsafe/unreachable/capped).
- Single cabinet, single session, in-memory chain. No persistence,
  no accounts, no multiplayer, no PeerPay wiring yet.

## Next gates — Howard's calls

1. **Verdict contract ownership:** AXIOM0 service issues verdicts (core as
   client) vs this module as reference implementation. Key custody follows.
2. **Persistence:** durable evidence store (floor is in-memory per session).
3. **Deploy:** hosting for the floor page, only on Howard's word.

## Decided

- **Not playing for cash (Howard, 2026-12-18).** Play credits permanently;
  no cash prizes, no PeerPay payout wiring, no licensing path. The value is
  the proven floor, the Oriole, and the audience — monetization, if any, is
  entertainment/brand, never wagering.

## Architectural decisions log

- 2026-12-18 — Not playing for cash, permanently (Howard).
- 2026-12-18 — Browser floor runs the real gate via pure-JS crypto
  port; sandbox ephemeral verdict key labeled everywhere.
- 2026-12-18 — Dealer portrait: non-campaign reference, generated
  portrait; campaign photos excluded by the Blueback/campaign wall.
- 2026-12-18 — Context set aligned to Howard's canonical 6-file
  template naming (03-code-standards, 04-ai-workflow-rules,
  05-ui-context) + specs/ unit files; content merged, not replaced.

- 2026-12-18 — Rack + signal edges integrated from Howard's pasted
  spec (RackSlot, RackRoomNode, RackSignalEdge; references in
  specs/reference/). Guardrails adopted as binding standards.

- 2026-12-18 — Unit 04 scaffold landed (canonical spec
  specs/04-alien-3d-asset.md + manifest schema/sample +
  scripts/validate-asset.py); queued, Unit 03 active. Sample manifest
  validates against schema; validator UNTESTED (no Blender in VM).
- 2026-12-18 — Architecture principles (four pillars) recorded in
  02-architecture with build mapping; staged, tooling-tax caution noted.

- 2026-12-18 (Unit 05): Howard deterministic-core scaffold reconstructed,
  chmod +x, executed — specs/05-deterministic-core.md,
  src/engine/causal-ring.ts + tests/causal-ring.test.ts (vitest
  reference), setup-deterministic-core-monolith.sh ships in repo.
  JS equivalent src/causal-ring.js runs in this build; his two vitest
  cases ported to node runner (convergence + overflow) — green.
  Unit 05 queued/scaffold landed; Unit 03 remains active. Invariants:
  fixed topological fold, explicit overflow=false, no silent drops;
  settlement stays on the evidence chain.
- 2026-12-18 (deploy): Howard directed "Ok push this to git deploy."
  Floor deploys to bluebackgaming.com (Worker; email routing
  untouched). Bio + developer bio live.

- 2026-12-18 (Unit 06): HRM logo video opening (Sean Icyroc
  Raspberry credit), first-person hallway with signed doors to
  Casino Floor / TV Lounge / ELI Studio, room hyperlinks pinned at
  top, deep-link hash routes. Spec specs/06-opening-hallway.md.

- 2026-12-18 (777 + dominoes + cast): standard 777 cabinet play mode
  decluttered (same wall), dominoes built (double-six vs Ezmerelda house
  AI, labeled), cast strip Howard dealer face + Ezmerelda host visible
  in play, nobody else. Tests 45/45. DEPLOYED LIVE bluebackgaming.com
  verified 200 byte-identical assets, MX intact. Git push of these files
  blocked on GitHub write approval in subagent context — parent to push
  (files synced in ~/workspace/blueback-gaming-repo/axiom0-casino/).

- 2026-12-18 (field-test fix): Howard iPhone test — session closed on
  "Leave the floor", SPIN greyed, New session obscured, cast strip
  scrolled away. Fix per his specs (leave any time = exit one tap,
  local-first continuity, cast lock): room/hallway switches never end
  the session (balance/net/spins/evidence resume); explicit End session
  button; loss-limit/reality-check stops unchanged. Play-bar (cast
  strip) sticky; SPIN/New session sticky above browser chrome with
  safe-area padding. Tests 45/45. Interpretation flagged: "Leave the
  floor" relabeled End session so exit ≠ close — Howard to rule if
  wording differs from his spec intent. DEPLOYED LIVE bluebackgaming.com
  (reported byte-identical; resume messaging re-verified on served page
  2026-12-18 ~05:54 CST). Git push of this fix NOT completed — approval
  timed out / background command stopped with card still up; do not
  re-run or re-ask until Howard answers that card, then push synced
  files from ~/workspace/blueback-gaming-repo/axiom0-casino/ so git
  matches live. Howard's iPhone re-test (spin → hallway → return,
  session resumes, cast pinned, SPIN in reach) still pending.

- 2026-12-18 (Ezmerelda seen): generated host portrait replaces pink E badge in cast strip (777+dominoes), host bar, hallway; clipped net-result card fixed (scroll padding + card padding). Tests 45/45. Git push pending Howard approval card — do not re-run; files synced ready-to-push.
- 2026-12-18 (Ezmerelda speaks + cache bust): Howard field report
  "No changes" + "Ezmerelda still doesn't speak." Fix per his specs:
  floor/ezmerelda-voice.js Web Speech host voice (female voice
  selection where available, rate 0.96 / pitch 1.12), muted until
  "Tap to hear Ezmerelda" in hallway / 777 play bar / dominoes play
  bar (visible muted/on/unavailable state), hallway greeting, room
  entry lines, settled-record spin narration only, dominoes reactions;
  guardrail filter on every spoken line; honest unavailable fallback.
  Cache bust: all local CSS/JS/media references versioned
  ?v=20261218-0741-voice1; Worker wrapper (worker.js, run_worker_first)
  serves HTML no-store/no-cache, versioned assets immutable,
  unversioned assets revalidate. Tests 47/47. Git push still pending
  Howard approval card — do not re-run; files synced ready-to-push.

- 2026-12-18 (Unit 04 build-on + Unit 07 hyper engine): Howard "build
  on this" (AxiomRenderEngine) resumed engine thread only; casino
  floor dev remains paused, nothing deployed. Built
  src/engine/asset-pipeline/ (zero-dep): provider interface
  fail-closed (no fake generation; endpoint/key Howard's call, env
  only), retopology (vertex clustering), UV (box-projection fallback
  labeled) + procedural PBR bake (packed ORM), LOD generation
  (parametric recipe scales / clustering), deterministic GLB writer+
  parser, full invariant validator on packaged bytes (manifold,
  winding, degenerate/duplicate, normals, UV coverage, budgets,
  bbox ±1%, pivot, POT, ORM, albedo, ≤8MB, manifest SHA), hash-chained
  stage receipts, decoder hosting plan (DECODER-HOSTING.md; encoders
  not bundled, packages uncompressed). Test asset orbital-relay-pod
  sealed end-to-end: LOD0 40296 / LOD1 13164 / LOD2 2892 tris,
  1.672MB GLB, validation 43/43, rebuild byte-identical
  (sha256 1aac8753…), single-file demo with engine inlined.
  AxiomHyperEngine v2.0 + flight-deck HUD filed at client/engine/
  per Howard paths (SDF raymarched CSG pod, Q32.32, 1024 ring,
  blackbody 3200/6800/11500K); Four Pillars spec
  specs/07-aerospace-pillars.md. Honest labels: shader compile/render
  untested (no browser in VM), determinism scoped to fixed-point
  state (GPU float rendering varies), Blender steps untested,
  gltf-validator not run, emissive spec truncated. Tests: pipeline
  15/15, hyper 3/3 (see npm test total). Howard directed push to
  therealstablegenius/blueback3dengine — see repo staging record.

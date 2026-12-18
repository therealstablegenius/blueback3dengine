# 05 — UI Context: The Floor and the Oriole

<!-- Howard 6-file context: design tokens, component primitives, layout rules, accessibility -->

Tokens: ink #10131c, panel #171b28, oriole orange #f5821f, gold #ffb454/#b8860b, Ezmerelda violet #c4a8ff, Blueback blue #83baff. Primitives: room tabs, proof steps, chips, ghost buttons, marquee headers. Layout: phone-first, fluid <=520px, >=48px targets, 360px breakpoint. Accessibility: aria labels/pressed states, live regions, prefers-reduced-motion, textContent-only rendering.

Prototype is CLI-first (`src/demo.js`) to prove the core. The floor UI is
designed here so the build, when Howard calls for it, starts from intent.

## The floor

- Phone-first, fitted at phone width before it is called shipped. One
  cabinet (Oriole Classic) before a lobby of cabinets.
- Published math on the cabinet face: weights, paytable, exact RTP —
  rendered from the same constants the engine settles with.
- Commit hash shown before the spin resolves; reveal and verdict shown
  after. The player sees the proof happen, in order, every spin.
- Net result stated plainly: net win / push / partial return (net loss) /
  loss. No celebration for returning less than the bet.
- Session ledger and evidence export one tap away. "Verify it yourself"
  is a feature, with the Oriole's verdict on the export.
- Limits set before play (loss/time), reality checks, cash-out/leave
  always visible. Continuing is a choice, not a pull.

## The Oriole's presence

- The Oriole sits above the floor — a witness, not a mascot act. Calm,
  watchful, mostly quiet.
- **Sings** when the record verifies: a brief, warm signal tied to the
  settled record, never to the size of a win.
- **Silent** when something doesn't reconcile — and the UI says why, in
  plain language, with the floor paused. Silence plus explanation; never
  silence plus a spinning cabinet.
- The Oriole never predicts, never urges, never comments on luck. It
  testifies to records. Ezmerelda does the hosting; the Oriole does the witnessing.

## Technical UI rules

- CSP on every page; `textContent`-only rendering for model/record strings.
- Ezmerelda lines sequence-guarded so a slow advisory reply can't land on
  the wrong spin.
- Sound has a working audible path verified on a real phone, or it is not
  called shipped. Presence in the page is not proof.

## Blueback TV — Casino Edition (built 2026-12-18)

- Custom Blueback TV panel above the floor: proprietary marquee, gold
  trim, channel bug, lower-third now-playing. Ambience only; never in
  the settlement path.
- Full custom controls: channel up/down, play/pause, seek ±10s, live
  edge, tap-for-sound (the tap is the iPhone audio gesture), mute,
  volume, guide, fullscreen. Channel 2 (Fountain City TV live) plays
  by default, muted until tap, per Howard's Blueback TV direction.
- Sources verified from Blueback TV code, never invented; pending
  channels show an honest "stream pending" slate. No campaign content.

## Connected rooms (built 2026-12-18)

- Four connected spaces, one animated casino: Casino Floor, Blueback TV
  Lounge, ELI Recording Studio, and a first-person Walkthrough
  (Three.js pinned 0.160.0; pointer lock + WASD on desktop, drag-look +
  move buttons + room tabs on phone).
- ELI Studio: demo pads with WebAudio tap-for-sound, animated meters,
  transport visual, link to eliworkstation.com. Demo only, labeled.
- Ezmerelda is the life of the party: animated host presence in every
  room; floor lines from settled records only, social lines local and
  guardrail-filtered. In the walkthrough she moves room to room.
- Howard the dealer appears through the casino (table, lounge/studio
  chips, walkthrough billboard) via a portrait placeholder slot.
  Campaign photos are HELD pending Howard's confirmation — Blueback/
  campaign separation is his own hard rule; a non-campaign portrait
  can drop into the slot.
- Mystery and mystique: fog, string lights, reveal glow, Oriole in
  the rafters. Atmosphere only — odds/RTP/records stay bright.
  prefers-reduced-motion respected throughout.

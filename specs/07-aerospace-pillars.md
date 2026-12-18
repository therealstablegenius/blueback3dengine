# Unit 07: Four Aerospace-Grade Architectural Pillars + AxiomHyperEngine v2.0

Status: Engine + flight-deck HUD filed 2026-12-18 (Howard-supplied code,
main chat 09:35 CST). Shader compile/render UNTESTED until Howard's
browser test. Casino floor dev remains paused; this is the engine thread.

## The Four Pillars (Howard, verbatim intent)

1. **Infinite-Resolution Signed Distance Fields (Raymarched CSG) +
   Polygon Hybrid** — exact implicit equations evaluated per pixel on
   GPU; infinite geometric curvature at 1mm or 10km, zero LOD popping,
   zero tessellation artifacts.
2. **Fixed-Point Q32.32 Deterministic Physics & Temporal
   Reprojection** — 64-bit Q32.32 fixed-point integer math in a
   lock-stepped ring buffer; bit-identical spatial states across
   client nodes (IEEE-754 drift avoided in core state).
3. **Zero-Allocation Ring-Buffer Memory Architecture** — NASA Power of
   Ten: no dynamic allocation after initialization; pre-allocated
   buffers, zero GC pauses in the tick.
4. **Physically Based Atmospheric & Blackbody Spectral Rendering** —
   analytic Rayleigh/Mie scattering, ACES spectral tone mapping,
   Planckian blackbody shaders (Kelvin -> emissive spectra).

## Filed code

- `client/engine/AxiomHyperEngine.js` — SDF raymarched CSG orbital
  relay pod, Q32.32 fixed-point state, zero-GC 1024-frame telemetry
  ring buffer, blackbody Kelvin shader,
  `injectAxiomTelemetry` (idle 3200K / spin 6800K / singularity
  11500K). Syntax-checked (`node --check` as .mjs). Note: chat paste
  stripped leading indentation; code filed as received otherwise.
- `client/engine/index.html` — flight-deck HUD (importmap pinned
  three@0.170.0), reactor state buttons wired to
  `injectAxiomTelemetry`, live telemetry readout.
- `client/engine/hyper-engine-demo.html` — single-file demo (engine
  inlined into HUD; needs internet for Three.js CDN).

## Honest scope labels

- **Determinism is scoped:** Q32.32 fixed-point *state* transforms are
  deterministic integer math; GPU float *rendering* (raymarching,
  blackbody shader) varies by device/driver. Bit-identical pixels
  across hardware are NOT claimed.
- **Shader compile/render untested** in the build VM (no browser);
  Howard's browser/phone is the acceptance test.
- Zero-GC claim covers the tick's pre-allocated buffers as written;
  `getLatestTelemetry()` allocates a result object per call (HUD poll
  path, outside the render tick).
- Kelvin discrepancy flagged: Howard's HUD prose says Spin Charge
  6,500K; his code (button + inject call) says 6800K. Code kept as
  written; prose number is Howard's to rule.
- Pillars are architecture direction; "aerospace-grade" is Howard's
  design standard, not a certification claim.

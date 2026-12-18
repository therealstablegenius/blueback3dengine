# Draco / KTX2 Decoder Hosting Plan — Unit 04

Status: plan + code hooks landed 2026-12-18. Hosting choice is Howard's.
Nothing here is deployed; casino floor dev remains paused.

## Current state (honest)

- `AxiomRenderEngine` already wires `DRACOLoader` + `KTX2Loader` from
  `options.decodersPath` (default `/decoders/`), expecting
  `draco/` and `basis/` subfolders.
- The Unit 04 pipeline currently packages **uncompressed** GLB
  (orbital-relay-pod: 1.672 MB, inside the ≤8 MB spec gate without
  compression). Draco/KTX2 **encoders are not bundled** — no fake
  compression claims. Decoders are therefore not yet required at
  runtime; they become required the day encoding is switched on.
- `decoders.js` is the single source for the path + file inventory:
  `decoderOptions(basePath)` feeds the engine constructor;
  `requiredDecoderUrls(basePath)` lists the 5 files a host must serve.

## Files to serve (pinned to three@0.160.0)

From the three.js 0.160.0 distribution (`examples/jsm/libs/`):

| URL | Source in three package |
|---|---|
| `/decoders/draco/draco_decoder.js` | `libs/draco/gltf/draco_decoder.js` |
| `/decoders/draco/draco_decoder.wasm` | `libs/draco/gltf/draco_decoder.wasm` |
| `/decoders/draco/draco_wasm_wrapper.js` | `libs/draco/gltf/draco_wasm_wrapper.js` |
| `/decoders/basis/basis_transcoder.js` | `libs/basis/basis_transcoder.js` |
| `/decoders/basis/basis_transcoder.wasm` | `libs/basis/basis_transcoder.wasm` |

Decoder version must match the pinned three version; bump both together.

## Hosting options (Howard's call)

1. **Self-host on the same origin (recommended).** Copy the 5 files into
   the site's static assets under `/decoders/`. Same-origin keeps CSP
   simple (`worker-src 'self' blob:` — Draco/KTX2 spawn workers),
   avoids third-party availability/privacy questions, and matches the
   build-from-the-ground-up posture. `.wasm` must serve as
   `application/wasm`; cache immutable with versioned path
   (e.g. `/decoders/0.160.0/…`) so upgrades never serve stale decoders.
2. **CDN (jsDelivr/unpkg) pinned version.** Zero hosting work:
   `decoderOptions('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/')`
   — but the engine appends `draco/` and `basis/`, while the CDN layout
   is `libs/draco/gltf/` + `libs/basis/`, so this needs a small engine
   path adjustment first. Also adds a third-party runtime dependency
   and CSP allowances (`script-src`, `worker-src`, `connect-src`).
3. **Cloudflare R2 / separate static bucket** under a Blueback domain.
   Same files, own origin; useful if multiple Blueback properties
   share one decoder host. Needs CORS `Access-Control-Allow-Origin`
   for the consuming origins.

## Encoder side (future unit, not built)

- Draco geometry compression + KTX2/Basis texture transcoding at
  package time, then re-validate (validator reads uncompressed GLB;
  compressed packages need decoder-aware validation or pre-compression
  validation receipts — decide when encoding lands).
- Until then the ≤8 MB gate is enforced on uncompressed bytes, which
  is the stricter reading of the spec.

## Verification when hosting lands

Fetch each `requiredDecoderUrls()` entry: expect 200,
`application/wasm` for `.wasm`, and a compressed test asset loading
through `AxiomRenderEngine.loadManifestAsset` with QA report green.

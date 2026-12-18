# Blueback 3D Engine — Unit 04 Asset Pipeline

Built on Howard's `AxiomRenderEngine.js` (Three.js PBR render engine,
`../AxiomRenderEngine.js`) toward a complete 3D generation/rendering
engine, per his Unit 04 alien specs (`specs/04-alien-3d-asset.md`).
Specs alone aren't an engine; this is the machinery under them.
Zero dependencies, Node ≥18, deterministic.

## Pipeline

```
generate -> retopology -> UV/bake -> LOD -> package -> validate -> seal
```

Every stage emits a hash-chained receipt (AXIOM0 evidence pattern).
Validation is a gate: a failing asset is refused with reasons, never
sealed. Same slug + seed + source => byte-identical GLB, manifest,
and receipts.

| File | Role |
|---|---|
| `mesh.js` | Mesh JSON interchange, primitives (box/cylinder/sphere/torus), merge/transform, vertex-clustering decimation, box-projection UVs, orbital-relay-pod recipe |
| `png.js` | Deterministic PNG codec + procedural PBR bake (baseColor sRGB, normal OpenGL +Y, packed ORM R=AO/G=Roughness/B=Metallic, emissive) |
| `glb.js` | Deterministic binary glTF 2.0 writer + parser |
| `validator.js` | Full Unit 04 invariant validator on packaged bytes: manifold, winding, degenerate/duplicate faces, normals, UV range/coverage, tri budgets, bbox ±1%, bottom-center pivot, POT textures, ORM packing, roughness range, metallic binarity, albedo luminance, ≤8 MB, manifest SHA-256 |
| `provider.js` | Prompt/image -> mesh provider interface. HTTP adapter, fail-closed without `BLUEBACK3D_PROVIDER_ENDPOINT` (env only). Recipe provider for honest procedural generation |
| `pipeline.js` | Stage orchestration + receipt chain + manifest sealing |
| `decoders.js` | Draco/KTX2 path + file inventory for the render engine (see `DECODER-HOSTING.md`) |
| `assets/` | Sealed test asset: orbital-relay-pod GLB + manifest + receipts |
| `demo-orbital-relay-pod.html` | Single-file demo: GLB embedded, engine inlined, Three.js 0.160.0 importmap |

## Test asset

`npm run build:pod` runs orbital-relay-pod (1.2 × 2.4 × 1.2 m, seed
42089 from Howard's sample manifest) end-to-end: LOD0 40,296 /
LOD1 13,164 / LOD2 2,892 tris, 1.672 MB GLB, 43/43 validation checks,
receipt chain valid, rebuild byte-identical.

## Honest gaps

- No AI generation provider wired: needs Howard's provider/endpoint/key
  decision (env only). The adapter refuses rather than fakes.
- Draco/KTX2 **encoders** not bundled; packages are uncompressed and
  meet ≤8 MB uncompressed. Decoder hosting plan in `DECODER-HOSTING.md`.
- Blender-dependent steps (retopo/bake in Blender, `scripts/validate-asset.py`)
  UNTESTED — no Blender in the build VM. JS validator covers the
  invariants on packaged bytes instead.
- Khronos gltf-validator 0/0 not run (external tool; CI step).
- Emissive invariant: spec truncated as received at "Emissive:".
- Vertex-clustering LOD/retopo can break manifoldness on thin
  features; validator re-checks and pipeline fails closed.
- Demo renders via CDN Three.js; not phone-verified by Howard yet.

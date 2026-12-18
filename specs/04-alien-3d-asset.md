# Unit 04: Alien 3D Asset Pipeline

Status: Queued (scaffold landed 2026-12-18; Unit 03 remains active)
Source: Howard-supplied scaffold, 2026-12-18 03:22 CST. Canonical spec;
earlier truncated long-form preserved as appendix below.

## QA Checklist

- [ ] gltf-validator: 0 errors / 0 warnings
- [ ] Bounding box within ±1% of manifest dimensions
- [ ] ORM channels packed R=AO, G=Roughness, B=Metallic
- [ ] Draco + KTX2 total ≤ 8MB
- [ ] Manifest records seed, model, SHA-256 of delivered asset

## Canonical files

- `context/manifests/asset-manifest.schema.json` — JSON Schema
  draft 2020-12 (slug pattern, coordinateSystem const
  Y-up-RH-meters, dimensions, lods, sha256 pattern)
- `specs/04-alien-3d-asset.manifest.json` — SAMPLE manifest
  (orbital-relay-pod, seed 42089, placeholder zero checksum;
  not a real asset)
- `scripts/validate-asset.py` — canonical validator location
  (supersedes tools/; headless Blender preflight, UNTESTED — no
  Blender in build VM; tri budget + origin only)
- `tools/validate-gltf.mjs` — machine-checkable invariant stub

## Appendix — earlier long-form spec (truncated as received)

## Invariants (as received)

- Right-handed Y-up, 1 unit = 1m, pivot bottom-center origin.
- Watertight manifold; no inverted normals, no Z-fighting, no
  degenerate triangles (area < 1e-6).
- PBR metal/roughness only; power-of-two textures: 2048 hero,
  1024 secondary.
- BaseColor + Emissive sRGB; Normal/Rough/Metal/AO linear;
  OpenGL +Y normals.
- 3 LODs: LOD0 35–65k tris, UV0 ≥72% efficiency, 10.24px/cm;
  LOD1 12–18k; LOD2 2.5–4.5k; shared atlas.
- Packed ORM: R=AO, G=Roughness 0.08–0.92, B=Metallic binary.
- Albedo luminance cap 30–243.
- Emissive: [TRUNCATED AS RECEIVED]

## In this build

- Invariants applied to casino 3D where assets exist (walkthrough
  uses meters, Y-up, bottom-center placement).
- `tools/validate-gltf.mjs` checks machine-checkable invariants
  (units/pivot declarations, texture POT + color space, LOD naming,
  tri budgets) and labels what it cannot verify (manifold/normals
  need geometry analysis).
- No AI asset generation/retopo/bake pipeline attempted here.

- `tools/validate-asset.py` — Howard's Quick Preflight Validator
  (headless Blender/CI): first mesh, evaluated depsgraph, tri count
  via polygon fan, dimensions 4dp, origin_at_zero within 1e-4,
  pass_lod0 35000–65000, JSON report. **UNTESTED — no Blender in the
  build VM** (syntax-checked only). Limits: tri budget + origin only;
  manifold/normals/UV/texture invariants not yet covered.

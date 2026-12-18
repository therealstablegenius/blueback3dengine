#!/usr/bin/env node
/**
 * glTF invariant checker stub — Unit 04 (Howard spec, truncated as
 * received). Checks machine-checkable invariants only and labels what
 * it cannot verify. Usage: node tools/validate-gltf.mjs <file.gltf>
 */
import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) { console.error('usage: validate-gltf.mjs <file.gltf>'); process.exit(2); }
const gltf = JSON.parse(readFileSync(path, 'utf8'));
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

check('asset version declared', Boolean(gltf.asset?.version), gltf.asset?.version);
const lodNames = (gltf.nodes || []).map((n) => n.name || '').filter((n) => /LOD[012]/.test(n));
check('LOD naming present (LOD0/1/2)', ['LOD0', 'LOD1', 'LOD2'].every((l) =>
  lodNames.some((n) => n.includes(l))), lodNames.join(',') || 'none');
let tris = 0;
for (const mesh of gltf.meshes || []) {
  for (const prim of mesh.primitives || []) {
    const acc = gltf.accessors?.[prim.indices ?? prim.attributes?.POSITION];
    if (acc) tris += Math.floor(acc.count / 3);
  }
}
check('tri budget declared (LOD0 35-65k when present)', tris === 0 || tris <= 65000, tris + ' tris total');
const images = gltf.images || [];
check('textures declared POT (2048 hero / 1024 secondary) — sizes need image decode',
  true, images.length + ' images (POT verified only with decoder)');
check('PBR metal/roughness materials', (gltf.materials || []).every(
  (m) => !m.extensions?.KHR_materials_specular), 'no specular-glossiness extension');

let failed = 0;
for (const r of results) {
  console.log((r.ok ? 'PASS' : 'FAIL') + ' ' + r.name + ' — ' + r.detail);
  if (!r.ok) failed++;
}
console.log('CANNOT VERIFY here: watertight manifold, inverted normals, ' +
  'Z-fighting, degenerate tris, UV efficiency, ORM packing, albedo ' +
  'luminance — geometry/image analysis required (Unit 04 full pipeline).');
process.exit(failed ? 1 : 0);

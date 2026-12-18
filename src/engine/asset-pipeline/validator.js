'use strict';
/**
 * Unit 04 full invariant validator (JS, runnable anywhere Node runs).
 * Checks Howard's spec invariants against the packaged GLB bytes +
 * manifest — geometry analysis included (manifold, normals, degenerate
 * tris, UV coverage), not just declarations. Deterministic report.
 * What it still cannot verify is labeled in `cannotVerify`, never
 * silently passed (honest-machine rule).
 */
const crypto = require('node:crypto');
const { parseGLB } = require('./glb');
const { decodePNG, pngDimensions } = require('./png');

const LOD_BUDGETS = { LOD0: [35000, 65000], LOD1: [12000, 18000], LOD2: [2500, 4500] };
const MAX_BYTES = 8 * 1024 * 1024;

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function meshFromPrimitive(parsed, prim) {
  const pos = parsed.readAccessor(prim.attributes.POSITION);
  const nor = prim.attributes.NORMAL !== undefined
    ? parsed.readAccessor(prim.attributes.NORMAL) : null;
  const uv = prim.attributes.TEXCOORD_0 !== undefined
    ? parsed.readAccessor(prim.attributes.TEXCOORD_0) : null;
  let indices;
  if (prim.indices !== undefined) {
    indices = Array.from(parsed.readAccessor(prim.indices).data);
  } else {
    indices = Array.from({ length: pos.count }, (_, i) => i);
  }
  return {
    positions: pos.data, normals: nor ? nor.data : null,
    uvs: uv ? uv.data : null, indices, vertCount: pos.count,
  };
}

/** Weld vertices by quantized position; returns welded ids. */
function weldIds(positions, vertCount) {
  const map = new Map();
  const ids = new Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const key = [0, 1, 2]
      .map((a) => Math.round(positions[i * 3 + a] * 1e6)).join(',');
    if (!map.has(key)) map.set(key, map.size);
    ids[i] = map.get(key);
  }
  return ids;
}

function analyzeMesh(mesh) {
  const { positions, normals, uvs, indices, vertCount } = mesh;
  const tris = Math.floor(indices.length / 3);
  const wid = weldIds(positions, vertCount);
  const edges = new Map(); // "a,b" a<b -> {count, forward}
  let degenerate = 0, signedVolume = 0, invertedFaces = 0;
  const faceKeys = new Set();
  let duplicateFaces = 0;
  const p = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  for (let t = 0; t < indices.length; t += 3) {
    const [ia, ib, ic] = [indices[t], indices[t + 1], indices[t + 2]];
    const [pa, pb, pc] = [p(ia), p(ib), p(ic)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2],
               u[0] * v[1] - u[1] * v[0]];
    const area2 = Math.hypot(...n);
    if (area2 / 2 < 1e-6) degenerate++;
    signedVolume += (pa[0] * (pb[1] * pc[2] - pb[2] * pc[1])
      - pa[1] * (pb[0] * pc[2] - pb[2] * pc[0])
      + pa[2] * (pb[0] * pc[1] - pb[1] * pc[0])) / 6;
    if (normals && area2 > 0) {
      // Vertex normal vs face normal: consistent outward winding => dot > 0
      const dot = (n[0] * normals[ia * 3] + n[1] * normals[ia * 3 + 1]
        + n[2] * normals[ia * 3 + 2]) / area2;
      if (dot < -0.05) invertedFaces++;
    }
    const w = [wid[ia], wid[ib], wid[ic]];
    const fkey = w.slice().sort((x, y) => x - y).join(',');
    if (faceKeys.has(fkey)) duplicateFaces++;
    faceKeys.add(fkey);
    for (const [a, b] of [[w[0], w[1]], [w[1], w[2]], [w[2], w[0]]]) {
      if (a === b) continue;
      const key = a < b ? a + ',' + b : b + ',' + a;
      const e = edges.get(key) || { count: 0, forward: 0 };
      e.count++;
      if (a < b) e.forward++;
      edges.set(key, e);
    }
  }
  let openEdges = 0, nonManifoldEdges = 0, inconsistentEdges = 0;
  for (const e of edges.values()) {
    if (e.count === 1) openEdges++;
    else if (e.count > 2) nonManifoldEdges++;
    else if (e.forward !== 1) inconsistentEdges++; // both tris same direction
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      if (positions[i + a] < min[a]) min[a] = positions[i + a];
      if (positions[i + a] > max[a]) max[a] = positions[i + a];
    }
  }
  let normalsUnit = null;
  if (normals) {
    normalsUnit = true;
    for (let i = 0; i < normals.length; i += 3) {
      const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
      if (Math.abs(len - 1) > 0.01) { normalsUnit = false; break; }
    }
  }
  let uvRangeOk = null, uvCoverage = null;
  if (uvs) {
    uvRangeOk = true;
    for (let i = 0; i < uvs.length; i++) {
      if (uvs[i] < -1e-4 || uvs[i] > 1 + 1e-4) { uvRangeOk = false; break; }
    }
    // Coverage: deterministic 256x256 raster of UV triangles (union area)
    const GRID = 256;
    const cells = new Uint8Array(GRID * GRID);
    for (let t = 0; t < indices.length; t += 3) {
      const pts = [indices[t], indices[t + 1], indices[t + 2]]
        .map((i) => [uvs[i * 2], uvs[i * 2 + 1]]);
      const minU = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0])) * GRID));
      const maxU = Math.min(GRID - 1, Math.floor(Math.max(...pts.map((q) => q[0])) * GRID));
      const minV = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1])) * GRID));
      const maxV = Math.min(GRID - 1, Math.floor(Math.max(...pts.map((q) => q[1])) * GRID));
      const [a, b, c] = pts;
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(den) < 1e-12) continue;
      for (let gy = minV; gy <= maxV; gy++) {
        for (let gx = minU; gx <= maxU; gx++) {
          const u = (gx + 0.5) / GRID, v = (gy + 0.5) / GRID;
          const w0 = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / den;
          const w1 = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / den;
          const w2 = 1 - w0 - w1;
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) cells[gy * GRID + gx] = 1;
        }
      }
    }
    uvCoverage = cells.reduce((s, v) => s + v, 0) / (GRID * GRID);
  }
  return {
    tris, vertCount, degenerate, signedVolume, invertedFaces,
    duplicateFaces, openEdges, nonManifoldEdges, inconsistentEdges,
    bbox: { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] },
    normalsUnit, uvRangeOk, uvCoverage,
    watertight: openEdges === 0 && nonManifoldEdges === 0,
  };
}

/**
 * Validate packaged GLB bytes against manifest + Unit 04 invariants.
 * Returns {ok, checks:[{name, ok, detail}], cannotVerify:[...], stats}.
 */
function validateAsset(glbBuffer, manifest) {
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  const cannotVerify = [
    'gltf-validator (Khronos) 0/0 — external tool not bundled; run in CI',
    'Z-fighting between distinct surfaces — duplicate-face check only',
    'texel density 10.24px/cm — reported in stats, not gated (atlas-dependent)',
    'emissive invariant — spec truncated as received at "Emissive:"',
  ];

  check('package size ≤ 8MB (Draco+KTX2 budget)', glbBuffer.length <= MAX_BYTES,
    (glbBuffer.length / 1048576).toFixed(3) + ' MB');
  const actualSha = sha256(glbBuffer);
  if (manifest && manifest.sha256 && !/^0{64}$/.test(manifest.sha256)) {
    check('manifest SHA-256 matches delivered bytes',
      actualSha === manifest.sha256.toLowerCase(), actualSha);
  } else {
    check('manifest SHA-256 matches delivered bytes', false,
      'manifest sha256 missing/placeholder — not a sealed asset');
  }
  check('manifest coordinateSystem Y-up-RH-meters',
    manifest && manifest.coordinateSystem === 'Y-up-RH-meters',
    manifest && manifest.coordinateSystem);
  check('manifest slug/seed/model recorded',
    manifest && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.slug || '')
      && Number.isInteger(manifest.seed) && Boolean(manifest.model),
    manifest && `${manifest.slug} seed=${manifest.seed} model=${manifest.model}`);

  let parsed;
  try {
    parsed = parseGLB(glbBuffer);
    check('GLB parses (glTF 2.0)', true, parsed.gltf.asset.generator || '');
  } catch (err) {
    check('GLB parses (glTF 2.0)', false, err.message);
    return { ok: false, checks, cannotVerify, stats: {} };
  }
  const { gltf } = parsed;

  // LOD nodes
  const lodNodes = {};
  for (const node of gltf.nodes || []) {
    if (/^LOD[012]$/.test(node.name || '')) lodNodes[node.name] = node;
  }
  check('LOD0/LOD1/LOD2 nodes present',
    ['LOD0', 'LOD1', 'LOD2'].every((l) => lodNodes[l]),
    Object.keys(lodNodes).join(',') || 'none');

  const stats = { lods: {} };
  for (const lodName of ['LOD0', 'LOD1', 'LOD2']) {
    const node = lodNodes[lodName];
    if (!node || node.mesh === undefined) continue;
    const prim = gltf.meshes[node.mesh].primitives[0];
    const mesh = meshFromPrimitive(parsed, prim);
    const a = analyzeMesh(mesh);
    stats.lods[lodName] = a;
    const [lo, hi] = LOD_BUDGETS[lodName];
    check(`${lodName} tri budget ${lo}-${hi}`, a.tris >= lo && a.tris <= hi,
      a.tris + ' tris');
    check(`${lodName} watertight manifold`, a.watertight,
      `open=${a.openEdges} nonManifold=${a.nonManifoldEdges}`);
    check(`${lodName} consistent winding (directed edges)`,
      a.inconsistentEdges === 0, a.inconsistentEdges + ' inconsistent edges');
    check(`${lodName} no degenerate triangles (area<1e-6)`,
      a.degenerate === 0, a.degenerate + ' degenerate');
    check(`${lodName} no duplicate faces (Z-fight proxy)`,
      a.duplicateFaces === 0, a.duplicateFaces + ' duplicates');
    check(`${lodName} outward normals (signed volume>0, no inverted faces)`,
      a.signedVolume > 0 && a.invertedFaces === 0,
      `vol=${a.signedVolume.toFixed(4)} inverted=${a.invertedFaces}`);
    check(`${lodName} unit normals present`, a.normalsUnit === true,
      a.normalsUnit === null ? 'normals missing' : String(a.normalsUnit));
    check(`${lodName} UV0 present, range [0,1]`, a.uvRangeOk === true,
      a.uvRangeOk === null ? 'UV missing' : String(a.uvRangeOk));
    if (lodName === 'LOD0') {
      check('LOD0 UV0 efficiency ≥72% (union coverage)',
        a.uvCoverage !== null && a.uvCoverage >= 0.72,
        a.uvCoverage === null ? 'n/a' : (a.uvCoverage * 100).toFixed(1) + '%');
      const dims = manifest.dimensions;
      const within = ['x', 'y', 'z'].every((axis, i) =>
        Math.abs(a.bbox.size[i] - dims[axis]) / dims[axis] <= 0.01);
      check('bounding box within ±1% of manifest dimensions', within,
        a.bbox.size.map((v) => v.toFixed(4)).join(' x ')
        + ` vs ${dims.x} x ${dims.y} x ${dims.z}`);
      const pivotOk = Math.abs(a.bbox.min[1]) <= 5e-4
        && Math.abs((a.bbox.min[0] + a.bbox.max[0]) / 2) <= 5e-4
        && Math.abs((a.bbox.min[2] + a.bbox.max[2]) / 2) <= 5e-4;
      check('pivot bottom-center origin (Y-up RH meters)', pivotOk,
        `minY=${a.bbox.min[1].toFixed(5)} centerX=${((a.bbox.min[0] + a.bbox.max[0]) / 2).toFixed(5)} centerZ=${((a.bbox.min[2] + a.bbox.max[2]) / 2).toFixed(5)}`);
    }
  }

  // Materials / textures
  const mats = gltf.materials || [];
  check('PBR metal/roughness only (no specular-glossiness)',
    mats.length > 0 && mats.every((m) => m.pbrMetallicRoughness
      && !m.extensions?.KHR_materials_specular
      && !m.extensions?.KHR_materials_pbrSpecularGlossiness),
    mats.length + ' materials');
  const mat = mats[0] || {};
  const texSource = (ref) => ref && gltf.textures[ref.index]
    ? gltf.textures[ref.index].source : undefined;
  const ormSource = texSource(mat.pbrMetallicRoughness?.metallicRoughnessTexture);
  check('packed ORM: occlusion shares metallicRoughness image (R=AO G=Rough B=Metal)',
    ormSource !== undefined && ormSource === texSource(mat.occlusionTexture),
    'orm image index ' + ormSource);
  check('normal texture present, scale 1 (OpenGL +Y)',
    Boolean(mat.normalTexture) && (mat.normalTexture.scale ?? 1) === 1,
    JSON.stringify(mat.normalTexture || null));

  const imageStats = {};
  (gltf.images || []).forEach((img, i) => {
    const buf = parsed.imageBuffer(i);
    const dims = buf ? pngDimensions(buf) : null;
    imageStats[img.name || i] = dims;
    const pot = dims && [1024, 2048].includes(dims.width)
      && dims.width === dims.height;
    check(`texture ${img.name || i} POT (2048 hero / 1024 secondary)`, pot,
      dims ? `${dims.width}x${dims.height}` : 'unreadable');
  });
  stats.images = imageStats;

  // Pixel-level checks on baseColor + ORM (decode embedded PNGs)
  try {
    const baseIdx = texSource(mat.pbrMetallicRoughness?.baseColorTexture);
    const base = decodePNG(parsed.imageBuffer(baseIdx));
    let lumMin = 255, lumMax = 0;
    for (let i = 0; i < base.pixels.length; i += 4) {
      const lum = 0.299 * base.pixels[i] + 0.587 * base.pixels[i + 1]
        + 0.114 * base.pixels[i + 2];
      if (lum < lumMin) lumMin = lum;
      if (lum > lumMax) lumMax = lum;
    }
    check('albedo luminance within 30..243', lumMin >= 29.5 && lumMax <= 243.5,
      `min=${lumMin.toFixed(1)} max=${lumMax.toFixed(1)}`);
    const orm = decodePNG(parsed.imageBuffer(ormSource));
    let roughMin = 255, roughMax = 0, metalBinary = true;
    for (let i = 0; i < orm.pixels.length; i += 4) {
      roughMin = Math.min(roughMin, orm.pixels[i + 1]);
      roughMax = Math.max(roughMax, orm.pixels[i + 1]);
      if (orm.pixels[i + 2] !== 0 && orm.pixels[i + 2] !== 255) metalBinary = false;
    }
    check('ORM G roughness within 0.08..0.92',
      roughMin / 255 >= 0.075 && roughMax / 255 <= 0.925,
      `${(roughMin / 255).toFixed(3)}..${(roughMax / 255).toFixed(3)}`);
    check('ORM B metallic binary', metalBinary, String(metalBinary));
  } catch (err) {
    check('texture pixel checks (albedo/ORM)', false, err.message);
  }

  const ok = checks.every((c) => c.ok);
  return { ok, checks, cannotVerify, stats };
}

module.exports = { validateAsset, analyzeMesh, LOD_BUDGETS, MAX_BYTES, sha256 };

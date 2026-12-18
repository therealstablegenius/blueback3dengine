'use strict';
/**
 * Unit 04 mesh primitives + deterministic geometry ops.
 * Mesh JSON shape (the pipeline's interchange format):
 *   { name, positions:[x,y,z...], normals:[...]|null, uvs:[u,v...]|null,
 *     indices:[i...] }
 * Right-handed Y-up, 1 unit = 1 meter (Howard Unit 04 invariants).
 * Zero dependencies, deterministic: same inputs -> same bytes out.
 */

function emptyMesh(name) {
  return { name: name || 'mesh', positions: [], normals: [], uvs: [], indices: [] };
}

function pushVertex(m, p, n, uv) {
  m.positions.push(p[0], p[1], p[2]);
  m.normals.push(n[0], n[1], n[2]);
  m.uvs.push(uv[0], uv[1]);
  return m.positions.length / 3 - 1;
}

/** Closed cylinder, axis Y, centered at origin, height h. Caps included. */
function cylinder(name, radiusTop, radiusBottom, height, segments) {
  const m = emptyMesh(name);
  const hy = height / 2;
  // Side (seam vertices duplicated for UV; validator welds by position)
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    // Slope-aware side normal
    const slope = (radiusBottom - radiusTop) / height;
    const inv = 1 / Math.hypot(1, slope);
    const n = [c * inv, slope * inv, s * inv];
    pushVertex(m, [c * radiusBottom, -hy, s * radiusBottom], n, [i / segments, 0]);
    pushVertex(m, [c * radiusTop, hy, s * radiusTop], n, [i / segments, 1]);
  }
  for (let i = 0; i < segments; i++) {
    const b0 = i * 2, t0 = i * 2 + 1, b1 = i * 2 + 2, t1 = i * 2 + 3;
    m.indices.push(b0, t0, b1, t0, t1, b1);
  }
  // Caps (fans)
  for (const cap of [{ y: hy, r: radiusTop, n: [0, 1, 0], flip: false },
                     { y: -hy, r: radiusBottom, n: [0, -1, 0], flip: true }]) {
    const center = pushVertex(m, [0, cap.y, 0], cap.n, [0.5, 0.5]);
    const ringStart = m.positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pushVertex(m, [c * cap.r, cap.y, s * cap.r], cap.n,
        [0.5 + c * 0.5, 0.5 + s * 0.5]);
    }
    for (let i = 0; i < segments; i++) {
      if (cap.flip) m.indices.push(center, ringStart + i, ringStart + i + 1);
      else m.indices.push(center, ringStart + i + 1, ringStart + i);
    }
  }
  return m;
}

/** UV sphere centered at origin. Pole fans, no degenerate triangles. */
function sphere(name, radius, widthSegs, heightSegs) {
  const m = emptyMesh(name);
  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    const phi = v * Math.PI; // 0 at top pole
    const y = Math.cos(phi) * radius;
    const r = Math.sin(phi) * radius;
    for (let ix = 0; ix <= widthSegs; ix++) {
      const u = ix / widthSegs;
      const theta = u * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const inv = 1 / radius;
      pushVertex(m, [x, y, z], [x * inv, y * inv, z * inv], [u, 1 - v]);
    }
  }
  const row = widthSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < widthSegs; ix++) {
      const a = iy * row + ix, b = a + 1, c = a + row, d = c + 1;
      if (iy > 0) m.indices.push(a, b, c);
      if (iy < heightSegs - 1) m.indices.push(b, d, c);
    }
  }
  return m;
}

/** Torus in XZ plane (axis Y), centered at origin. */
function torus(name, radius, tube, radialSegs, tubularSegs) {
  const m = emptyMesh(name);
  for (let j = 0; j <= radialSegs; j++) {
    const v = j / radialSegs;
    const phi = v * Math.PI * 2;
    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      const theta = u * Math.PI * 2;
      const cx = Math.cos(theta) * radius, cz = Math.sin(theta) * radius;
      const x = cx + Math.cos(theta) * Math.cos(phi) * tube;
      const y = Math.sin(phi) * tube;
      const z = cz + Math.sin(theta) * Math.cos(phi) * tube;
      const n = [(x - cx) / tube, y / tube, (z - cz) / tube];
      pushVertex(m, [x, y, z], n, [u, v]);
    }
  }
  const row = tubularSegs + 1;
  for (let j = 0; j < radialSegs; j++) {
    for (let i = 0; i < tubularSegs; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      m.indices.push(a, c, b, b, c, d);
    }
  }
  return m;
}

/** Axis-aligned box centered at origin, 24 verts, outward winding. */
function box(name, sx, sy, sz) {
  const m = emptyMesh(name);
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const faces = [
    { n: [0, 0, 1], c: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], c: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], c: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], c: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    { n: [0, 1, 0], c: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    { n: [0, -1, 0], c: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
  ];
  for (const f of faces) {
    const base = m.positions.length / 3;
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    f.c.forEach((p, i) => pushVertex(m, p, f.n, uvs[i]));
    m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return m;
}

function translate(m, dx, dy, dz) {
  const out = { name: m.name, positions: m.positions.slice(),
    normals: m.normals ? m.normals.slice() : null,
    uvs: m.uvs ? m.uvs.slice() : null, indices: m.indices.slice() };
  for (let i = 0; i < out.positions.length; i += 3) {
    out.positions[i] += dx; out.positions[i + 1] += dy; out.positions[i + 2] += dz;
  }
  return out;
}

function scale(m, sx, sy, sz) {
  const out = { name: m.name, positions: m.positions.slice(),
    normals: m.normals ? m.normals.slice() : null,
    uvs: m.uvs ? m.uvs.slice() : null, indices: m.indices.slice() };
  for (let i = 0; i < out.positions.length; i += 3) {
    out.positions[i] *= sx; out.positions[i + 1] *= sy; out.positions[i + 2] *= sz;
    if (out.normals) {
      let nx = out.normals[i] / sx, ny = out.normals[i + 1] / sy, nz = out.normals[i + 2] / sz;
      const inv = 1 / Math.hypot(nx, ny, nz);
      out.normals[i] = nx * inv; out.normals[i + 1] = ny * inv; out.normals[i + 2] = nz * inv;
    }
  }
  return out;
}

/** Merge meshes into one (parts stay separate shells; each must be closed). */
function merge(name, parts) {
  const out = emptyMesh(name);
  for (const part of parts) {
    const base = out.positions.length / 3;
    out.positions.push(...part.positions);
    if (part.normals) out.normals.push(...part.normals);
    if (part.uvs) out.uvs.push(...part.uvs);
    for (const idx of part.indices) out.indices.push(base + idx);
  }
  if (out.normals.length !== out.positions.length) out.normals = null;
  if (out.uvs.length !== (out.positions.length / 3) * 2) out.uvs = null;
  return out;
}

function triCount(m) { return Math.floor(m.indices.length / 3); }

function boundingBox(m) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = m.positions[i + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

/** Smooth vertex normals from faces (position-welded), deterministic. */
function computeSmoothNormals(m) {
  const weld = new Map();
  const wid = new Array(m.positions.length / 3);
  for (let i = 0; i < wid.length; i++) {
    const key = [0, 1, 2].map((a) => Math.round(m.positions[i * 3 + a] * 1e6)).join(',');
    if (!weld.has(key)) weld.set(key, weld.size);
    wid[i] = weld.get(key);
  }
  const acc = new Float64Array(weld.size * 3);
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
    const p = (i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) {
      const w = wid[i] * 3;
      acc[w] += n[0]; acc[w + 1] += n[1]; acc[w + 2] += n[2];
    }
  }
  const normals = new Array(m.positions.length);
  for (let i = 0; i < wid.length; i++) {
    const w = wid[i] * 3;
    const len = Math.hypot(acc[w], acc[w + 1], acc[w + 2]) || 1;
    normals[i * 3] = acc[w] / len;
    normals[i * 3 + 1] = acc[w + 1] / len;
    normals[i * 3 + 2] = acc[w + 2] / len;
  }
  return normals;
}

/**
 * Deterministic vertex-clustering decimation (retopology/LOD fallback for
 * arbitrary meshes). Grid cell size is binary-searched to approach the
 * target triangle count. Vertices weld to their cell centroid (mean of
 * members, summed in index order). Degenerate/duplicate faces dropped.
 * NOTE: clustering can break manifoldness on thin features — the
 * validator re-checks and the pipeline fails closed if it does.
 */
function clusterDecimate(m, targetTris) {
  if (triCount(m) <= targetTris) {
    return { mesh: m, method: 'identity-within-budget', cellSize: 0 };
  }
  const bb = boundingBox(m);
  const diag = Math.hypot(...bb.size) || 1;
  let lo = diag / 4096, hi = diag / 2, best = null;
  for (let iter = 0; iter < 24; iter++) {
    const cell = Math.sqrt(lo * hi);
    const candidate = clusterOnce(m, cell, bb.min);
    const tris = triCount(candidate);
    if (!best || Math.abs(tris - targetTris) < Math.abs(triCount(best.mesh) - targetTris)) {
      best = { mesh: candidate, method: 'vertex-clustering', cellSize: cell };
    }
    if (tris > targetTris) lo = cell; else hi = cell;
    if (Math.abs(tris - targetTris) <= Math.max(8, targetTris * 0.01)) break;
  }
  return best;
}

function clusterOnce(m, cell, min) {
  const cells = new Map(); // key -> {sum:[x,y,z], n, uvSum:[u,v]}
  const remap = new Array(m.positions.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const p = [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
    const key = p.map((v, a) => Math.floor((v - min[a]) / cell)).join(',');
    let entry = cells.get(key);
    if (!entry) {
      entry = { sum: [0, 0, 0], uvSum: [0, 0], n: 0, id: cells.size };
      cells.set(key, entry);
    }
    entry.sum[0] += p[0]; entry.sum[1] += p[1]; entry.sum[2] += p[2];
    if (m.uvs) { entry.uvSum[0] += m.uvs[i * 2]; entry.uvSum[1] += m.uvs[i * 2 + 1]; }
    entry.n++;
    remap[i] = entry.id;
  }
  const out = emptyMesh(m.name);
  const entries = [...cells.values()].sort((a, b) => a.id - b.id);
  for (const e of entries) {
    out.positions.push(e.sum[0] / e.n, e.sum[1] / e.n, e.sum[2] / e.n);
    out.uvs.push(e.uvSum[0] / e.n, e.uvSum[1] / e.n);
  }
  const seen = new Set();
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = remap[m.indices[t]], b = remap[m.indices[t + 1]], c = remap[m.indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].slice().sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.indices.push(a, b, c);
  }
  if (!m.uvs) out.uvs = null;
  out.normals = computeSmoothNormals(out);
  return out;
}

/** Deterministic box-projection UVs (fallback when a mesh arrives UV-less). */
function boxProjectUVs(m) {
  const bb = boundingBox(m);
  const uvs = new Array((m.positions.length / 3) * 2);
  const normals = m.normals || computeSmoothNormals(m);
  for (let i = 0; i < m.positions.length / 3; i++) {
    const n = [Math.abs(normals[i * 3]), Math.abs(normals[i * 3 + 1]), Math.abs(normals[i * 3 + 2])];
    const axis = n.indexOf(Math.max(...n));
    const [ua, va] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
    uvs[i * 2] = (m.positions[i * 3 + ua] - bb.min[ua]) / (bb.size[ua] || 1);
    uvs[i * 2 + 1] = (m.positions[i * 3 + va] - bb.min[va]) / (bb.size[va] || 1);
  }
  return uvs;
}

/**
 * The Unit 04 sample asset as a real procedural recipe:
 * orbital-relay-pod, exactly 1.2 x 2.4 x 1.2 m, bottom-center pivot.
 * Segment scale selects LOD density; same recipe at every LOD keeps
 * each shell watertight (parametric LOD, no decimation damage).
 */
function orbitalRelayPod(scaleFactor) {
  // Even segment counts keep the 1.2m diameter exact at every LOD.
  const s = (n) => Math.max(8, Math.round((n * scaleFactor) / 2) * 2);
  const parts = [
    // Base plinth: diameter 1.2 (sets X/Z bbox), y 0..0.30
    translate(cylinder('base', 0.52, 0.60, 0.30, s(160)), 0, 0.15, 0),
    // Body column y 0.30..1.50
    translate(cylinder('body', 0.42, 0.48, 1.20, s(160)), 0, 0.90, 0),
    // Relay ring: outer diameter 1.2, center y 1.05
    translate(torus('ring', 0.50, 0.10, s(24), s(96)), 0, 1.05, 0),
    // Sensor dome sphere r 0.45, center y 1.62 (top 2.07)
    translate(sphere('dome', 0.45, s(160), s(80)), 0, 1.62, 0),
    // Antenna mast y 1.95..2.32
    translate(cylinder('mast', 0.025, 0.035, 0.37, s(24)), 0, 2.135, 0),
    // Beacon tip sphere r 0.08, center y 2.32 (top exactly 2.40)
    translate(sphere('beacon', 0.08, s(48), s(24)), 0, 2.32, 0),
    // Four equipment fins (boxes) around the body
    ...[0, 1, 2, 3].map((k) => {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = box('fin' + k, 0.34, 0.70, 0.06);
      // Rotate around Y by a, then offset radially
      const c = Math.cos(a), sn = Math.sin(a);
      const rot = { name: fin.name, positions: [], normals: [], uvs: fin.uvs, indices: fin.indices };
      for (let i = 0; i < fin.positions.length; i += 3) {
        const [x, y, z] = [fin.positions[i], fin.positions[i + 1], fin.positions[i + 2]];
        rot.positions.push(x * c + z * sn, y, -x * sn + z * c);
        const [nx, ny, nz] = [fin.normals[i], fin.normals[i + 1], fin.normals[i + 2]];
        rot.normals.push(nx * c + nz * sn, ny, -nx * sn + nz * c);
      }
      return translate(rot, c * 0.42, 0.85, -sn * 0.42);
    }),
  ];
  return merge('orbital-relay-pod', parts);
}

module.exports = {
  emptyMesh, cylinder, sphere, torus, box, translate, scale, merge,
  triCount, boundingBox, computeSmoothNormals, clusterDecimate,
  boxProjectUVs, orbitalRelayPod,
};

'use strict';
/**
 * Unit 04 generation pipeline: generate -> retopology -> UV/bake ->
 * LOD -> package -> validate -> seal.
 * Every stage emits a hash-chained receipt (AXIOM0 evidence pattern):
 * {stage, method, inputHash, outputHash, prev, hash}. The manifest
 * records seed/model/SHA-256 of the delivered GLB. Deterministic:
 * same slug+seed+source -> byte-identical GLB, manifest, receipts.
 * Validation is a gate: a failing asset is refused, never sealed.
 */
const crypto = require('node:crypto');
const meshLib = require('./mesh');
const { generatePBRTextures } = require('./png');
const { buildGLB, parseGLB } = require('./glb');
const { validateAsset, LOD_BUDGETS } = require('./validator');

function sha256(data) {
  return crypto.createHash('sha256')
    .update(typeof data === 'string' ? data : data).digest('hex');
}

/** Canonical JSON (sorted keys) so hashes recompute anywhere. */
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort()
      .map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function meshHash(mesh) {
  // Hash the float32 bytes the GLB will carry — exact, order-stable.
  const parts = [Buffer.from(mesh.name || '', 'utf8')];
  for (const arr of [mesh.positions, mesh.normals || [], mesh.uvs || []]) {
    const f = Float32Array.from(arr);
    parts.push(Buffer.from(f.buffer, f.byteOffset, f.byteLength));
  }
  const idx = Uint32Array.from(mesh.indices);
  parts.push(Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength));
  return sha256(Buffer.concat(parts));
}

class ReceiptChain {
  constructor(slug, seed) {
    this.slug = slug; this.seed = seed;
    this.receipts = [];
    this.prev = sha256(canonical({ slug, seed, genesis: 'unit04' }));
  }
  add(stage, method, inputHash, outputHash, detail) {
    const body = { stage, method, inputHash, outputHash,
      detail: detail || {}, prev: this.prev };
    const hash = sha256(canonical(body));
    const receipt = { ...body, hash };
    this.receipts.push(receipt);
    this.prev = hash;
    return receipt;
  }
  verify() {
    let prev = sha256(canonical({ slug: this.slug, seed: this.seed, genesis: 'unit04' }));
    for (const r of this.receipts) {
      const { hash, ...body } = r;
      if (body.prev !== prev || sha256(canonical(body)) !== hash) return false;
      prev = hash;
    }
    return true;
  }
}

function meshFromGLB(glbBuffer) {
  const parsed = parseGLB(glbBuffer);
  const prim = parsed.gltf.meshes[0].primitives[0];
  const pos = parsed.readAccessor(prim.attributes.POSITION);
  const nor = prim.attributes.NORMAL !== undefined
    ? parsed.readAccessor(prim.attributes.NORMAL) : null;
  const uv = prim.attributes.TEXCOORD_0 !== undefined
    ? parsed.readAccessor(prim.attributes.TEXCOORD_0) : null;
  const idx = prim.indices !== undefined
    ? Array.from(parsed.readAccessor(prim.indices).data)
    : Array.from({ length: pos.count }, (_, i) => i);
  return { name: 'provider-mesh', positions: Array.from(pos.data),
    normals: nor ? Array.from(nor.data) : null,
    uvs: uv ? Array.from(uv.data) : null, indices: idx };
}

/**
 * runPipeline({slug, seed, model?, prompt?, imageRef?, dimensions,
 *              provider, textureSize?})
 * provider: from provider.js (HTTP adapter or recipe provider).
 * Returns {glb, manifest, receipts, validation} or throws with the
 * validation report attached (err.validation) — fail closed.
 */
async function runPipeline(options) {
  const { slug, seed, dimensions, provider } = options;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug || '')) {
    throw new Error('slug must match manifest schema pattern');
  }
  if (!Number.isInteger(seed)) throw new Error('seed must be an integer');
  if (!provider || typeof provider.generate !== 'function') {
    throw new Error('provider required (see provider.js; no fake generation)');
  }
  const chain = new ReceiptChain(slug, seed);
  const requestHash = sha256(canonical({
    slug, seed, prompt: options.prompt || null,
    imageRef: options.imageRef || null, dimensions,
  }));

  // 1. Generate
  const generated = await provider.generate({
    prompt: options.prompt, imageRef: options.imageRef, seed, dimensions,
  });
  const model = options.model || generated.model || provider.model;
  let mesh = generated.mesh || meshFromGLB(generated.glb);
  mesh = { name: slug, positions: mesh.positions,
    normals: mesh.normals || null, uvs: mesh.uvs || null, indices: mesh.indices };
  chain.add('generate', generated.source, requestHash, meshHash(mesh),
    { model, triangles: meshLib.triCount(mesh) });

  // 2. Retopology: bring LOD0 into budget via clustering if over.
  //    (Under-budget source geometry is kept as-is and labeled; the
  //    validator gates the result either way.)
  let retopoMethod = 'identity-within-budget';
  const beforeRetopo = meshHash(mesh);
  if (meshLib.triCount(mesh) > LOD_BUDGETS.LOD0[1]) {
    const target = Math.floor((LOD_BUDGETS.LOD0[0] + LOD_BUDGETS.LOD0[1]) / 2);
    const decimated = meshLib.clusterDecimate(mesh, target);
    mesh = { ...decimated.mesh, name: slug };
    retopoMethod = decimated.method;
  }
  if (!mesh.normals) mesh = { ...mesh, normals: meshLib.computeSmoothNormals(mesh) };
  chain.add('retopology', retopoMethod, beforeRetopo, meshHash(mesh),
    { triangles: meshLib.triCount(mesh) });

  // 3. UV + bake: ensure UV0 (box projection fallback, labeled), then
  //    bake the PBR texture set deterministically from the seed.
  let uvMethod = 'source-uv0';
  if (!mesh.uvs) {
    mesh = { ...mesh, uvs: meshLib.boxProjectUVs(mesh) };
    uvMethod = 'box-projection-fallback';
  }
  const textureSize = options.textureSize || 1024;
  const textures = generatePBRTextures(seed, textureSize);
  const texHash = sha256(Buffer.concat(
    [textures.baseColor, textures.normal, textures.orm, textures.emissive]));
  chain.add('uv-bake', uvMethod + '+procedural-pbr-bake', meshHash(mesh), texHash,
    { textureSize, channels: 'baseColor/normal/ORM(R=AO,G=Rough,B=Metal)/emissive' });

  // 4. LOD generation: parametric recipe scales when the provider is a
  //    recipe (watertight by construction); otherwise vertex clustering
  //    to budget midpoints (validator re-checks manifoldness).
  const lodMeshes = [];
  let lodMethod;
  if (generated.recipe) {
    lodMethod = 'parametric-recipe-scales';
    const scales = { LOD0: 1.1, LOD1: 0.62, LOD2: 0.28 };
    for (const name of ['LOD0', 'LOD1', 'LOD2']) {
      lodMeshes.push({ name, mesh: { ...generated.recipe(scales[name]), name: slug } });
    }
  } else {
    lodMethod = 'vertex-clustering';
    lodMeshes.push({ name: 'LOD0', mesh });
    for (const name of ['LOD1', 'LOD2']) {
      const target = Math.floor((LOD_BUDGETS[name][0] + LOD_BUDGETS[name][1]) / 2);
      const decimated = meshLib.clusterDecimate(mesh, target);
      lodMeshes.push({ name, mesh: { ...decimated.mesh, name: slug } });
    }
  }
  chain.add('lod', lodMethod, meshHash(mesh),
    sha256(lodMeshes.map((l) => meshHash(l.mesh)).join(':')),
    { triangles: Object.fromEntries(
      lodMeshes.map((l) => [l.name, meshLib.triCount(l.mesh)])) });

  // 5. Package deterministic GLB (uncompressed; Draco/KTX2 encoders not
  //    bundled — see DECODER-HOSTING.md; ≤8MB gate still enforced).
  const glb = buildGLB({
    lods: lodMeshes, textures,
    extras: { slug, seed, model, coordinateSystem: 'Y-up-RH-meters' },
  });
  const glbSha = sha256(glb);
  chain.add('package', 'glb-uncompressed-deterministic', texHash, glbSha,
    { bytes: glb.length });

  // 6. Validate (gate) + seal manifest
  const manifest = {
    slug, seed, model,
    coordinateSystem: 'Y-up-RH-meters',
    dimensions,
    lods: lodMeshes.map((l) => ({ name: l.name, triangles: meshLib.triCount(l.mesh) })),
    sha256: glbSha,
  };
  const validation = validateAsset(glb, manifest);
  chain.add('validate', 'unit04-invariant-validator', glbSha,
    sha256(canonical(validation.checks.map((c) => [c.name, c.ok]))),
    { ok: validation.ok,
      failed: validation.checks.filter((c) => !c.ok).map((c) => c.name) });
  if (!validation.ok) {
    const err = new Error('Unit 04 validation gate refused asset: '
      + validation.checks.filter((c) => !c.ok)
        .map((c) => `${c.name} (${c.detail})`).join('; '));
    err.validation = validation;
    err.receipts = chain.receipts;
    throw err;
  }
  chain.add('seal', 'manifest+receipt-chain', glbSha,
    sha256(canonical(manifest)), { receipts: chain.receipts.length + 1 });

  return { glb, manifest, receipts: chain.receipts, validation, chain };
}

module.exports = { runPipeline, ReceiptChain, canonical, meshHash, sha256 };

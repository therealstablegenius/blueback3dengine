'use strict';
/** Unit 04 asset pipeline tests — validator invariants, pipeline
 *  determinism, provider fail-closed, decimation, PNG codec. */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const mesh = require('../src/engine/asset-pipeline/mesh');
const { encodePNG, decodePNG, generatePBRTextures } =
  require('../src/engine/asset-pipeline/png');
const { buildGLB, parseGLB } = require('../src/engine/asset-pipeline/glb');
const { validateAsset, analyzeMesh } =
  require('../src/engine/asset-pipeline/validator');
const { createProvider, createRecipeProvider, ProviderNotConfiguredError } =
  require('../src/engine/asset-pipeline/provider');
const { runPipeline, ReceiptChain } =
  require('../src/engine/asset-pipeline/pipeline');
const { decoderOptions, requiredDecoderUrls } =
  require('../src/engine/asset-pipeline/decoders');

const DIMS = { x: 1.2, y: 2.4, z: 1.2 };
const podProvider = () =>
  createRecipeProvider(mesh.orbitalRelayPod, 'procedural-recipe:orbital-relay-pod');
const buildPod = () => runPipeline({
  slug: 'orbital-relay-pod', seed: 42089, dimensions: DIMS,
  provider: podProvider(), textureSize: 1024,
});

function analyzable(m) {
  return { positions: Float64Array.from(m.positions),
    normals: m.normals ? Float64Array.from(m.normals) : null,
    uvs: m.uvs ? Float64Array.from(m.uvs) : null,
    indices: m.indices, vertCount: m.positions.length / 3 };
}

test('primitives are watertight, outward, non-degenerate', () => {
  for (const m of [mesh.box('b', 1, 2, 1), mesh.cylinder('c', 0.4, 0.6, 1, 32),
                   mesh.sphere('s', 0.5, 32, 16), mesh.torus('t', 0.5, 0.1, 16, 32)]) {
    const a = analyzeMesh(analyzable(m));
    assert.equal(a.watertight, true, m.name + ' open=' + a.openEdges);
    assert.equal(a.inconsistentEdges, 0, m.name);
    assert.equal(a.degenerate, 0, m.name);
    assert.equal(a.invertedFaces, 0, m.name);
    assert.ok(a.signedVolume > 0, m.name);
  }
});

test('orbital relay pod: exact bbox + LOD budgets at recipe scales', () => {
  const cases = [[1.1, 35000, 65000], [0.62, 12000, 18000], [0.28, 2500, 4500]];
  for (const [scale, lo, hi] of cases) {
    const m = mesh.orbitalRelayPod(scale);
    const bb = mesh.boundingBox(m);
    assert.deepEqual(bb.size.map((v) => Number(v.toFixed(4))), [1.2, 2.4, 1.2]);
    assert.equal(bb.min[1], 0);
    const tris = mesh.triCount(m);
    assert.ok(tris >= lo && tris <= hi, `scale ${scale}: ${tris} tris`);
  }
});

test('PNG codec round-trips and is deterministic', () => {
  const px = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < px.length; i++) px[i] = (i * 37) % 256;
  const a = encodePNG(4, 4, px);
  const b = encodePNG(4, 4, px);
  assert.ok(a.equals(b));
  const decoded = decodePNG(a);
  assert.equal(decoded.width, 4);
  assert.deepEqual(Array.from(decoded.pixels), Array.from(px));
});

test('procedural PBR textures obey ORM/albedo invariants', () => {
  const tex = generatePBRTextures(42089, 256);
  const orm = decodePNG(tex.orm);
  for (let i = 0; i < orm.pixels.length; i += 4) {
    const rough = orm.pixels[i + 1] / 255;
    assert.ok(rough >= 0.08 && rough <= 0.92);
    assert.ok(orm.pixels[i + 2] === 0 || orm.pixels[i + 2] === 255);
  }
  const base = decodePNG(tex.baseColor);
  for (let i = 0; i < base.pixels.length; i += 4) {
    const lum = 0.299 * base.pixels[i] + 0.587 * base.pixels[i + 1]
      + 0.114 * base.pixels[i + 2];
    assert.ok(lum >= 29.5 && lum <= 243.5, 'lum ' + lum);
  }
});

test('pipeline seals orbital-relay-pod: validation 43/43, chain valid', async () => {
  const r = await buildPod();
  assert.equal(r.validation.ok, true,
    JSON.stringify(r.validation.checks.filter((c) => !c.ok)));
  assert.equal(r.validation.checks.length, 43);
  assert.equal(r.chain.verify(), true);
  assert.equal(r.receipts.length, 7);
  assert.deepEqual(r.receipts.map((x) => x.stage),
    ['generate', 'retopology', 'uv-bake', 'lod', 'package', 'validate', 'seal']);
  assert.ok(r.glb.length <= 8 * 1024 * 1024);
  assert.equal(r.manifest.coordinateSystem, 'Y-up-RH-meters');
  assert.equal(r.manifest.seed, 42089);
});

test('pipeline is deterministic: same seed -> byte-identical GLB+manifest', async () => {
  const a = await buildPod();
  const b = await buildPod();
  assert.ok(a.glb.equals(b.glb));
  assert.deepEqual(a.manifest, b.manifest);
  assert.deepEqual(a.receipts, b.receipts);
});

test('validator refuses tampered GLB (sha mismatch) and placeholder sha', async () => {
  const r = await buildPod();
  const tampered = Buffer.from(r.glb);
  tampered[tampered.length - 10] ^= 0xff;
  const v1 = validateAsset(tampered, r.manifest);
  assert.equal(v1.ok, false);
  assert.equal(v1.checks.find((c) => c.name.includes('SHA-256')).ok, false);
  const v2 = validateAsset(r.glb, { ...r.manifest, sha256: '0'.repeat(64) });
  assert.equal(v2.ok, false);
});

test('validator catches open mesh / inverted winding', () => {
  const open = mesh.box('open', 1, 1, 1);
  open.indices = open.indices.slice(0, -6); // remove one face
  const a = analyzeMesh(analyzable(open));
  assert.equal(a.watertight, false);
  assert.ok(a.openEdges > 0);
  const flipped = mesh.sphere('f', 0.5, 16, 8);
  for (let t = 0; t < flipped.indices.length; t += 3) {
    [flipped.indices[t + 1], flipped.indices[t + 2]] =
      [flipped.indices[t + 2], flipped.indices[t + 1]];
  }
  const b = analyzeMesh(analyzable(flipped));
  assert.ok(b.signedVolume < 0);
  assert.ok(b.invertedFaces > 0);
});

test('GLB round-trip: parse(build) preserves LOD nodes + geometry counts', async () => {
  const r = await buildPod();
  const parsed = parseGLB(r.glb);
  assert.deepEqual(parsed.gltf.nodes.map((n) => n.name), ['LOD0', 'LOD1', 'LOD2']);
  assert.equal(parsed.gltf.asset.extras.seed, 42089);
  const prim = parsed.gltf.meshes[0].primitives[0];
  assert.equal(parsed.readAccessor(prim.indices).count, 40296 * 3);
});

test('provider fails closed without endpoint; no fake generation', () => {
  const saved = process.env.BLUEBACK3D_PROVIDER_ENDPOINT;
  delete process.env.BLUEBACK3D_PROVIDER_ENDPOINT;
  try {
    assert.throws(() => createProvider({}), ProviderNotConfiguredError);
  } finally {
    if (saved !== undefined) process.env.BLUEBACK3D_PROVIDER_ENDPOINT = saved;
  }
});

test('provider adapter sends invariants and refuses bad responses', async () => {
  let sentBody = null;
  const provider = createProvider({
    endpoint: 'https://provider.example/generate', model: 'test-model',
    fetchImpl: async (url, init) => {
      sentBody = JSON.parse(init.body);
      return { ok: true, json: async () => ({ mesh: mesh.box('m', 1, 1, 1) }) };
    },
  });
  const out = await provider.generate({ prompt: 'pod', seed: 7, dimensions: DIMS });
  assert.equal(out.source, 'provider-mesh');
  assert.equal(sentBody.invariants.coordinateSystem, 'Y-up-RH-meters');
  assert.equal(sentBody.seed, 7);
  const bad = createProvider({
    endpoint: 'https://provider.example/generate',
    fetchImpl: async () => ({ ok: true, json: async () => ({ nope: true }) }),
  });
  await assert.rejects(() => bad.generate({ prompt: 'x', seed: 1, dimensions: DIMS }),
    /refused/);
  const down = createProvider({
    endpoint: 'https://provider.example/generate',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  await assert.rejects(() => down.generate({ prompt: 'x', seed: 1, dimensions: DIMS }),
    /no fallback/);
});

test('cluster decimation reduces tris deterministically toward target', () => {
  const src = mesh.sphere('s', 0.6, 128, 64); // ~16k tris
  const a = mesh.clusterDecimate(src, 3000);
  const b = mesh.clusterDecimate(src, 3000);
  assert.equal(mesh.triCount(a.mesh), mesh.triCount(b.mesh));
  assert.ok(Math.abs(mesh.triCount(a.mesh) - 3000) < 900,
    mesh.triCount(a.mesh) + ' tris');
  assert.equal(a.method, 'vertex-clustering');
  const within = mesh.clusterDecimate(mesh.box('b', 1, 1, 1), 3000);
  assert.equal(within.method, 'identity-within-budget');
});

test('receipt chain detects tampering', () => {
  const chain = new ReceiptChain('slug-a', 1);
  chain.add('generate', 'm', 'a'.repeat(64), 'b'.repeat(64), {});
  chain.add('seal', 'm', 'b'.repeat(64), 'c'.repeat(64), {});
  assert.equal(chain.verify(), true);
  chain.receipts[0].detail = { forged: true };
  assert.equal(chain.verify(), false);
});

test('decoder options enforce trailing slash and list required URLs', () => {
  assert.deepEqual(decoderOptions(), { decodersPath: '/decoders/' });
  assert.throws(() => decoderOptions('/decoders'), /end with \//);
  const urls = requiredDecoderUrls('/decoders/');
  assert.ok(urls.includes('/decoders/draco/draco_decoder.wasm'));
  assert.ok(urls.includes('/decoders/basis/basis_transcoder.wasm'));
  assert.equal(urls.length, 5);
});

test('sealed asset files on disk match manifest (if built)', () => {
  const dir = path.join(__dirname, '..', 'src/engine/asset-pipeline/assets');
  const glbPath = path.join(dir, 'orbital-relay-pod.glb');
  if (!fs.existsSync(glbPath)) return; // build script produces these
  const manifest = JSON.parse(fs.readFileSync(
    path.join(dir, 'orbital-relay-pod.manifest.json'), 'utf8'));
  const v = validateAsset(fs.readFileSync(glbPath), manifest);
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
});

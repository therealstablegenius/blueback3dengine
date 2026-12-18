'use strict';
/**
 * Deterministic binary glTF 2.0 (.glb) writer + parser — Unit 04.
 * Writer: fixed key order, fixed buffer layout, no timestamps, so the
 * same meshes + textures + seed produce byte-identical GLB (the manifest
 * SHA-256 is meaningful). Parser: enough of glTF 2.0 to feed the
 * validator (accessors, nodes, meshes, materials, embedded images).
 * Compression note: Draco/KTX2 encoders are NOT bundled (see
 * DECODER-HOSTING.md); packages are uncompressed and must still meet
 * the ≤8MB spec gate. The render engine already wires the decoders.
 */

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

function pad4(buf, byte) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, byte)]);
}

/**
 * Build a GLB from LOD meshes sharing one PBR material + texture set.
 * lods: [{name:'LOD0', mesh}] textures: {baseColor,normal,orm,emissive}
 * (PNG Buffers). extras: recorded under asset.extras (seed, slug, model).
 */
function buildGLB({ lods, textures, extras }) {
  const binParts = [];
  const bufferViews = [];
  const accessors = [];
  let binLength = 0;
  const addView = (buf, target) => {
    const aligned = pad4(buf, 0);
    const view = { buffer: 0, byteOffset: binLength, byteLength: buf.length };
    if (target) view.target = target;
    bufferViews.push(view);
    binParts.push(aligned);
    binLength += aligned.length;
    return bufferViews.length - 1;
  };
  const addAccessor = (view, componentType, count, type, minMax) => {
    const acc = { bufferView: view, componentType, count, type };
    if (minMax) { acc.min = minMax.min; acc.max = minMax.max; }
    accessors.push(acc);
    return accessors.length - 1;
  };

  const meshes = [];
  const nodes = [];
  for (const { name, mesh } of lods) {
    const pos = Float32Array.from(mesh.positions);
    const nor = Float32Array.from(mesh.normals);
    const uv = Float32Array.from(mesh.uvs);
    const vertCount = mesh.positions.length / 3;
    const idx = vertCount > 65535
      ? Uint32Array.from(mesh.indices) : Uint32Array.from(mesh.indices);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        const v = mesh.positions[i + a];
        if (v < min[a]) min[a] = v;
        if (v > max[a]) max[a] = v;
      }
    }
    const posAcc = addAccessor(
      addView(Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), 34962),
      5126, vertCount, 'VEC3', { min, max });
    const norAcc = addAccessor(
      addView(Buffer.from(nor.buffer, nor.byteOffset, nor.byteLength), 34962),
      5126, vertCount, 'VEC3');
    const uvAcc = addAccessor(
      addView(Buffer.from(uv.buffer, uv.byteOffset, uv.byteLength), 34962),
      5126, vertCount, 'VEC2');
    const idxAcc = addAccessor(
      addView(Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength), 34963),
      5125, mesh.indices.length, 'SCALAR');
    meshes.push({
      name: name + '-mesh',
      primitives: [{
        attributes: { POSITION: posAcc, NORMAL: norAcc, TEXCOORD_0: uvAcc },
        indices: idxAcc,
        material: 0,
      }],
    });
    nodes.push({ name, mesh: meshes.length - 1 });
  }

  // Images (embedded PNG). ORM image is shared by occlusion +
  // metallicRoughness (packed R=AO, G=Roughness, B=Metallic per spec).
  const imageDefs = [
    ['baseColor', textures.baseColor],
    ['normal', textures.normal],
    ['orm', textures.orm],
    ['emissive', textures.emissive],
  ];
  const images = imageDefs.map(([name, buf]) => ({
    name, mimeType: 'image/png', bufferView: addView(buf),
  }));
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const gltfTextures = images.map((_, i) => ({ sampler: 0, source: i }));

  const gltf = {
    asset: {
      version: '2.0',
      generator: 'Blueback3DEngine Unit04 pipeline (deterministic)',
      extras: extras || {},
    },
    scene: 0,
    scenes: [{ name: (extras && extras.slug) || 'asset', nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: [{
      name: 'unit04-pbr-metalrough',
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicRoughnessTexture: { index: 2 },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
      },
      normalTexture: { index: 1, scale: 1.0 },
      occlusionTexture: { index: 2, strength: 1.0 },
      emissiveTexture: { index: 3 },
      emissiveFactor: [1, 1, 1],
    }],
    textures: gltfTextures,
    images,
    samplers,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binLength }],
  };

  const jsonBuf = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const binBuf = Buffer.concat(binParts);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonBuf.copy(out, 20);
  const binOff = 20 + jsonBuf.length;
  out.writeUInt32LE(binBuf.length, binOff);
  out.writeUInt32LE(CHUNK_BIN, binOff + 4);
  binBuf.copy(out, binOff + 8);
  return out;
}

const COMPONENT = {
  5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2],
  5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4],
};
const TYPE_SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Parse a GLB buffer into {gltf, bin, readAccessor(i), imageBuffer(i)}. */
function parseGLB(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== GLB_MAGIC) {
    throw new Error('not a GLB (bad magic)');
  }
  const version = buf.readUInt32LE(4);
  if (version !== 2) throw new Error('unsupported GLB version ' + version);
  let off = 12, gltf = null, bin = Buffer.alloc(0);
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === CHUNK_JSON) gltf = JSON.parse(data.toString('utf8'));
    else if (type === CHUNK_BIN) bin = data;
    off += 8 + len;
  }
  if (!gltf) throw new Error('GLB missing JSON chunk');

  function readAccessor(i) {
    const acc = gltf.accessors[i];
    const view = gltf.bufferViews[acc.bufferView];
    const [Ctor, compSize] = COMPONENT[acc.componentType];
    const comps = TYPE_SIZE[acc.type];
    const stride = view.byteStride || compSize * comps;
    const start = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new Float64Array(acc.count * comps);
    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const readOne = {
      5120: (o) => dv.getInt8(o), 5121: (o) => dv.getUint8(o),
      5122: (o) => dv.getInt16(o, true), 5123: (o) => dv.getUint16(o, true),
      5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true),
    }[acc.componentType];
    for (let n = 0; n < acc.count; n++) {
      for (let c = 0; c < comps; c++) {
        let v = readOne(start + n * stride + c * compSize);
        if (acc.normalized) {
          const max = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[acc.componentType];
          v = Math.max(v / max, -1);
        }
        out[n * comps + c] = v;
      }
    }
    return { data: out, count: acc.count, type: acc.type, componentType: acc.componentType };
  }

  function imageBuffer(i) {
    const img = gltf.images[i];
    if (img.bufferView === undefined) return null;
    const view = gltf.bufferViews[img.bufferView];
    return bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
  }

  return { gltf, bin, readAccessor, imageBuffer };
}

module.exports = { buildGLB, parseGLB };

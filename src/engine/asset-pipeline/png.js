'use strict';
/**
 * Minimal deterministic PNG encode/decode (8-bit RGB/RGBA) on node:zlib.
 * Unit 04 textures are embedded PNGs in the GLB; the validator decodes
 * them back to check POT size, ORM packing, roughness range, metallic
 * binarity, and albedo luminance. Zero dependencies.
 */
const zlib = require('node:zlib');

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** pixels: Uint8Array RGBA, width*height*4. Deterministic for same input. */
function encodePNG(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none (deterministic, simple)
    Buffer.from(pixels.buffer, pixels.byteOffset + y * stride, stride)
      .copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decode 8-bit RGB (type 2) or RGBA (type 6) PNG. Throws on anything else. */
function decodePNG(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error('not a PNG');
  }
  let off = 8, width = 0, height = 0, colorType = -1, bitDepth = 0;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
      if (data[12] !== 0) throw new Error('interlaced PNG unsupported');
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = new Uint8Array(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) v = (v + paeth(a, b, c)) & 0xff;
      else if (filter !== 0) throw new Error('bad PNG filter ' + filter);
      cur[x] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * channels, di = (y * width + x) * 4;
      out[di] = cur[si]; out[di + 1] = cur[si + 1]; out[di + 2] = cur[si + 2];
      out[di + 3] = channels === 4 ? cur[si + 3] : 255;
    }
    prev = cur;
  }
  return { width, height, pixels: out };
}

function pngDimensions(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Deterministic PRNG (mulberry32) — texture detail from the asset seed. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural PBR texture set per Unit 04 invariants:
 *  - baseColor (sRGB): ice-blue/navy Blueback panels, luminance 30..243
 *  - normal (linear, OpenGL +Y): panel-groove perturbation
 *  - ORM packed (linear): R=AO, G=Roughness 0.08..0.92, B=Metallic binary
 *  - emissive (sRGB): sparse beacon strips
 * POT size (2048 hero / 1024 secondary). Seeded, deterministic.
 */
function generatePBRTextures(seed, size) {
  const rand = mulberry32(seed);
  // Panel layout from seed: vertical panel seams + horizontal bands
  const seams = Array.from({ length: 8 }, () => rand());
  const bands = Array.from({ length: 6 }, () => rand());
  const base = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4);
  const emissive = new Uint8Array(size * size * 4);
  const seamDist = (u, list) => Math.min(...list.map((s) => {
    const d = Math.abs(u - s); return Math.min(d, 1 - d);
  }));
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const dSeam = seamDist(u, seams);
      const dBand = seamDist(v, bands);
      const groove = Math.min(dSeam, dBand) < 0.004 ? 1 : 0;
      const panel = Math.floor(u * 8) + Math.floor(v * 6) * 8;
      const panelTone = 0.85 + ((panel * 2654435761) % 100) / 100 * 0.3;
      // BaseColor: deep navy -> ice blue gradient, darker in grooves
      const grad = 0.35 + v * 0.65;
      let r = Math.round((24 + 90 * grad) * panelTone);
      let g = Math.round((42 + 130 * grad) * panelTone);
      let b = Math.round((78 + 160 * grad) * panelTone);
      if (groove) { r = Math.round(r * 0.45); g = Math.round(g * 0.45); b = Math.round(b * 0.5); }
      // Albedo luminance cap 30..243 (Rec.601), clamp by construction
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 243) { const k = 243 / lum; r *= k; g *= k; b *= k; }
      if (lum < 30) { const k = 30 / Math.max(lum, 1); r *= k; g *= k; b *= k; }
      base[i] = Math.min(255, r); base[i + 1] = Math.min(255, g);
      base[i + 2] = Math.min(255, b); base[i + 3] = 255;
      // Normal: flat + groove slope (OpenGL +Y: green up)
      const slope = groove ? 0.55 : 0;
      const nx = dSeam < dBand ? slope : 0;
      const ny = dBand <= dSeam ? slope : 0;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      normal[i] = Math.round((nx * 0.5 + 0.5) * 255);
      normal[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normal[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normal[i + 3] = 255;
      // ORM: R=AO (grooves occluded), G=Roughness 0.08..0.92, B=Metallic binary
      orm[i] = groove ? 140 : 235;
      const rough = groove ? 0.62 : 0.22 + 0.25 * ((panel * 40503) % 100) / 100;
      orm[i + 1] = Math.round(Math.min(0.92, Math.max(0.08, rough)) * 255);
      orm[i + 2] = groove ? 0 : 255; // binary metallic panels
      orm[i + 3] = 255;
      // Emissive: thin beacon strip near v=0.92
      const strip = Math.abs(v - 0.92) < 0.006 && !groove;
      emissive[i] = strip ? 56 : 0;
      emissive[i + 1] = strip ? 189 : 0;
      emissive[i + 2] = strip ? 248 : 0;
      emissive[i + 3] = 255;
    }
  }
  return {
    size,
    baseColor: encodePNG(size, size, base),
    normal: encodePNG(size, size, normal),
    orm: encodePNG(size, size, orm),
    emissive: encodePNG(size, size, emissive),
  };
}

module.exports = { encodePNG, decodePNG, pngDimensions, mulberry32, generatePBRTextures };

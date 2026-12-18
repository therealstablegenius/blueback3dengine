'use strict';
/**
 * Build the Unit 04 test asset end-to-end: orbital-relay-pod
 * (1.2 x 2.4 x 1.2 m, seed 42089 from Howard's sample manifest)
 * through generate -> retopology -> UV/bake -> LOD -> package ->
 * validate -> seal, then emit:
 *   src/engine/asset-pipeline/assets/orbital-relay-pod.glb
 *   src/engine/asset-pipeline/assets/orbital-relay-pod.manifest.json
 *   src/engine/asset-pipeline/assets/orbital-relay-pod.receipts.json
 *   src/engine/asset-pipeline/demo-orbital-relay-pod.html (single file:
 *     GLB + manifest embedded, AxiomRenderEngine inlined from source,
 *     Three.js pinned via importmap CDN)
 * Deterministic: re-running produces byte-identical outputs.
 */
const fs = require('node:fs');
const path = require('node:path');
const { runPipeline } = require('../src/engine/asset-pipeline/pipeline');
const { createRecipeProvider } = require('../src/engine/asset-pipeline/provider');
const { orbitalRelayPod } = require('../src/engine/asset-pipeline/mesh');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'src/engine/asset-pipeline/assets');

function demoHTML(glb, manifest) {
  const engineSource = fs.readFileSync(
    path.join(ROOT, 'src/engine/AxiomRenderEngine.js'), 'utf8');
  // Inline the engine: drop its import lines (importmap provides three,
  // addons are imported by name below) and its export keyword.
  const engineBody = engineSource
    .replace(/^import[\s\S]*?;\n/gm, '')
    .replace('export class AxiomRenderEngine', 'class AxiomRenderEngine');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blueback 3D Engine — orbital-relay-pod (Unit 04)</title>
<style>html,body{margin:0;height:100%;background:#090b10;color:#dbeafe;
font-family:system-ui,sans-serif}#app{position:fixed;inset:0}
#hud{position:fixed;left:12px;top:12px;background:rgba(10,16,29,.82);
border:1px solid #1e3a5f;border-radius:12px;padding:12px 14px;max-width:340px}
#hud h1{font-size:15px;margin:0 0 6px}#hud p{font-size:12px;margin:4px 0;color:#93c5fd}
#qa{font-size:11px;white-space:pre-wrap;color:#a7f3d0}</style>
<script type="importmap">{"imports":{
"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
"three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
</head><body>
<div id="app"></div>
<div id="hud"><h1>orbital-relay-pod — Unit 04 test asset</h1>
<p>Blueback 3D Engine · AxiomRenderEngine · LOD0/1/2 switch by distance.
Drag to orbit. Play credits only — this is a render demo, not a game.</p>
<p id="qa">loading…</p></div>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
${engineBody}
const manifest = ${JSON.stringify(manifest)};
const glbBase64 = "${glb.toString('base64')}";
const bytes = Uint8Array.from(atob(glbBase64), (c) => c.charCodeAt(0));
const url = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
const engine = new AxiomRenderEngine(document.getElementById('app'));
engine.start();
const { qaReport } = await engine.loadManifestAsset(url, manifest);
document.getElementById('qa').textContent =
  'QA ' + JSON.stringify(qaReport, null, 1);
</script></body></html>
`;
}

async function main() {
  const result = await runPipeline({
    slug: 'orbital-relay-pod',
    seed: 42089,
    dimensions: { x: 1.2, y: 2.4, z: 1.2 },
    provider: createRecipeProvider(orbitalRelayPod, 'procedural-recipe:orbital-relay-pod'),
    textureSize: 1024,
  });
  fs.mkdirSync(ASSETS, { recursive: true });
  fs.writeFileSync(path.join(ASSETS, 'orbital-relay-pod.glb'), result.glb);
  fs.writeFileSync(path.join(ASSETS, 'orbital-relay-pod.manifest.json'),
    JSON.stringify(result.manifest, null, 2) + '\n');
  fs.writeFileSync(path.join(ASSETS, 'orbital-relay-pod.receipts.json'),
    JSON.stringify({
      slug: result.manifest.slug, seed: result.manifest.seed,
      chainValid: result.chain.verify(), receipts: result.receipts,
      validation: {
        ok: result.validation.ok,
        checks: result.validation.checks,
        cannotVerify: result.validation.cannotVerify,
      },
    }, null, 2) + '\n');
  fs.writeFileSync(
    path.join(ROOT, 'src/engine/asset-pipeline/demo-orbital-relay-pod.html'),
    demoHTML(result.glb, result.manifest));
  console.log('orbital-relay-pod sealed');
  console.log('  glb bytes:', result.glb.length,
    '(' + (result.glb.length / 1048576).toFixed(3) + ' MB)');
  console.log('  sha256:', result.manifest.sha256);
  console.log('  lods:', result.manifest.lods
    .map((l) => l.name + '=' + l.triangles).join(' '));
  console.log('  validation:', result.validation.checks.filter((c) => c.ok).length
    + '/' + result.validation.checks.length, 'checks pass');
  console.log('  receipt chain valid:', result.chain.verify());
}

if (require.main === module) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
module.exports = { main, demoHTML };

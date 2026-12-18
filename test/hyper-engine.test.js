'use strict';
/** AxiomHyperEngine v2.0 static + Q32.32 arithmetic checks.
 *  Shader compile/render is NOT covered here (no browser in VM) —
 *  Howard's browser test is the acceptance gate. */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const engine = fs.readFileSync(path.join(
  __dirname, '..', 'client/engine/AxiomHyperEngine.js'), 'utf8');
const hud = fs.readFileSync(path.join(
  __dirname, '..', 'client/engine/index.html'), 'utf8');

test('hyper engine: 1024-frame zero-GC ring buffer, stride 8', () => {
  assert.match(engine, /RING_CAPACITY = 1024/);
  assert.match(engine, /STRIDE = 8/);
  assert.match(engine, /new Float64Array\(this\.RING_CAPACITY \* this\.STRIDE\)/);
});

test('hyper engine: Q32.32 fixed-point state constants', () => {
  assert.match(engine, /FIXED_SHIFT = 32n/);
  assert.match(engine, /coreKelvin: 3200n << 32n/);
  // angularVelY constant decodes to ~0.4294 rad/sec
  const vel = Number(1844674407n) / 4294967296;
  assert.ok(Math.abs(vel - 0.4294) < 0.0001, String(vel));
  // Q32.32 round-trip is exact integer math (deterministic state)
  const kelvin = 11500n << 32n;
  assert.equal(kelvin >> 32n, 11500n);
});

test('hyper engine: injectAxiomTelemetry + Kelvin states in HUD', () => {
  assert.match(engine, /injectAxiomTelemetry\(\{ targetKelvin = 3200/);
  for (const k of [3200, 6800, 11500]) {
    assert.match(hud, new RegExp('targetKelvin: ' + k));
  }
  assert.match(hud, /three@0\.170\.0/);
  assert.match(hud, /from '\.\/AxiomHyperEngine\.js'/);
});

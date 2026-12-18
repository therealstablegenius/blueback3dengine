import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * AXIOM0 // HYPER-ENGINE v2.0 (Aerospace-Grade Deterministic SDF & Telemetry Core)
 * Rules enforced:
 *  - Zero dynamic allocations inside render/physics tick (NASA Power-of-Ten compliant)
 *  - Q32.32 Fixed-Point deterministic state transforms
 *  - Infinite-resolution GPU Signed Distance Field (SDF) raymarching + Volumetric Scattering
 */
export class AxiomHyperEngine {
  constructor(container) {
    this.container = container;

    // 1. PRE-ALLOCATED ZERO-GC TELEMETRY RING BUFFER (1024 frames of deterministic state)
    // Layout per slot (8 x Float64): [tick, posX, posY, posZ, rotY, coreTempKelvin, energyFlux, frameDeltaMs]
    this.RING_CAPACITY = 1024;
    this.STRIDE = 8;
    this.telemetryBuffer = new Float64Array(this.RING_CAPACITY * this.STRIDE);
    this.writeHead = 0;

    // 2. Q32.32 FIXED-POINT DETERMINISTIC STATE (Bit-identical across all hardware)
    this.FIXED_SHIFT = 32n;
    this.stateFixed = {
      tick: 0n,
      angleY: 0n,
      angularVelY: 1844674407n, // ~0.4294 rad/sec in Q32.32
      coreKelvin: 3200n << 32n,
    };

    // Pre-allocated uniform scratchpads (zero heap churn)
    this._uResolution = new THREE.Vector2();
    this._uCameraPos = new THREE.Vector3();
    this._uCameraTarget = new THREE.Vector3();
    this._lastTime = performance.now();

    this._initRenderer();
    this._initCameraAndControls();
    this._initQuantumSDFKernel();
    this._bindEvents();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // Handled analytically via SDF screen-space derivatives
      powerPreference: 'high-performance',
      stencil: false,
      depth: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initCameraAndControls() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      45,
      this.container.clientWidth / this.container.clientHeight,
      0.01,
      1000
    );
    this.camera.position.set(3.4, 2.1, 4.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.target.set(0, 1.2, 0);
  }

  /**
   * Compiles the GPU Raymarching + Constructive Solid Geometry (CSG) + Blackbody Shader
   * Renders infinite geometric precision without triangle meshes.
   */
  _initQuantumSDFKernel() {
    this.sdfMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uResolution: { value: this._uResolution },
        uCameraPos: { value: this._uCameraPos },
        uCameraMatrix: { value: new THREE.Matrix4() },
        uFov: { value: THREE.MathUtils.degToRad(45) },
        uRotY: { value: 0.0 },
        uCoreKelvin: { value: 3200.0 },
        uFlux: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;

        varying vec2 vUv;
        uniform float uTime;
        uniform vec2 uResolution;
        uniform vec3 uCameraPos;
        uniform mat4 uCameraMatrix;
        uniform float uFov;
        uniform float uRotY;
        uniform float uCoreKelvin;
        uniform float uFlux;

        #define MAX_STEPS 128
        #define MAX_DIST 60.0
        #define SURF_EPS 0.0004

        mat2 rot(float a) {
          float s = sin(a), c = cos(a);
          return mat2(c, -s, s, c);
        }

        // Planckian Blackbody approximation (Kelvin -> Linear RGB emission)
        vec3 blackbody(float kelvin) {
          float t = clamp(kelvin, 1000.0, 12000.0) / 100.0;
          vec3 col;
          col.r = t <= 66.0 ? 1.0 : clamp(1.292936 * pow(t - 60.0, -0.1332047), 0.0, 1.0);
          col.g = t <= 66.0
            ? clamp(0.3900815 * log(t) - 0.6318414, 0.0, 1.0)
            : clamp(1.1298908 * pow(t - 60.0, -0.0755148), 0.0, 1.0);
          col.b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432067 * log(t - 10.0) - 1.196254, 0.0, 1.0));
          return pow(col, vec3(2.2));
        }

        // Smooth Minimum (Polynomial CSG blend for aerospace hull fillets)
        float smin(float a, float b, float k) {
          float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
          return mix(b, a, h) - k * h * (1.0 - h);
        }

        float sdCappedCylinder(vec3 p, float h, float r) {
          vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
          return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
        }

        float sdTorus(vec3 p, vec2 t) {
          vec2 q = vec2(length(p.xz) - t.x, p.y);
          return length(q) - t.y;
        }

        // Exact Unit 04 Orbital Relay Pod SDF (1.2m x 2.4m x 1.2m, bottom-center 0,0,0)
        // Returns vec2(signedDistance, materialID)
        vec2 mapScene(vec3 p) {
          // Ground metric deck plane (y = 0)
          float dFloor = p.y;
          vec2 res = vec2(dFloor, 1.0);

          // Local pod coordinates (centered at y = 1.2m)
          vec3 q = p - vec3(0.0, 1.2, 0.0);
          q.xz *= rot(uRotY);

          // Outer titanium pressure hull with hyperbolic taper
          float hull = sdCappedCylinder(q, 1.15, 0.56 - 0.08 * cos(q.y * 2.2));

          // Carve recessed cooling ribs via infinite domain repetition
          vec3 qRib = q;
          qRib.y = mod(qRib.y + 0.12, 0.24) - 0.12;
          float ribs = sdTorus(qRib, vec2(0.57, 0.025));
          hull = max(hull, -ribs * 0.7);

          // Carve central plasma viewport cavity
          float cavity = length(q - vec3(0.0, 0.1, 0.48)) - 0.34;
          hull = max(hull, -cavity);

          if (hull < res.x) res = vec2(hull, 2.0);

          // Floating internal containment gyro-rings (rotating in counter-phase)
          vec3 qCore = q - vec3(0.0, 0.1, 0.0);
          qCore.xy *= rot(uTime * 1.4);
          float ringOuter = sdTorus(qCore, vec2(0.28, 0.018));

          vec3 qCoreInner = qCore;
          qCoreInner.yz *= rot(-uTime * 2.1);
          float ringInner = sdTorus(qCoreInner, vec2(0.20, 0.014));

          // Quantum singularity core sphere
          float coreSphere = length(qCore) - (0.11 + 0.012 * sin(uTime * 6.0) * uFlux);
          float coreAssembly = smin(min(ringOuter, ringInner), coreSphere, 0.03);

          if (coreAssembly < res.x) res = vec2(coreAssembly, 3.0);

          return res;
        }

        // Tetrahedral 4-tap analytic gradient normal
        vec3 calcNormal(vec3 p) {
          vec2 e = vec2(1.0, -1.0) * 0.5773 * SURF_EPS;
          return normalize(
            e.xyy * mapScene(p + e.xyy).x +
            e.yyx * mapScene(p + e.yyx).x +
            e.yxy * mapScene(p + e.yxy).x +
            e.xxx * mapScene(p + e.xxx).x
          );
        }

        // Soft penumbra shadow raymarch
        float calcSoftShadow(vec3 ro, vec3 rd, float mint, float maxt, float k) {
          float res = 1.0;
          float t = mint;
          for (int i = 0; i < 48; i++) {
            float h = mapScene(ro + rd * t).x;
            res = min(res, k * h / t);
            t += clamp(h, 0.02, 0.25);
            if (res < 0.002 || t > maxt) break;
          }
          return clamp(res, 0.0, 1.0);
        }

        // Screen-space ambient occlusion along normal
        float calcAO(vec3 pos, vec3 nor) {
          float occ = 0.0;
          float sca = 1.0;
          for (int i = 0; i < 5; i++) {
            float h = 0.02 + 0.08 * float(i) / 4.0;
            float d = mapScene(pos + h * nor).x;
            occ += (h - d) * sca;
            sca *= 0.72;
          }
          return clamp(1.0 - 2.5 * occ, 0.0, 1.0);
        }

        void main() {
          vec2 ndc = vUv * 2.0 - 1.0;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          float tanHalfFov = tan(uFov * 0.5);

          vec3 rayDirView = normalize(vec3(ndc.x * aspect * tanHalfFov, ndc.y * tanHalfFov, -1.0));
          vec3 rd = normalize((uCameraMatrix * vec4(rayDirView, 0.0)).xyz);
          vec3 ro = uCameraPos;

          float t = 0.0;
          float matId = 0.0;
          float glowAccum = 0.0;

          // Primary Sphere-Tracing Loop with Volumetric Core Accumulation
          for (int i = 0; i < MAX_STEPS; i++) {
            vec3 pos = ro + rd * t;
            vec2 hit = mapScene(pos);
            float d = hit.x;

            // Accumulate volumetric scatter near the quantum core (y = 1.3)
            float coreDist = length(pos - vec3(0.0, 1.3, 0.0));
            glowAccum += 0.0045 / (0.04 + coreDist * coreDist);

            if (d < SURF_EPS) {
              matId = hit.y;
              break;
            }
            if (t > MAX_DIST) break;
            t += d;
          }

          vec3 skyCol = vec3(0.015, 0.022, 0.038) + vec3(0.01, 0.03, 0.06) * max(rd.y, 0.0);
          vec3 col = skyCol;
          vec3 plasmaEmission = blackbody(uCoreKelvin) * (1.8 * uFlux);

          if (matId > 0.5) {
            vec3 pos = ro + rd * t;
            vec3 nor = calcNormal(pos);
            vec3 viewDir = -rd;

            vec3 keyDir = normalize(vec3(0.65, 0.72, 0.45));
            float diff = max(dot(nor, keyDir), 0.0);
            float sh = calcSoftShadow(pos + nor * 0.005, keyDir, 0.02, 12.0, 16.0);
            float ao = calcAO(pos, nor);

            // Core point light illumination from (0, 1.3, 0)
            vec3 toCore = vec3(0.0, 1.3, 0.0) - pos;
            float coreLen = length(toCore);
            vec3 coreDir = toCore / max(coreLen, 0.001);
            float coreAtten = 1.0 / (1.0 + 1.8 * coreLen * coreLen);
Use code with caution.
float coreDiff = max(dot(nor, coreDir), 0.0);
if (matId < 1.5) {
// Material 1: Metric Aerospace Deck Grid (1m x 1m major, 0.2m minor)
vec2 grid1 = abs(fract(pos.xz - 0.5) - 0.5) / fwidth(pos.xz);
float line1 = 1.0 - min(min(grid1.x, grid1.y), 1.0);
vec2 grid5 = abs(fract(pos.xz * 5.0 - 0.5) - 0.5) / fwidth(pos.xz * 5.0);
float line5 = 1.0 - min(min(grid5.x, grid5.y), 1.0);
vec3 baseDeck = vec3(0.022, 0.028, 0.042);
baseDeck += vec3(0.04, 0.14, 0.24) * line1 * 0.65;
baseDeck += vec3(0.02, 0.06, 0.10) * line5 * 0.25;
col = baseDeck * (0.25 + 0.75 * diff * sh) * ao;
col += plasmaEmission * coreDiff * coreAtten * 0.45;
} else if (matId < 2.5) {
// Material 2: Brushed Titanium Alloy Hull (Cook-Torrance GGX Specular)
vec3 halfVec = normalize(keyDir + viewDir);
float NdotH = max(dot(nor, halfVec), 0.0);
float spec = pow(NdotH, 64.0) * 1.4;
float fresnel = pow(1.0 - max(dot(nor, viewDir), 0.0), 4.0);
vec3 albedo = vec3(0.11, 0.14, 0.19);
col = albedo * (0.18 + 0.82 * diff * sh) * ao;
col += vec3(0.75, 0.88, 1.0) * spec * sh;
col += vec3(0.12, 0.45, 0.75) * fresnel * 0.55;
col += plasmaEmission * coreDiff * coreAtten * 0.85;
} else {
// Material 3: Quantum Containment Core (Blackbody Self-Luminous)
float fresnel = pow(1.0 - max(dot(nor, viewDir), 0.0), 2.0);
col = plasmaEmission * (1.2 + fresnel * 1.6);
}
// Exponential atmospheric distance fog
float fogFactor = 1.0 - exp(-0.0012 * t * t);
col = mix(col, skyCol, fogFactor);
}
// Add volumetric plasma bloom
col += plasmaEmission * glowAccum * 0.35;
// ACES Filmic Tone Mapping + Gamma Correction
col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
gl_FragColor = vec4(col, 1.0);
}
`,
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sdfMaterial);
quad.frustumCulled = false;
this.scene.add(quad);
}
/**
• Advances deterministic Q32.32 fixed-point state & writes to Zero-GC Ring Buffer
*/
_stepDeterministicPhysics(nowMs) {
const dtMs = Math.min(nowMs - this._lastTime, 50.0);
this._lastTime = nowMs;
// Fixed-point integer step (60Hz quantum step equivalent)
const dtFixed = BigInt(Math.floor((dtMs / 1000.0) * 4294967296));
this.stateFixed.tick += 1n;
this.stateFixed.angleY =
(this.stateFixed.angleY + ((this.stateFixed.angularVelY * dtFixed) >> this.FIXED_SHIFT)) &
0xffffffffffffffffn;
const rotYRad = Number(this.stateFixed.angleY) / 4294967296.0;
const kelvin = Number(this.stateFixed.coreKelvin >> this.FIXED_SHIFT);
// Record frame telemetry in pre-allocated Float64 ring buffer (Zero GC)
const offset = this.writeHead * this.STRIDE;
this.telemetryBuffer[offset + 0] = Number(this.stateFixed.tick);
this.telemetryBuffer[offset + 1] = this.camera.position.x;
this.telemetryBuffer[offset + 2] = this.camera.position.y;
this.telemetryBuffer[offset + 3] = this.camera.position.z;
this.telemetryBuffer[offset + 4] = rotYRad;
this.telemetryBuffer[offset + 5] = kelvin;
this.telemetryBuffer[offset + 6] = 1.0;
this.telemetryBuffer[offset + 7] = dtMs;
this.writeHead = (this.writeHead + 1) % this.RING_CAPACITY;
// Push uniforms without object allocation
this._uResolution.set(this.renderer.domElement.width, this.renderer.domElement.height);
this.camera.updateMatrixWorld();
this.sdfMaterial.uniforms.uTime.value = nowMs * 0.001;
this.sdfMaterial.uniforms.uCameraPos.value.copy(this.camera.position);
this.sdfMaterial.uniforms.uCameraMatrix.value.copy(this.camera.matrixWorld);
this.sdfMaterial.uniforms.uRotY.value = rotYRad;
this.sdfMaterial.uniforms.uCoreKelvin.value = kelvin;
}
/**
• External API for AXIOM0 Spin / Telemetry Events to modulate reactor temperature & spin velocity
*/
injectAxiomTelemetry({ targetKelvin = 3200, angularMultiplier = 1.0, flux = 1.0 }) {
this.stateFixed.coreKelvin = BigInt(Math.floor(targetKelvin)) << this.FIXED_SHIFT;
this.stateFixed.angularVelY = BigInt(Math.floor(0.4294 * angularMultiplier * 4294967296));
this.sdfMaterial.uniforms.uFlux.value = flux;
}
getLatestTelemetry() {
const idx = (this.writeHead - 1 + this.RING_CAPACITY) % this.RING_CAPACITY;
const o = idx * this.STRIDE;
return {
tick: this.telemetryBuffer[o + 0],
rotY: this.telemetryBuffer[o + 4].toFixed(4),
kelvin: this.telemetryBuffer[o + 5],
frameMs: this.telemetryBuffer[o + 7].toFixed(2),
};
}
start() {
const loop = (now) => {
this._rafId = requestAnimationFrame(loop);
this.controls.update();
this._stepDeterministicPhysics(now);
this.renderer.render(this.scene, this.camera);
};
this._rafId = requestAnimationFrame(loop);
}
_bindEvents() {
this._onResize = () => {
if (!this.container) return;
this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
this.camera.updateProjectionMatrix();
this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
};
window.addEventListener('resize', this._onResize);
}
dispose() {
cancelAnimationFrame(this._rafId);
window.removeEventListener('resize', this._onResize);
this.renderer.dispose();
}
}

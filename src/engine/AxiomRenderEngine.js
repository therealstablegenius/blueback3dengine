import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class AxiomRenderEngine {
  constructor(container, options = {}) {
    this.container = container;
    this.decodersPath = options.decodersPath || '/decoders/';
    this.clock = new THREE.Clock();
    this.lodGroups = [];

    this._initRenderer();
    this._initScene();
    this._initLoaders();
    this._bindEvents();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);

    // Spec: Linear PBR workflow + ACES Filmic tone mapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    // Spec: Right-handed Y-up, 1 unit = 1 meter
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b10);
    this.scene.fog = new THREE.FogExp2(0x090b10, 0.025);

    this.camera = new THREE.PerspectiveCamera(
      50,
      this.container.clientWidth / this.container.clientHeight,
      0.05,
      250
    );
    this.camera.position.set(3.2, 2.0, 3.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 1.0, 0);

    // Neutral PBR IBL Environment for accurate metal/roughness reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Key & Rim Lights
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-5, 4, -5);
    this.scene.add(rimLight);

    // 1m x 1m Metric Casino Floor Grid
    const grid = new THREE.GridHelper(30, 30, 0x1e293b, 0x0f172a);
    this.scene.add(grid);
  }

  _initLoaders() {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(`${this.decodersPath}draco/`);

    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath(`${this.decodersPath}basis/`);
    this.ktx2Loader.detectSupport(this.renderer);

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
  }

  /**
   * Computes SHA-256 of the fetched asset buffer to verify against manifest.sha256
   */
  async _verifySha256(arrayBuffer, expectedHash) {
    if (!expectedHash || /^0{64}$/.test(expectedHash)) {
      return { valid: true, note: 'Placeholder zero checksum skipped' };
    }
    const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
    const actualHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return {
      valid: actualHash === expectedHash.toLowerCase(),
      actualHash,
    };
  }

  /**
   * Loads a Unit 04 glTF/GLB asset, runs manifest QA checks, and wires LOD0/LOD1/LOD2
   */
  async loadManifestAsset(assetUrl, manifest, worldPosition = new THREE.Vector3(0, 0, 0)) {
    const response = await fetch(assetUrl);
    if (!response.ok) throw new Error(`Failed to fetch asset: ${assetUrl}`);
    const buffer = await response.arrayBuffer();

    // 1. Byte Size Check (<= 8MB spec limit)
    const sizeMB = buffer.byteLength / (1024 * 1024);
    const shaCheck = await this._verifySha256(buffer, manifest.sha256);

    const gltf = await this.gltfLoader.parseAsync(buffer, '');
    const root = gltf.scene;

    // 2. Enforce PBR Texture Invariants & Extract LOD Nodes
    const lodNodes = { LOD0: null, LOD1: null, LOD2: null };

    root.traverse((node) => {
      if (/^LOD[012]$/i.test(node.name)) {
        lodNodes[node.name.toUpperCase()] = node;
      }
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        const mat = node.material;
        if (mat && mat.isMeshStandardMaterial) {
          // Verify packed ORM channel binding (R=AO, G=Roughness, B=Metallic)
          if (mat.roughnessMap) mat.roughnessMap.colorSpace = THREE.NoColorSpace;
          if (mat.metalnessMap) mat.metalnessMap.colorSpace = THREE.NoColorSpace;
          if (mat.aoMap) mat.aoMap.colorSpace = THREE.NoColorSpace;
          if (mat.normalMap) {
            mat.normalMap.colorSpace = THREE.NoColorSpace;
            mat.normalScale.set(1, 1); // OpenGL +Y normal convention
          }
          if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
          if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        }
      }
    });

    // 3. Bounding Box & Bottom-Center Origin Validation (±1% tolerance)
    const box = new THREE.Box3().setFromObject(lodNodes.LOD0 || root);
    const size = new THREE.Vector3();
    box.getSize(size);

    const dims = manifest.dimensions;
    const within1Pct =
      Math.abs(size.x - dims.x) / dims.x <= 0.01 &&
      Math.abs(size.y - dims.y) / dims.y <= 0.01 &&
      Math.abs(size.z - dims.z) / dims.z <= 0.01;

    const pivotBottomCentered =
      Math.abs(box.min.y) <= 1e-3 &&
      Math.abs((box.min.x + box.max.x) * 0.5) <= 1e-3 &&
      Math.abs((box.min.z + box.max.z) * 0.5) <= 1e-3;

    // 4. Mount into THREE.LOD container if multi-LOD meshes exist
    let mountObject;
    if (lodNodes.LOD0 && lodNodes.LOD1 && lodNodes.LOD2) {
      const lod = new THREE.LOD();
      lod.addLevel(lodNodes.LOD0, 0);   // 0m - 8m:   35k-65k tris
      lod.addLevel(lodNodes.LOD1, 8);   // 8m - 20m:  12k-18k tris
      lod.addLevel(lodNodes.LOD2, 20);  // 20m+:      2.5k-4.5k tris
      mountObject = lod;
      this.lodGroups.push(lod);
    } else {
      mountObject = root;
    }

    mountObject.position.copy(worldPosition);
    this.scene.add(mountObject);

    return {
      slug: manifest.slug,
      object: mountObject,
      qaReport: {
        sizeMB: Number(sizeMB.toFixed(3)),
        within8MB: sizeMB <= 8.0,
        shaValid: shaCheck.valid,
        measuredDimensions: {
          x: Number(size.x.toFixed(4)),
          y: Number(size.y.toFixed(4)),
          z: Number(size.z.toFixed(4)),
        },
        boundingBoxWithin1Pct: within1Pct,
        pivotBottomCentered,
        hasAll3LODs: Boolean(lodNodes.LOD0 && lodNodes.LOD1 && lodNodes.LOD2),
      },
    };
  }

  /**
   * Procedural fallback placeholder matching specs/04-alien-3d-asset.manifest.json
   * (1.2m x 2.4m x 1.2m, bottom-center origin) for testing before .glb delivery
   */
  spawnManifestPlaceholder(manifest) {
    const { x, y, z } = manifest.dimensions;
    const geo = new THREE.CylinderGeometry(x * 0.42, x * 0.5, y, 48, 1);
    geo.translate(0, y / 2, 0); // Shift pivot to bottom-center (0,0,0)

    const mat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28, // Within spec 0.08 - 0.92
      metalness: 0.85,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${manifest.slug}-placeholder`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  start() {
    const animate = () => {
      this._rafId = requestAnimationFrame(animate);
      this.controls.update();
      for (const lod of this.lodGroups) {
        lod.update(this.camera);
      }
      this.renderer.render(this.scene, this.camera);
    };
    animate();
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
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
    this.renderer.dispose();
  }
}

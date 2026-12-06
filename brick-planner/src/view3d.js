// 3D model view. Bricks are drawn with instanced meshes (bodies, studs,
// outlines), one draw call each, in glossy ABS-like plastic lit by a soft
// room environment. Transparent LEGO colours (windows, lamps, water) get their
// own see-through meshes. Rendering is on demand: nothing is drawn unless the
// camera or the model changes.
//
// World axes: grid x -> X, grid y -> Z, layer z -> Y (up). One stud = 1 unit.
// The front of a build is its y = 0 side, so the camera starts at -Z.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight,
  BoxGeometry, CylinderGeometry, PlaneGeometry, MeshStandardMaterial, ShadowMaterial,
  InstancedMesh, Mesh, Group, Matrix4, Quaternion, Vector3, BufferGeometry, Float32BufferAttribute,
  LineSegments, LineBasicMaterial, SRGBColorSpace, DynamicDrawUsage, PCFSoftShadowMap,
  ACESFilmicToneMapping, PMREMGenerator, RoomEnvironment, OrbitControls,
} from '../vendor/three.bundle.js';
import { SYSTEM } from './bricks.js';
import { colorFor, isTrans, BASEPLATE_COLOR, WHITE } from './colors.js';
import { WHEEL } from './svg.js';

const H = SYSTEM.brickHeight / SYSTEM.studPitch;          // 1.2
const GAP = (2 * SYSTEM.clearance) / SYSTEM.studPitch;     // 0.025
const STUD_R = SYSTEM.studDiameter / 2 / SYSTEM.studPitch; // 0.3
const STUD_H = SYSTEM.studHeight / SYSTEM.studPitch;       // 0.2125
const PLATE_H = SYSTEM.plateHeight / SYSTEM.studPitch;     // 0.4, a wheel-holder plate
// Drawn thickness of a baseplate. A display choice, not a measured value.
const PLATE_T = 0.2;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// ABS: smooth, slightly glossy, not metallic. Clear parts: polycarbonate-like.
const plastic = (color) => new MeshStandardMaterial({ color, roughness: 0.38, metalness: 0, envMapIntensity: 0.35 });
const clear = () => new MeshStandardMaterial({
  color: '#ffffff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1,
});

export class BrickView {
  constructor(container, { background = '#eef1f5' } = {}) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.className = 'view3d-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D model. Drag to orbit, pinch or scroll to zoom.');
    container.appendChild(this.renderer.domElement);

    this.scene = new Scene();
    this.background = new Color(background);
    this.scene.background = this.background;
    // Soft reflections from a neutral room, so studs and edges catch the light like real bricks.
    const pmrem = new PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envMap;
    this.scene.add(new HemisphereLight('#ffffff', '#8a8f99', 0.6));
    this.sun = new DirectionalLight('#fff4e0', 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);

    this.camera = new PerspectiveCamera(38, 1, 0.1, 2000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('change', () => this.render());

    this.ground = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.22 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.model = new Group();
    this.scene.add(this.model);
    this.bodyGeo = new BoxGeometry(1, 1, 1);
    this.studGeo = new CylinderGeometry(STUD_R, STUD_R, STUD_H, 24);
    this.wheelGeo = new CylinderGeometry(1, 1, 1, 32);
    this.bodyMat = plastic('#ffffff');
    this.studMat = plastic('#ffffff');
    this.glassMat = clear();
    this.glassStudMat = clear();
    this.lineMat = new LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2 });
    this.plateMat = plastic(BASEPLATE_COLOR);
    this.tyreMat = new MeshStandardMaterial({ color: '#1b1d21', roughness: 0.85, metalness: 0 });
    this.hubMat = new MeshStandardMaterial({ color: '#c8cdd3', roughness: 0.3, metalness: 0.3 });
    this.holderMat = plastic('#646464'); // Dark Stone Grey
    this.parts = [];
    this.plan = null; this.step = null; this.colorMode = 'role'; this.solid = WHITE;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  setBackground(hex) { this.background.set(hex); this.applyStep(); }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  disposeModel() {
    for (const m of this.parts) {
      this.model.remove(m);
      if (m.isInstancedMesh) m.dispose();
      if (m.isLineSegments || (m.isMesh && !m.isInstancedMesh)) m.geometry.dispose();
    }
    this.parts = [];
    this.meshes = this.lines = null;
  }

  add(...meshes) { for (const m of meshes) { this.model.add(m); this.parts.push(m); } }

  /** Show a plan. Bricks must be sorted by layer (the tiler emits them that way). */
  setPlan(plan, { colorMode = this.colorMode, solid = this.solid } = {}) {
    this.disposeModel();
    this.plan = plan;
    this.colorMode = colorMode;
    this.solid = solid;
    const bricks = plan.bricks;
    const studCount = bricks.reduce((n, b) => n + b.dx * b.dy, 0);
    const lift = plan.wheels ? WHEEL.lift : 0;

    // Opaque and clear meshes, each sized for every brick: which bricks go
    // where depends on the colour mode, so it is decided in applyStep.
    const mk = (geo, mat, n, cast) => {
      const m = new InstancedMesh(geo, mat, Math.max(1, n));
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.castShadow = cast; m.receiveShadow = !mat.transparent;
      m.count = 0;
      return m;
    };
    this.meshes = {
      body: mk(this.bodyGeo, this.bodyMat, bricks.length, true),
      stud: mk(this.studGeo, this.studMat, studCount, true),
      glass: mk(this.bodyGeo, this.glassMat, bricks.length, false),
      glassStud: mk(this.studGeo, this.glassStudMat, studCount, false),
    };
    this.meshes.glass.renderOrder = this.meshes.glassStud.renderOrder = 1;

    // Per-brick matrices, computed once.
    const m = new Matrix4();
    this.bodyMatrices = [];
    this.studMatrices = [];
    const linePos = new Float32Array(bricks.length * 24 * 3);
    this.layerBrickEnd = []; // layer -> count of bricks with z <= layer
    let lp = 0;
    bricks.forEach((b, i) => {
      const sx = b.dx - GAP, sz = b.dy - GAP;
      const cx = b.x + b.dx / 2, cz = b.y + b.dy / 2, y0 = b.z * H + lift;
      this.bodyMatrices.push(m.clone().makeScale(sx, H, sz).setPosition(cx, y0 + H / 2, cz));
      const studs = [];
      for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
        studs.push(new Matrix4().makeTranslation(b.x + k + 0.5, y0 + H + STUD_H / 2, b.y + j + 0.5));
      }
      this.studMatrices.push(studs);
      lp = pushBoxEdges(linePos, lp, cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + H, cz + sz / 2);
      this.layerBrickEnd[b.z] = i + 1;
    });
    // Fill gaps for layers with no bricks so lookups never return undefined.
    for (let z = 0, last = 0; z < this.layerBrickEnd.length; z++) {
      if (this.layerBrickEnd[z] === undefined) this.layerBrickEnd[z] = last;
      last = this.layerBrickEnd[z];
    }
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', new Float32BufferAttribute(linePos, 3));
    this.lines = new LineSegments(lineGeo, this.lineMat);
    const { body, stud, glass, glassStud } = this.meshes;
    this.add(body, stud, this.lines, glass, glassStud);
    if (plan.baseplate) this.addBaseplate(plan.baseplate.size);
    if (plan.wheels) this.addWheels(plan.wheels.axles, lift);

    const [w, d] = [plan.footprintStuds[0], plan.footprintStuds[1]];
    const tall = plan.layers * H + lift;
    const span = Math.max(w, d, tall);
    this.ground.scale.set(span * 4 + 20, span * 4 + 20, 1);
    this.ground.position.set(w / 2, -0.002, d / 2);
    // Sun from the front left, high; the shadow camera just covers the model.
    this.sun.position.set(w / 2 - span * 0.8, tall + span * 1.6, d / 2 - span * 1.1);
    this.sun.target.position.set(w / 2, 0, d / 2);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -span * 1.3; sc.right = sc.top = span * 1.3;
    sc.near = 0.5; sc.far = span * 6 + 50;
    sc.updateProjectionMatrix();

    this.controls.target.set(w / 2, tall / 3, d / 2);
    this.camera.position.set(w / 2 + span * 1.0, span * 0.85 + tall * 0.45, d / 2 - span * 1.45);
    this.camera.far = span * 20 + 100;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.step = null;
    this.applyStep();
  }

  /** A thin green plate with studs under the build; bricks stand on its top face (y = 0). */
  addBaseplate(n) {
    const plate = new Mesh(new BoxGeometry(n - GAP, PLATE_T, n - GAP), this.plateMat);
    plate.position.set(n / 2, -PLATE_T / 2, n / 2);
    plate.receiveShadow = true;
    const studs = new InstancedMesh(this.studGeo, this.plateMat, n * n);
    studs.receiveShadow = true;
    const m = new Matrix4();
    let i = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      m.makeTranslation(x + 0.5, STUD_H / 2 - 0.02, y + 0.5);
      studs.setMatrixAt(i++, m);
    }
    this.add(plate, studs);
  }

  /** A wheel-holder plate under the chassis at each axle, with a tyre and hub on each end. */
  addWheels(axles, lift) {
    const R = WHEEL.radius, Wd = WHEEL.width;
    const tyres = new InstancedMesh(this.wheelGeo, this.tyreMat, axles.length * 2);
    const hubs = new InstancedMesh(this.wheelGeo, this.hubMat, axles.length * 2);
    const holders = new InstancedMesh(this.bodyGeo, this.holderMat, axles.length);
    tyres.castShadow = hubs.castShadow = holders.castShadow = true;
    const m = new Matrix4(), q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    axles.forEach((a, i) => {
      const cx = a.x + 1;
      m.makeScale(2 - GAP, PLATE_H, a.w - GAP).setPosition(cx, lift - PLATE_H / 2, a.y + a.w / 2);
      holders.setMatrixAt(i, m);
      [a.y - 0.15 - Wd / 2, a.y + a.w + 0.15 + Wd / 2].forEach((zc, k) => {
        m.compose(new Vector3(cx, R, zc), q, new Vector3(R, Wd, R));
        tyres.setMatrixAt(i * 2 + k, m);
        const out = k === 0 ? -1 : 1;
        m.compose(new Vector3(cx, R, zc + out * 0.02), q, new Vector3(R * 0.5, Wd + 0.02, R * 0.5));
        hubs.setMatrixAt(i * 2 + k, m);
      });
    });
    this.add(holders, tyres, hubs);
  }

  setColorMode(mode, solid = this.solid) { this.colorMode = mode; this.solid = solid; this.applyStep(); }

  /** Show layers 0..step (null = whole model). The current layer is full colour; earlier ones fade back. */
  setStep(step) { this.step = step; this.applyStep(); }

  applyStep() {
    if (!this.plan || !this.meshes) return this.render();
    const bricks = this.plan.bricks;
    const last = this.step === null ? this.layerBrickEnd.length - 1 : Math.min(this.step, this.layerBrickEnd.length - 1);
    const shown = last >= 0 ? this.layerBrickEnd[last] : 0;
    const { body, stud, glass, glassStud } = this.meshes;
    const n = { body: 0, stud: 0, glass: 0, glassStud: 0 };
    const c = new Color();
    for (let i = 0; i < shown; i++) {
      const b = bricks[i];
      const hex = colorFor(b, this.colorMode, this.solid);
      const clearPart = isTrans(hex);
      c.set(hex);
      if (this.step !== null && b.z < this.step) c.lerp(this.background, 0.6);
      const [bm, sm] = clearPart ? [glass, glassStud] : [body, stud];
      const [bk, sk] = clearPart ? ['glass', 'glassStud'] : ['body', 'stud'];
      bm.setMatrixAt(n[bk], this.bodyMatrices[i]);
      bm.setColorAt(n[bk]++, c);
      for (const mx of this.studMatrices[i]) { sm.setMatrixAt(n[sk], mx); sm.setColorAt(n[sk]++, c); }
    }
    for (const [k, mesh] of Object.entries(this.meshes)) {
      mesh.count = n[k];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.lines.geometry.setDrawRange(0, shown * 24);
    this.render();
  }

  render() { this.renderer.render(this.scene, this.camera); }

  destroy() {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.disposeModel();
    this.envMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Append the 12 edges of an axis-aligned box as line-segment vertex pairs. */
function pushBoxEdges(arr, i, x0, y0, z0, x1, y1, z1) {
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [a, b] of edges) { arr.set(v[a], i); arr.set(v[b], i + 3); i += 6; }
  return i;
}

// 3D model view. Bricks are drawn with three instanced meshes (bodies, studs,
// outlines), so a model of a few thousand bricks is one draw call each.
// Rendering is on demand: nothing is drawn unless the camera or model changes.
//
// World axes: grid x -> X, grid y -> Z, layer z -> Y (up). One stud = 1 unit.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight,
  BoxGeometry, CylinderGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial,
  InstancedMesh, Mesh, Matrix4, BufferGeometry, Float32BufferAttribute,
  LineSegments, LineBasicMaterial, SRGBColorSpace, DynamicDrawUsage, OrbitControls,
} from '../vendor/three.bundle.js';
import { SYSTEM } from './bricks.js';
import { colorFor, BASEPLATE_COLOR, WHITE } from './colors.js';

const H = SYSTEM.brickHeight / SYSTEM.studPitch;          // 1.2
const GAP = (2 * SYSTEM.clearance) / SYSTEM.studPitch;     // 0.025
const STUD_R = SYSTEM.studDiameter / 2 / SYSTEM.studPitch; // 0.3
const STUD_H = SYSTEM.studHeight / SYSTEM.studPitch;       // 0.2125
const MUTED = new Color('#3a4048');
// Drawn thickness of a baseplate. A display choice, not a measured value.
const PLATE_T = 0.2;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export class BrickView {
  constructor(container) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.className = 'view3d-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D model. Drag to orbit, pinch or scroll to zoom.');
    container.appendChild(this.renderer.domElement);

    this.scene = new Scene();
    this.scene.background = new Color('#15181d');
    this.scene.add(new HemisphereLight('#ffffff', '#40464f', 1.6));
    const sun = new DirectionalLight('#ffffff', 1.8);
    sun.position.set(0.6, 1, 0.35);
    this.scene.add(sun);

    this.camera = new PerspectiveCamera(40, 1, 0.1, 2000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('change', () => this.render());

    this.ground = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#232830' }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.001;
    this.scene.add(this.ground);

    this.bodyGeo = new BoxGeometry(1, 1, 1);
    this.studGeo = new CylinderGeometry(STUD_R, STUD_R, STUD_H, 16);
    this.bodyMat = new MeshLambertMaterial({ color: '#ffffff' });
    this.studMat = new MeshLambertMaterial({ color: '#ffffff' });
    this.lineMat = new LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35 });
    this.plateMat = new MeshLambertMaterial({ color: BASEPLATE_COLOR });
    this.bodies = null; this.studs = null; this.lines = null; this.plate = null; this.plateStuds = null;
    this.plan = null; this.step = null; this.colorMode = 'white'; this.solid = WHITE;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  disposeModel() {
    for (const m of [this.bodies, this.studs, this.lines, this.plate, this.plateStuds]) {
      if (!m) continue;
      this.scene.remove(m);
      if (m.isLineSegments || m === this.plate) m.geometry.dispose();
      else if (m.dispose) m.dispose();
    }
    this.bodies = this.studs = this.lines = this.plate = this.plateStuds = null;
  }

  /** Show a plan. Bricks must be sorted by layer (the tiler emits them that way). */
  setPlan(plan, { colorMode = this.colorMode, solid = this.solid } = {}) {
    this.disposeModel();
    this.plan = plan;
    this.colorMode = colorMode;
    this.solid = solid;
    const bricks = plan.bricks;
    const studCount = bricks.reduce((n, b) => n + b.dx * b.dy, 0);

    this.bodies = new InstancedMesh(this.bodyGeo, this.bodyMat, Math.max(1, bricks.length));
    this.studs = new InstancedMesh(this.studGeo, this.studMat, Math.max(1, studCount));
    this.bodies.instanceMatrix.setUsage(DynamicDrawUsage);

    const m = new Matrix4();
    const linePos = new Float32Array(bricks.length * 24 * 3);
    this.layerBrickEnd = []; // layer -> count of bricks with z <= layer
    this.layerStudEnd = [];
    let s = 0, lp = 0;
    bricks.forEach((b, i) => {
      const sx = b.dx - GAP, sz = b.dy - GAP;
      const cx = b.x + b.dx / 2, cz = b.y + b.dy / 2, y0 = b.z * H;
      m.makeScale(sx, H, sz).setPosition(cx, y0 + H / 2, cz);
      this.bodies.setMatrixAt(i, m);
      for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
        m.makeTranslation(b.x + k + 0.5, y0 + H + STUD_H / 2, b.y + j + 0.5);
        this.studs.setMatrixAt(s++, m);
      }
      lp = pushBoxEdges(linePos, lp, cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + H, cz + sz / 2);
      this.layerBrickEnd[b.z] = i + 1;
      this.layerStudEnd[b.z] = s;
    });
    // Fill gaps for layers with no bricks so lookups never return undefined.
    for (let z = 0, lastB = 0, lastS = 0; z < this.layerBrickEnd.length; z++) {
      if (this.layerBrickEnd[z] === undefined) { this.layerBrickEnd[z] = lastB; this.layerStudEnd[z] = lastS; }
      lastB = this.layerBrickEnd[z]; lastS = this.layerStudEnd[z];
    }
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', new Float32BufferAttribute(linePos, 3));
    this.lines = new LineSegments(lineGeo, this.lineMat);
    this.scene.add(this.bodies, this.studs, this.lines);
    if (plan.baseplate) this.addBaseplate(plan.baseplate.size);

    const [w, d] = [plan.footprintStuds[0], plan.footprintStuds[1]];
    const span = Math.max(w, d, plan.layers * H);
    this.ground.scale.set(w + 8, d + 8, 1);
    this.ground.position.set(w / 2, -0.001, d / 2);
    this.controls.target.set(w / 2, (plan.layers * H) / 3, d / 2);
    this.camera.position.set(w / 2 + span * 1.1, span * 0.95 + plan.layers * H * 0.4, d / 2 + span * 1.35);
    this.camera.far = span * 20 + 100;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.step = null;
    this.applyStep();
  }

  /** A thin green plate with studs under the build; bricks stand on its top face (y = 0). */
  addBaseplate(n) {
    const thick = PLATE_T;
    this.plate = new Mesh(new BoxGeometry(n - GAP, thick, n - GAP), this.plateMat);
    this.plate.position.set(n / 2, -thick / 2, n / 2);
    this.plateStuds = new InstancedMesh(this.studGeo, this.plateMat, n * n);
    const m = new Matrix4();
    let i = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      m.makeTranslation(x + 0.5, STUD_H / 2 - 0.02, y + 0.5);
      this.plateStuds.setMatrixAt(i++, m);
    }
    this.scene.add(this.plate, this.plateStuds);
  }

  setColorMode(mode, solid = this.solid) { this.colorMode = mode; this.solid = solid; this.applyStep(); }

  /** Show layers 0..step (null = whole model). The current layer is full colour; earlier ones are dimmed. */
  setStep(step) { this.step = step; this.applyStep(); }

  applyStep() {
    if (!this.plan) return this.render();
    const bricks = this.plan.bricks;
    const last = this.step === null ? this.layerBrickEnd.length - 1 : Math.min(this.step, this.layerBrickEnd.length - 1);
    const nBricks = last >= 0 ? this.layerBrickEnd[last] : 0;
    const nStuds = last >= 0 ? this.layerStudEnd[last] : 0;
    const c = new Color();
    let s = 0;
    for (let i = 0; i < nBricks; i++) {
      const b = bricks[i];
      c.set(colorFor(b, this.colorMode, this.solid));
      if (this.step !== null && b.z < this.step) c.lerp(MUTED, 0.55);
      this.bodies.setColorAt(i, c);
      for (let k = 0; k < b.dx * b.dy; k++) this.studs.setColorAt(s++, c);
    }
    this.bodies.count = nBricks;
    this.studs.count = nStuds;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    if (this.studs.instanceColor) this.studs.instanceColor.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, nBricks * 24);
    this.render();
  }

  render() { this.renderer.render(this.scene, this.camera); }

  destroy() {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.disposeModel();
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


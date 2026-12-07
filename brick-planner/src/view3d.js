// 3D model view. Bricks are drawn with instanced meshes (bodies, studs,
// outlines), one draw call each, in glossy ABS-like plastic lit by a soft
// room environment. Transparent LEGO colours (windows, lamps, water) get their
// own see-through meshes. Rendering is on demand: nothing is drawn unless the
// camera or the model changes.
//
// Debug support (used by src/debug.js, off in normal use): render passes
// (base colour, clay, normals, depth, wireframe, X-ray, and analysis colours
// for layers, bricks, support, seams and pieces), overlays (outlines, studs,
// shadows, reflections, baseplate and wheels, bounds, axes, grid), an exploded
// view, camera presets, picking, per-frame stats, a benchmark and screenshots.
//
// World axes: grid x -> X, grid y -> Z, layer z -> Y (up). One stud = 1 unit.
// The front of a build is its y = 0 side, so the camera starts at -Z.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight,
  BoxGeometry, CylinderGeometry, PlaneGeometry, MeshStandardMaterial, ShadowMaterial,
  InstancedMesh, Mesh, Group, Matrix4, Quaternion, Vector3, BufferGeometry, Float32BufferAttribute,
  LineSegments, LineBasicMaterial, SRGBColorSpace, DynamicDrawUsage, PCFShadowMap,
  ACESFilmicToneMapping, PMREMGenerator, RoomEnvironment, OrbitControls,
  MeshBasicMaterial, MeshNormalMaterial, NoToneMapping, Raycaster, Vector2,
  AxesHelper, GridHelper,
} from '../vendor/three.bundle.js';
import { SYSTEM } from './bricks.js';
import { colorFor, isTrans, BASEPLATE_COLOR, WHITE } from './colors.js';
import { WHEEL, STEP_GREY, NEW_STROKE } from './svg.js';
import { analyzePlan, supportBand, SUPPORT_COLORS, SUPPORT_LABELS } from './analysis.js';

const H = SYSTEM.brickHeight / SYSTEM.studPitch;          // 1.2
const GAP = (2 * SYSTEM.clearance) / SYSTEM.studPitch;     // 0.025
const STUD_R = SYSTEM.studDiameter / 2 / SYSTEM.studPitch; // 0.3
const STUD_H = SYSTEM.studHeight / SYSTEM.studPitch;       // 0.2125
const PLATE_H = SYSTEM.plateHeight / SYSTEM.studPitch;     // 0.4, a wheel-holder plate
// Drawn thickness of a baseplate. A display choice, not a measured value.
const PLATE_T = 0.2;
const NEAR = 0.1;
// Where the camera starts for each side of a build: the outward direction of
// that side (grid x, grid y) and the way to step aside to see a corner.
const SIDE_DIRS = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Render passes: [id, label, what it shows]. */
export const PASSES = Object.freeze([
  ['shaded', 'Shaded', 'The normal view: lit plastic, reflections, shadows and see-through parts.'],
  ['albedo', 'Base colour', 'Each brick’s colour with no lighting, to check colours exactly.'],
  ['clay', 'Clay', 'Every brick white, so only light and shadow show the shape.'],
  ['normals', 'Normals', 'Surface direction as colour: faces pointing the same way share a colour.'],
  ['depth', 'Depth', 'Distance from the camera: near is light, far is dark.'],
  ['wireframe', 'Wireframe', 'The triangles the GPU draws.'],
  ['xray', 'X-ray', 'See-through bricks, to look inside walls and towers.'],
  ['layers', 'Layers', 'Colour by layer, from the bottom (blue) to the top (red).'],
  ['bricks', 'Each brick', 'A different colour per brick, to see exactly how each layer is tiled.'],
  ['support', 'Support', 'How many studs hold each brick from below. Red floats, orange hangs on one stud.'],
  ['seams', 'Seams', 'Red where a joint sits right on a joint below (weak); grey where it is bridged.'],
  ['pieces', 'Pieces', 'A colour per separate piece: bricks that are not joined to each other.'],
]);

const ANALYSIS_PASSES = new Set(['support', 'seams', 'pieces']);
const STANDARD_PASSES = new Set(['shaded', 'clay', 'layers', 'bricks', 'support', 'seams', 'pieces']);

/** Colour key for a pass, as [hex, label] pairs; empty when the colours are the bricks' own. */
export function passLegend(pass) {
  if (pass === 'support') return Object.entries(SUPPORT_COLORS).map(([k, hex]) => [hex, SUPPORT_LABELS[k]]);
  if (pass === 'seams') return [['#9aa3b2', 'No stacked joints'], ['#d67923', 'Some joints stacked'], ['#b40000', 'All joints stacked']];
  if (pass === 'layers') return [[layerHex(0), 'Bottom'], [layerHex(0.5), 'Middle'], [layerHex(1), 'Top']];
  return [];
}

const _c = new Color();
function layerHex(t) { return `#${_c.setHSL((1 - t) * 0.66, 0.78, 0.5).getHexString()}`; }
const golden = (i) => (i * 0.6180339887) % 1;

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
    this.renderer.shadowMap.type = PCFShadowMap;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    const canvas = this.renderer.domElement;
    canvas.className = 'view3d-canvas';
    canvas.tabIndex = 0; // keyboard users can focus it and use the arrow keys
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '3D model. Drag to turn, pinch or scroll to zoom. With the model focused, arrow keys move it and Shift with an arrow key turns it.');
    container.appendChild(canvas);
    // A lost context (common on phones when the tab is in the background) is
    // restored by three.js; the model then has to be drawn again.
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.onContextRestored = () => this.applyStep();
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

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

    this.camera = new PerspectiveCamera(38, 1, NEAR, 2000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.listenToKeyEvents(canvas);
    this.controls.addEventListener('change', () => this.render());

    this.ground = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.22 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.model = new Group();
    this.extras = new Group(); // baseplate and wheels
    this.helpers = new Group(); // debug overlays
    this.scene.add(this.model, this.helpers);
    this.model.add(this.extras);
    this.bodyGeo = new BoxGeometry(1, 1, 1);
    this.studGeo = new CylinderGeometry(STUD_R, STUD_R, STUD_H, 24);
    this.wheelGeo = new CylinderGeometry(1, 1, 1, 32);
    this.mats = {
      standard: plastic('#ffffff'),
      glass: clear(),
      basic: new MeshBasicMaterial({ color: '#ffffff' }),
      normals: new MeshNormalMaterial({ toneMapped: false }),
      // Depth and normals are data, not lit colour: no tone mapping on them.
      depth: linearDepthMaterial(this.depthRange = { uNear: { value: 1 }, uFar: { value: 2 } }),
      wireframe: new MeshBasicMaterial({ color: '#ffffff', wireframe: true }),
      xray: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }),
    };
    this.lineMat = new LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2 });
    this.highlightMat = new LineBasicMaterial({ color: '#ffcc00', depthTest: false, transparent: true });
    // A building step's new bricks: outlined, hidden behind nearer bricks like any edge.
    this.newLineMat = new LineBasicMaterial({ color: NEW_STROKE });
    this.stepGrey = new Color(STEP_GREY);
    this.plateMat = plastic(BASEPLATE_COLOR);
    this.tyreMat = new MeshStandardMaterial({ color: '#1b1d21', roughness: 0.85, metalness: 0 });
    this.hubMat = new MeshStandardMaterial({ color: '#c8cdd3', roughness: 0.3, metalness: 0.3 });
    this.holderMat = plastic('#646464'); // Dark Stone Grey
    this.parts = [];
    this.plan = null; this.step = null; this.colorMode = 'role'; this.solid = WHITE;
    // Model-pack plans (plan.batch): a building step as a brick range, and
    // per-brick lifts in layers (lift-off sections shown apart).
    this.range = null; this.raise = null; this.facing = 'front';
    this.analysis = null;
    this.pass = 'shaded';
    this.opts = {
      outlines: true, studs: true, shadows: true, reflections: true, extras: true,
      bounds: false, axes: false, grid: false, explode: 0, exposure: 1, toneMapping: true,
    };
    this.highlighted = null;
    this.onRender = null;
    this.lastStats = null;
    this.raycaster = new Raycaster();
    this._m = new Matrix4();
    this._color = new Color();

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
      m.removeFromParent();
      if (m.isInstancedMesh) m.dispose();
      if (m.isLineSegments || (m.isMesh && !m.isInstancedMesh)) m.geometry.dispose();
    }
    this.parts = [];
    this.meshes = this.lines = this.highlightBox = this.newLines = null;
    this.analysis = null;
    this.highlighted = null;
    this.clearHelpers();
  }

  add(parent, ...meshes) { for (const m of meshes) { parent.add(m); this.parts.push(m); } }

  /** Show a plan. Bricks must be sorted by layer (the tiler emits them that way). */
  setPlan(plan, { colorMode = this.colorMode, solid = this.solid, facing = 'front' } = {}) {
    this.disposeModel();
    this.plan = plan;
    this.range = null;
    this.raise = null;
    this.facing = SIDE_DIRS[facing] ? facing : 'front';
    this.colorMode = colorMode;
    this.solid = solid;
    const bricks = plan.bricks;
    const studCount = bricks.reduce((n, b) => n + b.dx * b.dy, 0);
    this.lift = plan.wheels ? WHEEL.lift : 0;

    // Opaque and clear meshes, each sized for every brick: which bricks go
    // where depends on the colour mode and pass, so it is decided in applyStep.
    const mk = (geo, mat, n, cast) => {
      const m = new InstancedMesh(geo, mat, Math.max(1, n));
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.castShadow = cast; m.receiveShadow = !mat.transparent;
      m.count = 0;
      return m;
    };
    this.meshes = {
      body: mk(this.bodyGeo, this.mats.standard, bricks.length, true),
      stud: mk(this.studGeo, this.mats.standard, studCount, true),
      glass: mk(this.bodyGeo, this.mats.glass, bricks.length, false),
      glassStud: mk(this.studGeo, this.mats.glass, studCount, false),
    };
    this.meshes.glass.renderOrder = this.meshes.glassStud.renderOrder = 1;
    // Which brick is in each instance slot, for picking.
    this.slots = { body: new Int32Array(Math.max(1, bricks.length)), glass: new Int32Array(Math.max(1, bricks.length)) };

    this.layerBrickEnd = []; // layer -> count of bricks with z <= layer
    bricks.forEach((b, i) => { this.layerBrickEnd[b.z] = i + 1; });
    // Fill gaps for layers with no bricks so lookups never return undefined.
    for (let z = 0, last = 0; z < this.layerBrickEnd.length; z++) {
      if (this.layerBrickEnd[z] === undefined) this.layerBrickEnd[z] = last;
      last = this.layerBrickEnd[z];
    }
    this.lines = new LineSegments(new BufferGeometry(), this.lineMat);
    this.linesExplode = null;
    this.highlightBox = new LineSegments(new BufferGeometry(), this.highlightMat);
    this.highlightBox.geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(72), 3));
    this.highlightBox.renderOrder = 10;
    this.highlightBox.visible = false;
    this.newLines = new LineSegments(new BufferGeometry(), this.newLineMat);
    this.newLines.visible = false;
    const { body, stud, glass, glassStud } = this.meshes;
    this.add(this.model, body, stud, this.lines, glass, glassStud, this.highlightBox, this.newLines);
    if (plan.baseplate) this.addBaseplate(plan.baseplate.size);
    if (plan.wheels) this.addWheels(plan.wheels.axles, this.lift);

    const [w, d] = [plan.footprintStuds[0], plan.footprintStuds[1]];
    const tall = plan.layers * H + this.lift;
    const span = Math.max(w, d, tall);
    this.dims = { w, d, tall, span };
    this.ground.scale.set(span * 4 + 20, span * 4 + 20, 1);
    this.ground.position.set(w / 2, -0.002, d / 2);
    this.fitSun(tall);

    // From the chosen side (the entrance), a little to its right, looking down.
    const [nx, nz] = SIDE_DIRS[this.facing], [tx, tz] = [-nz, nx];
    this.home = plan.batch ? this.fitHome(tall) : {
      target: new Vector3(w / 2, tall / 3, d / 2),
      position: new Vector3(w / 2 + span * (1.45 * nx + 1.0 * tx), span * 0.85 + tall * 0.45, d / 2 + span * (1.45 * nz + 1.0 * tz)),
    };
    this.camera.far = span * 20 + 100;
    if (this.home.position.distanceTo(this.home.target) * 3 > this.camera.far) this.camera.far = this.home.position.distanceTo(this.home.target) * 3;
    this.resetCamera(false);
    this.step = null;
    this.applyOptions();
    this.applyStep();
  }

  /**
   * A camera that shows the whole model: from the chosen side and a little to
   * its right, 28° above the ground, far enough back that the model's
   * bounding sphere fits the narrower of the two view angles.
   */
  fitHome(tall) {
    const { w, d } = this.dims;
    const [nx, nz] = SIDE_DIRS[this.facing], [tx, tz] = [-nz, nx];
    const flat = new Vector3(1.45 * nx + tx, 0, 1.45 * nz + tz).normalize();
    const e = (28 * Math.PI) / 180;
    const dir = new Vector3(flat.x * Math.cos(e), Math.sin(e), flat.z * Math.cos(e));
    const r = 0.5 * Math.hypot(w, d, tall + STUD_H);
    const v = (this.camera.fov * Math.PI) / 180, h = 2 * Math.atan(Math.tan(v / 2) * (this.camera.aspect || 1));
    const dist = r / Math.sin(Math.min(v, h) / 2) * 1.04;
    const target = new Vector3(w / 2, tall / 2, d / 2);
    return { target, position: target.clone().addScaledVector(dir, dist) };
  }

  /** Sun from the front left, high; the shadow camera just covers a model this tall. */
  fitSun(tall) {
    const { w, d } = this.dims;
    const span = Math.max(w, d, tall);
    this.sun.position.set(w / 2 - span * 0.8, tall + span * 1.6, d / 2 - span * 1.1);
    this.sun.target.position.set(w / 2, 0, d / 2);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -span * 1.3; sc.right = sc.top = span * 1.3;
    sc.near = 0.5; sc.far = span * 6 + 50;
    sc.updateProjectionMatrix();
  }

  /**
   * Model-pack plans: show a building step. range = { start, end } shows
   * bricks before `end`, with earlier steps grey and the step's own bricks
   * in colour and outlined; null shows the finished model.
   */
  setRange(range) { this.range = range; this.applyStep(); }

  /** Model-pack plans: lift each brick by raise[i] layers (null: none), to show lift-off sections apart. */
  setRaise(raise) {
    const next = raise && raise.some((v) => v) ? raise : null;
    if (next === this.raise) return; // unchanged: keep the camera where the user turned it
    this.raise = next;
    const top = this.raise ? Math.max(...this.plan.bricks.map((b, i) => b.z + 1 + this.raise[i])) : this.plan.layers;
    this.fitSun(top * H + this.lift);
    this.home = this.fitHome(top * H + this.lift);
    this.resetCamera(false);
    this.linesExplode = null; // outlines move with the bricks
    this.applyStep();
  }

  /** The bottom of brick i (on layer b.z), with the exploded-view spacing and any lift. */
  brickY(b, i) { return this.layerY(b.z + (this.raise ? this.raise[i] : 0)); }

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
    this.add(this.extras, plate, studs);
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
    this.add(this.extras, holders, tyres, hubs);
  }

  setColorMode(mode, solid = this.solid) { this.colorMode = mode; this.solid = solid; this.applyStep(); }

  /** Show layers 0..step (null = whole model). The current layer is full colour; earlier ones fade back. */
  setStep(step) { this.step = step; this.applyStep(); }

  /** The bottom of layer z, raised by the exploded-view spacing. */
  layerY(z) { return z * H * (1 + this.opts.explode) + this.lift; }

  getAnalysis() {
    if (!this.analysis && this.plan) this.analysis = analyzePlan(this.plan);
    return this.analysis;
  }

  /** The colour a brick is drawn in under the current pass. */
  brickColor(b, i, out) {
    switch (this.pass) {
      case 'clay': return out.set('#f2f2f2');
      case 'layers': return out.setHSL((1 - (this.plan.layers > 1 ? b.z / (this.plan.layers - 1) : 0)) * 0.66, 0.78, 0.5);
      case 'bricks': return out.setHSL(golden(i + 1), 0.7, 0.55);
      case 'pieces': return out.setHSL(golden(this.getAnalysis().pieceOf[i] + 3), 0.75, 0.5);
      case 'support': return out.set(SUPPORT_COLORS[supportBand(this.getAnalysis(), i, b)]);
      case 'seams': {
        const a = this.getAnalysis(), j = a.brickJoints[i];
        const share = j ? a.brickStacked[i] / j : 0;
        if (share === 0) return out.set('#9aa3b2');
        return out.set('#d67923').lerp(_c.set('#b40000'), share);
      }
      default: return out.set(colorFor(b, this.colorMode, this.solid));
    }
  }

  applyStep() {
    if (!this.plan || !this.meshes) return this.render();
    const bricks = this.plan.bricks;
    // Pack plans are in building order, not layer order: they show steps (a
    // brick range) or the whole model. Other plans show layers 0..step.
    const batch = !!this.plan.batch;
    const range = batch ? this.range : null;
    let shown;
    if (batch) shown = range ? Math.min(range.end, bricks.length) : bricks.length;
    else {
      const last = this.step === null ? this.layerBrickEnd.length - 1 : Math.min(this.step, this.layerBrickEnd.length - 1);
      shown = last >= 0 ? this.layerBrickEnd[last] : 0;
    }
    const { body, stud, glass, glassStud } = this.meshes;
    const n = { body: 0, stud: 0, glass: 0, glassStud: 0 };
    const c = this._color, m = this._m;
    // See-through parts only in the shaded and base-colour passes; elsewhere every brick is solid.
    const splitGlass = this.pass === 'shaded' || this.pass === 'albedo';
    for (let i = 0; i < shown; i++) {
      const b = bricks[i];
      const clearPart = splitGlass && isTrans(colorFor(b, this.colorMode, this.solid));
      this.brickColor(b, i, c);
      if (range) { if (i < range.start) c.lerp(this.stepGrey, 0.8); }
      else if (!batch && this.step !== null && b.z < this.step) c.lerp(this.background, 0.6);
      const [bm, sm, bk, sk] = clearPart ? [glass, glassStud, 'glass', 'glassStud'] : [body, stud, 'body', 'stud'];
      const y0 = this.brickY(b, i);
      m.makeScale(b.dx - GAP, H, b.dy - GAP).setPosition(b.x + b.dx / 2, y0 + H / 2, b.y + b.dy / 2);
      this.slots[bk][n[bk]] = i;
      bm.setMatrixAt(n[bk], m);
      bm.setColorAt(n[bk]++, c);
      for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
        m.makeTranslation(b.x + k + 0.5, y0 + H + STUD_H / 2, b.y + j + 0.5);
        sm.setMatrixAt(n[sk], m);
        sm.setColorAt(n[sk]++, c);
      }
    }
    for (const [k, mesh] of Object.entries(this.meshes)) {
      mesh.count = n[k];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // three.js caches these for culling and picking; they go stale when instances move.
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
    }
    if (this.linesExplode !== this.opts.explode) this.buildLines();
    this.lines.geometry.setDrawRange(0, shown * 24);
    this.newLines.visible = !!range;
    if (range) {
      const from = Math.min(range.start, shown);
      const pos = new Float32Array((shown - from) * 72);
      let p = 0;
      const e = 0.012; // just outside the brick, so the edge isn't lost in its faces
      for (let i = from; i < shown; i++) {
        const b = bricks[i], y0 = this.brickY(b, i);
        p = pushBoxEdges(pos, p, b.x + GAP / 2 - e, y0 - e, b.y + GAP / 2 - e, b.x + b.dx - GAP / 2 + e, y0 + H + e, b.y + b.dy - GAP / 2 + e);
      }
      this.newLines.geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
      this.newLines.geometry.computeBoundingSphere();
    }
    this.shownBricks = shown;
    this.updateHighlight();
    this.render();
  }

  /** Brick outlines: the 12 edges of each brick, rebuilt when the layer spacing changes. */
  buildLines() {
    const bricks = this.plan.bricks;
    const pos = new Float32Array(bricks.length * 24 * 3);
    let p = 0;
    bricks.forEach((b, i) => {
      const sx = b.dx - GAP, sz = b.dy - GAP, cx = b.x + b.dx / 2, cz = b.y + b.dy / 2, y0 = this.brickY(b, i);
      p = pushBoxEdges(pos, p, cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + H, cz + sz / 2);
    });
    this.lines.geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.lines.geometry.computeBoundingSphere();
    this.linesExplode = this.opts.explode;
  }

  // ---------------------------------------------------------------- debug: passes and options

  setPass(pass) {
    if (!PASSES.some(([id]) => id === pass)) throw new Error(`Unknown pass: ${pass}`);
    this.pass = pass;
    const mat = STANDARD_PASSES.has(pass) ? this.mats.standard
      : pass === 'albedo' ? this.mats.basic : this.mats[pass];
    if (this.meshes) {
      this.meshes.body.material = this.meshes.stud.material = mat;
      const shadows = this.opts.shadows && mat === this.mats.standard;
      this.meshes.body.castShadow = this.meshes.stud.castShadow = shadows;
      this.meshes.body.receiveShadow = this.meshes.stud.receiveShadow = !mat.transparent;
    }
    if (ANALYSIS_PASSES.has(pass)) this.getAnalysis();
    this.applyStep();
  }

  /** Change one debug option (see this.opts) and redraw. */
  setOption(key, value) {
    if (!(key in this.opts)) throw new Error(`Unknown option: ${key}`);
    this.opts[key] = value;
    this.applyOptions();
    if (key === 'explode') this.applyStep(); else this.render();
  }

  applyOptions() {
    const o = this.opts;
    if (this.lines) this.lines.visible = o.outlines;
    if (this.meshes) this.meshes.stud.visible = this.meshes.glassStud.visible = o.studs;
    this.sun.castShadow = o.shadows;
    this.ground.visible = o.shadows;
    if (this.meshes) {
      const lit = this.meshes.body.material === this.mats.standard;
      this.meshes.body.castShadow = this.meshes.stud.castShadow = o.shadows && lit;
    }
    this.scene.environment = o.reflections ? this.envMap : null;
    this.extras.visible = o.extras;
    this.renderer.toneMappingExposure = o.exposure;
    const tm = o.toneMapping ? ACESFilmicToneMapping : NoToneMapping;
    if (this.renderer.toneMapping !== tm) {
      this.renderer.toneMapping = tm;
      for (const mat of this.allMaterials()) mat.needsUpdate = true;
    }
    this.clearHelpers();
    if (this.dims) {
      const { w, d, span } = this.dims;
      const top = this.plan ? this.layerY(this.plan.layers) : 0;
      if (o.bounds) {
        const box = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#e0218a' }));
        box.geometry.setAttribute('position', new Float32BufferAttribute(boxArray(0, 0, 0, w, top + STUD_H, d), 3));
        this.helpers.add(box);
      }
      if (o.axes) this.helpers.add(new AxesHelper(Math.max(4, span * 0.6)));
      if (o.grid) {
        const size = Math.ceil(Math.max(w, d) / 2) * 2 + 8;
        // An even size centred on whole numbers puts a grid line on every stud boundary.
        const grid = new GridHelper(size, size, '#5a6479', '#9aa3b2');
        grid.position.set(Math.round(w / 2), 0.003, Math.round(d / 2));
        this.helpers.add(grid);
      }
    }
  }

  clearHelpers() {
    for (const h of [...this.helpers.children]) {
      h.removeFromParent();
      h.geometry?.dispose();
      if (Array.isArray(h.material)) h.material.forEach((x) => x.dispose()); else h.material?.dispose();
    }
  }

  allMaterials() {
    return [...Object.values(this.mats), this.lineMat, this.highlightMat, this.newLineMat, this.plateMat, this.tyreMat, this.hubMat, this.holderMat, this.ground.material];
  }

  /** Back to the normal view: shaded pass, default options, no highlight, no spin, the device pixel ratio. */
  resetDebug() {
    this.setAutoRotate(false);
    this.highlighted = null;
    Object.assign(this.opts, {
      outlines: true, studs: true, shadows: true, reflections: true, extras: true,
      bounds: false, axes: false, grid: false, explode: 0, exposure: 1, toneMapping: true,
    });
    this.applyOptions();
    this.setPass('shaded');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.pixelRatio !== dpr) this.setPixelRatio(dpr);
  }

  setPixelRatio(r) {
    this.pixelRatio = r;
    this.renderer.setPixelRatio(r);
    this.resize();
  }

  // ---------------------------------------------------------------- debug: camera

  resetCamera(render = true) {
    if (!this.home) return;
    this.controls.target.copy(this.home.target);
    this.camera.position.copy(this.home.position);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    if (render) this.render();
  }

  /** Look at the model from one side: front, back, left, right, top or the starting three-quarter view. */
  cameraPreset(name) {
    if (!this.dims) return;
    if (name === 'home') return this.resetCamera();
    const { w, d, span } = this.dims;
    const t = new Vector3(w / 2, this.layerY(this.plan.layers) / 2, d / 2);
    const dist = span * 2.1 + 4;
    const at = {
      front: [0, 0, -dist], back: [0, 0, dist], left: [-dist, 0, 0], right: [dist, 0, 0], top: [0, dist, -0.001],
    }[name];
    if (!at) throw new Error(`Unknown camera preset: ${name}`);
    this.controls.target.copy(t);
    this.camera.position.set(t.x + at[0], t.y + at[1], t.z + at[2]);
    this.controls.update();
    this.render();
  }

  setAutoRotate(on) {
    this.controls.autoRotate = on;
    if (on && !this.raf) {
      const tick = () => {
        if (!this.controls.autoRotate) { this.raf = 0; return; }
        this.controls.update();
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
  }

  // ---------------------------------------------------------------- debug: picking

  /** The index of the brick under a point on the canvas, or null. */
  pick(clientX, clientY) {
    if (!this.meshes) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const { body, glass } = this.meshes;
    const hit = this.raycaster.intersectObjects([body, glass], false).find((h) => h.instanceId !== undefined);
    if (!hit) return null;
    return this.slots[hit.object === body ? 'body' : 'glass'][hit.instanceId];
  }

  /** Outline one brick (index into plan.bricks), or none. */
  highlight(i) { this.highlighted = i; this.updateHighlight(); this.render(); }

  updateHighlight() {
    const box = this.highlightBox;
    if (!box) return;
    const b = this.highlighted === null ? null : this.plan.bricks[this.highlighted];
    box.visible = !!b;
    if (!b) return;
    const y0 = this.brickY(b, this.highlighted), e = 0.04;
    box.geometry.getAttribute('position').array.set(boxArray(b.x - e, y0 - e, b.y - e, b.x + b.dx + e, y0 + H + STUD_H + e, b.y + b.dy + e));
    box.geometry.getAttribute('position').needsUpdate = true;
    box.geometry.computeBoundingSphere();
  }

  // ---------------------------------------------------------------- rendering and stats

  /**
   * In the depth pass, fit the shaded range to the model's box as the camera
   * sees it, so the nearest point draws white and the farthest black.
   */
  fitDepthRange() {
    if (!this.dims) return;
    const { w, d } = this.dims;
    const top = this.layerY(this.plan.layers) + STUD_H;
    const pad = this.plan.wheels ? 1.5 : 0.5; // tyres stick out past the bricks
    this.camera.updateMatrixWorld();
    const inv = this.camera.matrixWorldInverse, v = new Vector3();
    let lo = Infinity, hi = -Infinity;
    for (const x of [-pad, w + pad]) for (const y of [0, top]) for (const z of [-pad, d + pad]) {
      const depth = -v.set(x, y, z).applyMatrix4(inv).z;
      lo = Math.min(lo, depth); hi = Math.max(hi, depth);
    }
    this.depthRange.uNear.value = Math.max(0, lo - 0.05);
    this.depthRange.uFar.value = Math.max(lo + 0.1, hi + 0.05);
  }

  render() {
    if (this.pass === 'depth') this.fitDepthRange();
    const t0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    const cpu = performance.now() - t0;
    const info = this.renderer.info;
    this.lastStats = {
      cpuMs: cpu,
      calls: info.render.calls,
      triangles: info.render.triangles,
      lines: info.render.lines,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      instances: this.meshes ? Object.fromEntries(Object.entries(this.meshes).map(([k, m]) => [k, m.count])) : {},
      bricksShown: this.shownBricks || 0,
      canvas: [this.renderer.domElement.width, this.renderer.domElement.height],
      pixelRatio: this.pixelRatio,
    };
    if (this.onRender) this.onRender(this.lastStats);
  }

  /** GPU and context facts for the debug panel. */
  glInfo() {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      version: gl.getParameter(gl.VERSION),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      shadowMap: this.sun.shadow.mapSize.x,
      antialias: !!gl.getContextAttributes()?.antialias,
    };
  }

  /**
   * Draw the scene `frames` times, waiting for the GPU at the end (a 1-pixel
   * read cannot finish before the drawing does), and return the average
   * milliseconds per frame.
   */
  benchmark(frames = 60) {
    const gl = this.renderer.getContext(), px = new Uint8Array(4);
    this.renderer.render(this.scene, this.camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) this.renderer.render(this.scene, this.camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const ms = (performance.now() - t0) / frames;
    this.render();
    return { frames, msPerFrame: ms, fps: 1000 / ms };
  }

  /** A PNG of the current view, as a data URL. Drawn and read in one go, so no buffer needs keeping. */
  screenshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.controls.autoRotate = false;
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.disposeModel();
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    for (const g of [this.bodyGeo, this.studGeo, this.wheelGeo, this.ground.geometry]) g.dispose();
    for (const mat of this.allMaterials()) mat.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/**
 * Linear depth: grey from white (nearest) to black (farthest), by distance
 * along the view direction. The range comes from `range` (shared uniforms, set
 * per frame without recompiling). Built on MeshBasicMaterial, so instancing
 * works as for every other pass.
 */
function linearDepthMaterial(range) {
  const mat = new MeshBasicMaterial({ toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNear = range.uNear;
    shader.uniforms.uFar = range.uFar;
    const patch = (src, chunk, add) => {
      if (!src.includes(chunk)) throw new Error(`three.js shader chunk ${chunk} not found`);
      return src.replace(chunk, `${chunk}\n${add}`);
    };
    shader.vertexShader = patch(shader.vertexShader, '#include <common>', 'varying float vViewDepth;');
    shader.vertexShader = patch(shader.vertexShader, '#include <project_vertex>', 'vViewDepth = -mvPosition.z;');
    shader.fragmentShader = patch(shader.fragmentShader, '#include <common>', 'varying float vViewDepth;\nuniform float uNear;\nuniform float uFar;');
    shader.fragmentShader = patch(shader.fragmentShader, '#include <dithering_fragment>',
      'gl_FragColor = vec4(vec3(1.0 - clamp((vViewDepth - uNear) / (uFar - uNear), 0.0, 1.0)), 1.0);');
  };
  mat.customProgramCacheKey = () => 'brick-linear-depth';
  return mat;
}

const BOX_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

/** Append the 12 edges of an axis-aligned box as line-segment vertex pairs. */
function pushBoxEdges(arr, i, x0, y0, z0, x1, y1, z1) {
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  for (const [a, b] of BOX_EDGES) { arr.set(v[a], i); arr.set(v[b], i + 3); i += 6; }
  return i;
}

/** The 12 edges of one box as a fresh 72-number array. */
function boxArray(x0, y0, z0, x1, y1, z1) {
  const a = new Float32Array(72);
  pushBoxEdges(a, 0, x0, y0, z0, x1, y1, z1);
  return a;
}

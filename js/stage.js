// The 3D stage.
//
// Every dish is a real model from Blender. Each piece carries its own surface on all six sides, so while it is
// in the air it is lit live by the studio lights: it turns, catches highlights and throws a shadow on the plate.
// Once everything has settled, the finished studio picture is laid back over the model from the exact camera it
// was taken with, and the dish holds at film quality.

import * as THREE from '../vendor/three.module.min.js';
import { LOOKS } from './looks.js';
import * as GLSL from './shaders.js';
import { shapeReader } from './shapes.js';

const SCENE_FILES = 'assets/scenes/';
const SURFACE_FILES = 'assets/surfaces/';
const CREAM = '#f7eeda';
const COUNTER = { photo: 'counter_d_full', phone: 'counter_m_full', sheet: 'counter_full', layout: 'counter' };

export const SCENES = [
  {
    key: 'counter', motion: 'hang', empty: 'counter_d_empty', first: 'full', looks: { full: COUNTER }, lights: 'counter',
    phone: { empty: 'counter_m_empty', middle: 0.68, tall: 0.319 },
    focus: [0.70, 0.0], reveal: 0, rough: 0.46, wet: 0.5,
    embers: { at: [-86, -34, -13], spread: [17, 10], rise: 70, count: 54, size: 1.5 },
    steam: { at: [-80, -30, -4], size: [70, 88], amount: 0.42 },
  },
  {
    key: 'tandoor', motion: 'drop', empty: 'tandoor_empty', first: 'malai-chaap', looks: LOOKS.tandoor,
    focus: [0.67, 0.55], reveal: 1.7, rough: 0.44, wet: 0.5,
    steam: { at: [1, 0, 3], size: [24, 30], amount: 0.8 },
    embers: { at: [16, 34, 3], spread: [24, 6], rise: 34, count: 40, size: 1.2 },
  },
  {
    key: 'gravy', motion: 'pour', empty: 'gravy_empty', first: 'changezi-chaap', looks: LOOKS.gravy,
    focus: [0.68, 0.53], reveal: 1.8, rough: 0.30, wet: 1,
    steam: { at: [0, 0, 4], size: [24, 32], amount: 1 },
  },
  {
    key: 'rolls', motion: 'drop', empty: 'rolls_empty', first: 'malai-chaap-roll', looks: LOOKS.rolls,
    focus: [0.66, 0.54], reveal: 1.5, rough: 0.50, wet: 0.2, foil: 1,
    steam: { at: [4, -5, 4], size: [16, 24], amount: 0.6 },
  },
  {
    key: 'momos', motion: 'drop', empty: 'momos_empty', first: 'tandoori-momos', looks: LOOKS.momos, soft: 1, milk: 0.45,
    extras: ['steamed-momos', 'fried-momos'],          // eight on the plate instead of five
    focus: [0.67, 0.54], reveal: 1.5, rough: 0.42, wet: 0.5,
    steam: { at: [1, 0, 3], size: [26, 32], amount: 1 },
  },
  {
    key: 'chinese', motion: 'toss', empty: 'chinese_empty', first: 'chilli-chaap', looks: LOOKS.chinese,
    focus: [0.68, 0.55], reveal: 1.8, rough: 0.28, wet: 1,
    steam: { at: [0, 0, 5], size: [26, 32], amount: 1 },
    embers: { at: [6, 30, 2], spread: [26, 6], rise: 34, count: 34, size: 1.2 },
  },
  {
    key: 'thali', motion: 'set', empty: 'thali_empty', first: 'maharaja-thali', looks: LOOKS.thali,
    focus: [0.68, 0.54], reveal: 1.7, rough: 0.46, wet: 0.5,
    steam: { at: [0, 2, 3], size: [30, 32], amount: 0.7 },
  },
];

// The studio lights as they stand in Blender: place, aim, colour, watts, how large they look from the dish.
const light = (at, aim, tint, watts, size, long = [0, 0, 0]) => ({ at, aim, tint, watts, size, long });
const RIGS = {
  table: {
    ambient: 0.42, shadows: true,
    lights: [
      light([-24, 34, 52], [0.40, -0.51, -0.76], [1.0, 0.92, 0.82], 150000, 0.24),
      light([46, 14, 20], [-0.87, -0.30, -0.39], [1.0, 0.66, 0.38], 60000, 0.26),
      light([-24, -56, 40], [0.37, 0.76, -0.53], [0.95, 0.96, 1.0], 26000, 0.42),
      light([17, 40, 12], [-0.28, -0.93, -0.25], [1.0, 0.30, 0.07], 42000, 0.28),
    ],
  },
  counter: {
    ambient: 0.30, shadows: false,
    lights: [
      light([0, -12.4, 54.6], [0, 0.37, -0.93], [0.88, 0.95, 1.0], 34000, 0.30, [43, 0, 0]),
      light([-78, -96, 6], [0.58, 0.81, 0.07], [1.0, 0.36, 0.10], 60000, 0.12),
      light([10, -120, 40], [-0.09, 0.89, -0.45], [1.0, 0.88, 0.70], 34000, 0.30),
      light([-40, -60, 150], [0.32, 0.49, -0.81], [0.80, 0.88, 1.0], 90000, 0.30),
    ],
  },
};

// ---------------------------------------------------------------- helpers

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ramp = (low, high, value) => {
  const t = clamp((value - low) / (high - low));
  return t * t * (3 - 2 * t);
};
const seeded = (seed) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const between = (low, high, seed) => low + (high - low) * seeded(seed);

const QA = new THREE.Quaternion();
const QB = new THREE.Quaternion();
const AXIS = new THREE.Vector3();
const OFFSET = new THREE.Vector3();
const POINT = new THREE.Vector3();
const GROW = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const CROP = new THREE.Matrix4();
const ORBIT = new THREE.Matrix4();
const TURN = new THREE.Matrix4();
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

// ---------------------------------------------------------------- one falling piece

class Piece {
  constructor(entry, geometry, cells, material) {
    this.name = entry.n;
    this.role = entry.r;
    this.group = entry.g;
    this.order = entry.o;
    this.low = new THREE.Vector3(...entry.min);
    this.extent = new THREE.Vector3(...entry.ext);
    this.half = this.extent.clone().multiplyScalar(0.5);
    this.centre = this.low.clone().add(this.half);
    this.cells = cells?.map((cell) => new THREE.Vector4(...cell));
    const box = entry.box || [...entry.min, ...entry.ext];      // the box its surface was photographed in
    this.boxLow = new THREE.Vector3(box[0], box[1], box[2]);
    this.boxExtent = new THREE.Vector3(box[3], box[4], box[5]);
    this.seed = entry.o * 3.17 + entry.n.length * 1.3 + (entry.g === 'garnish' ? 71 : 0);
    this.sway = 0;
    this.swayAt = -10;
    this.kicks = [];
    this.fill = 1;                                     // how far a pool of gravy has spread
    this.dry = /^(rice|roti)/.test(entry.n);
    this.rough = 0.45;
    this.wet = 0.5;
    this.milk = 0;
    this.plain = entry.c;                              // one flat colour instead of a surface sheet
    this.airy = new THREE.Vector3(1, 1, 1);            // brightness in the air, and in its place in the pile
    this.gain = new THREE.Vector3(1, 1, 1);
    this.near = 0;                                     // 0 in the air, 1 at rest
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(1);                        // layer 1 throws shadows
    this.mesh.onBeforeRender = () => {
      const u = material.uniforms;
      u.uLow.value = this.boxLow;
      u.uExtent.value = this.boxExtent;
      u.uThin.value = this.group === 'garnish' && !this.plain ? 1 : 0;
      u.uPlain.value.set(0, 0, 0, 0);
      if (this.plain) u.uPlain.value.set(...this.plain, 1);
      else u.uCell.value = this.cells;
      u.uPool.value = { pour: 1, draw: 2 }[this.role] || 0;
      u.uMilk.value = this.milk;
      u.uGain.value.copy(this.airy).lerp(this.gain, this.near);
      u.uFill.value = this.fill;
      u.uGrain.value = this.role === 'heap' ? 1 : 0;
      u.uRough.value = this.dry ? 0.72 : this.rough;
      u.uWet.value = this.dry ? 0 : this.wet;
      material.uniformsNeedUpdate = true;
    };
  }

  // Put the piece at its home plus an offset, turned about its own middle, and never let it sink into what it lands on.
  put(offset, turn, squash = 0) {
    const { matrix } = this.mesh;
    matrix.makeRotationFromQuaternion(turn);
    const e = matrix.elements;
    const { x, y, z } = this.centre;
    const reach = Math.hypot(e[2] * this.half.x, e[6] * this.half.y, e[10] * this.half.z);
    const lift = Math.max(0, reach - this.half.z);
    if (squash) {
      const wide = 1 + squash * 0.45;
      const flat = 1 - squash;
      for (const k of [0, 1, 4, 5, 8, 9]) e[k] *= wide;
      for (const k of [2, 6, 10]) e[k] *= flat;
    }
    e[12] = x + offset.x - (e[0] * x + e[4] * y + e[8] * z);
    e[13] = y + offset.y - (e[1] * x + e[5] * y + e[9] * z);
    e[14] = z + offset.z + lift - squash * this.half.z - (e[2] * x + e[6] * y + e[10] * z);
    this.mesh.visible = true;
  }

  home() {
    this.mesh.matrix.identity();
    this.mesh.visible = true;
  }

  // The middle line of a drizzle: 65 points from its start to its end.
  line() {
    const { position, along } = this.mesh.geometry.attributes;
    const sums = Array.from({ length: 65 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < position.count; i++) {
      const sum = sums[Math.round(along.getX(i) * 64)];
      sum[0] += position.getX(i);
      sum[1] += position.getY(i);
      sum[2] = Math.max(sum[2], position.getZ(i));
      sum[3] += 1;
    }
    let last = [this.centre.x, this.centre.y, this.centre.z];
    return sums.map(([x, y, z, n]) => { if (n) last = [x / n, y / n, z]; return last; });
  }
}

// ---------------------------------------------------------------- one dish

const CLEAR = 0.62;                                    // seconds for the old flavour to leave the plate
const HANDOVER = 0.55;                                 // seconds for the studio picture to take over at the end

class DishScene {
  constructor(stage, spec) {
    this.stage = stage;
    this.spec = spec;
    this.scene = new THREE.Scene();
    this.fixed = [];
    this.pieces = [];
    this.streams = [];
    this.clock = 0;
    this.state = 'idle';                               // idle, building, done, clearing
    this.look = spec.first;
    this.shown = spec.first;                           // the flavour actually on the plate
    this.times = { settle: 2.4, end: 3 };
    this.lightLevel = spec.motion === 'hang' ? 0 : 1;
    const rig = RIGS[spec.lights || 'table'];
    this.rig = rig;
    const value = (v) => ({ value: v });
    this.shared = {
      tEmpty: value(null), tFull: value(null), tSurface: value(null), tRelief: value(null), tTone: stage.tone, tShadow: stage.shadowOnFood,
      uShadowMatrix: value(new THREE.Matrix4()), uShadowOn: value(rig.shadows ? 1 : 0), uShadowSpan: value(110),
      uHome: value(new THREE.Matrix4()), uSheet: value(new THREE.Vector2(1, 1)),
      uPhoto: value(0), uReveal: value(0), uLight: value(this.lightLevel), uTime: value(0), uFill: value(0),
      uRough: value(spec.rough), uWet: value(spec.wet), uFoil: value(spec.foil || 0), uRoof: value(spec.motion === 'hang' ? 58 : 1e6),
      uLow: value(new THREE.Vector3()), uExtent: value(new THREE.Vector3(1, 1, 1)), uCell: value(Array.from({ length: 6 }, () => new THREE.Vector4())), uPool: value(0), uThin: value(0), uGrain: value(0), uMilk: value(0), uPlain: value(new THREE.Vector4()),
      uAmbient: value(rig.ambient), uGain: value(new THREE.Vector3(1, 1, 1)),
      uLightAt: value(rig.lights.map((l) => new THREE.Vector3(...l.at))),
      uLightAim: value(rig.lights.map((l) => new THREE.Vector3(...l.aim).normalize())),
      uLightTint: value(rig.lights.map((l) => new THREE.Vector3(...l.tint).multiplyScalar(l.watts / Math.PI))),
      uLightLong: value(rig.lights.map((l) => new THREE.Vector3(...l.long))),
      uLightSize: value(rig.lights.map((l) => l.size)),
    };
  }

  get files() {
    return this.stage.phone && this.spec.phone ? { ...this.spec, ...this.spec.phone } : this.spec;
  }

  // everything one flavour needs, fetched once
  fetchLook(id) {
    const look = this.spec.looks[id];
    const photo = this.stage.phone && look.phone ? look.phone : look.photo;
    return Promise.all([
      this.stage.texture(`${SCENE_FILES}${photo}.webp`),
      this.stage.texture(`${SURFACE_FILES}${look.sheet || look.photo}.webp`, true),
      this.stage.texture(`${SURFACE_FILES}${look.relief || look.layout}.relief.webp`),
      this.stage.json(`${SURFACE_FILES}${look.layout}.json`),
      look.shape ? this.stage.shape(look.shape) : null,
    ]).then(([picture, surface, relief, layout, shape]) => ({ id, look, picture, surface, relief, layout, shape }));
  }

  setCamera(base) {
    const shot = base.cameras[this.stage.phone && base.cameras.m ? 'm' : 'd'];
    this.homeProjection = new THREE.Matrix4().fromArray(shot.p);
    this.homeView = new THREE.Matrix4().fromArray(shot.v);
    this.homeWorld = this.homeView.clone().invert();
    this.pivot = new THREE.Vector3(...shot.pivot);
    this.aspect = shot.size[0] / shot.size[1];
    this.portrait = this.aspect < 1;
    this.shared.uHome.value.multiplyMatrices(this.homeProjection, this.homeView);
    this.towards = new THREE.Vector3().setFromMatrixPosition(this.homeWorld).sub(this.pivot).setZ(0).normalize();
    this.camera = new THREE.PerspectiveCamera();
    this.camera.matrixAutoUpdate = false;
  }

  async load() {
    const [base, empty, parts] = await Promise.all([
      this.stage.shape(this.spec.key),
      this.stage.texture(`${SCENE_FILES}${this.files.empty}.webp`),
      this.fetchLook(this.look),
    ]);
    this.base = base;
    this.setCamera(base);
    this.shared.tEmpty.value = empty;
    const defines = { SHADOW_TAPS: this.stage.phone ? 14 : 26 };
    this.pieceMaterial = new THREE.ShaderMaterial({
      defines, uniforms: this.shared, vertexShader: GLSL.PIECE_VERTEX, fragmentShader: GLSL.PIECE_FRAGMENT, side: THREE.DoubleSide,
    });
    const setMaterial = (steady) => new THREE.ShaderMaterial({
      defines,
      uniforms: { ...this.shared, tShadow: this.stage.shadowOnSet, uPulse: { value: 1 }, ...(steady ? { uLight: { value: 1 } } : {}) },
      vertexShader: GLSL.SET_VERTEX, fragmentShader: GLSL.SET_FRAGMENT, side: THREE.DoubleSide,
    });
    this.setMaterial = setMaterial(false);
    this.openMaterial = setMaterial(true);             // street lights and coals do not depend on the tube light
    for (const { entry, geometry } of base.nodes) {
      if (entry.r !== 'static') continue;
      const open = this.spec.motion === 'hang' && ['backdrop', 'sigdi'].includes(entry.n);
      const mesh = new THREE.Mesh(geometry, open ? this.openMaterial : this.setMaterial);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      if (!['table', 'backdrop'].includes(entry.n)) mesh.layers.enable(2);     // plates and bowls shade the food in them
      this.scene.add(mesh);
      this.fixed.push(mesh);
    }
    if (this.rig.shadows) this.aimShadow();
    this.addAtmosphere();
    this.serve(parts);
    if (this.look !== parts.id) this.serve(await this.fetchLook(this.look));     // changed while loading
    this.stage.renderer.compile(this.scene, this.camera);
    this.ready = true;
    this.pose(this.state === 'done' ? this.times.end : this.clock);
    return this;
  }

  // Lay out a flavour: its pictures, its pieces and when each one falls.
  serve({ id, look, picture, surface, relief, layout, shape }) {
    this.shown = id;
    this.shared.tFull.value = picture;
    this.shared.tSurface.value = surface;
    this.shared.tRelief.value = relief;
    this.shared.uSheet.value.set(...layout.size);
    this.sauce = look.sauce;
    const gains = this.stage.gains[look.photo] || {};
    const own = new Set([...(shape?.hide || []), ...(shape?.nodes.map(({ entry }) => entry.n) || [])]);
    const wanted = [
      ...this.base.nodes.filter(({ entry }) => entry.r !== 'static' && !own.has(entry.n) && (entry.g !== 'extra' || this.spec.extras.includes(id)) && !(look.without && entry.n.startsWith(look.without))),
      ...(shape?.nodes || []),
    ];
    for (const piece of this.pieces) this.scene.remove(piece.mesh);
    this.pieces = wanted.map(({ entry, geometry }) => new Piece(entry, geometry, layout.cells[entry.n], this.pieceMaterial));
    for (const piece of this.pieces) {
      piece.rough = look.cream || piece.plain ? 0.27 : this.spec.rough;  // cream is glossier
      piece.wet = look.cream || piece.plain ? 1 : this.spec.wet;
      piece.milk = look.cream || piece.plain || /^(cream|raita|paneer)/.test(piece.name) ? 0.35 : this.spec.milk || 0;
      if (piece.role === 'pour') { piece.rough = 0.22; piece.wet = 0.7; }
      const air = (['garnish', 'side'].includes(piece.group) ? gains.side : gains.air) || [1, 1, 1];
      piece.airy.set(...air).multiplyScalar(1.12);
      piece.gain.set(...(gains[piece.name] || air));
      this.scene.add(piece.mesh);
    }
    this.pourGrains(this.pieces.find((piece) => piece.role === 'heap'));
    this.schedule();
  }

  // ---- when each piece moves. Everything below is a pure function of clip time, so a fall can be replayed or skipped.
  schedule() {
    const { motion } = this.spec;
    this.streams.forEach((stream) => { stream.start = 1e9; });
    const byOrder = [...this.pieces].sort((a, b) => a.order - b.order);
    const of = (...groups) => byOrder.filter((piece) => groups.includes(piece.group) && !['pour', 'draw'].includes(piece.role));
    const spread = (list, from, to, kind, time) => list.forEach((piece, i) => {
      const s = piece.seed;
      piece.kind = kind;
      piece.start = from + (list.length > 1 ? ((to - from) * i) / (list.length - 1) : 0);
      piece.time = time;
      const around = seeded(s) * Math.PI * 2;
      piece.axis = new THREE.Vector3(Math.cos(around), Math.sin(around), 0.35 * (seeded(s + 1) - 0.5)).normalize();
      piece.second = new THREE.Vector3(seeded(s + 2) - 0.5, seeded(s + 3) - 0.5, seeded(s + 4) - 0.2).normalize();
      piece.phase = seeded(s + 5) * 6.28;
      const side = seeded(s + 6) - 0.5;
      const far = between(0.35, 1, s + 7);             // how close to the lens it comes in
      const sideways = POINT.crossVectors(Z_AXIS, this.towards);
      piece.from = new THREE.Vector3().addScaledVector(this.towards, 17 * far).addScaledVector(sideways, side * 15);
      piece.height = between(24, 33, s + 8);
      piece.spin = (seeded(s + 9) > 0.5 ? 1 : -1) * between(3.4, 6.6, s + 10);
      piece.twist = (seeded(s + 11) > 0.5 ? 1 : -1) * between(1.2, 3.2, s + 12);
      piece.lean = Math.sign(piece.spin) * between(0.34, 0.66, s + 13);
      piece.slide = new THREE.Vector3(seeded(s + 14) - 0.5, seeded(s + 15) - 0.5, 0).multiplyScalar(1.3);
      piece.hop = between(0.75, 1.35, s + 16);
    });
    const food = of('food', 'extra');
    const heavy = food.length < 9;
    let settle;

    if (motion === 'hang') {
      spread(of('back'), 0.70, 1.35, 'hang', 1.05);
      spread(of('front'), 0.95, 2.05, 'hang', 1.10);
      settle = 3.35;
    } else if (motion === 'set') {                     // a tray is filled the way the counter fills it
      const named = (word) => byOrder.filter((piece) => piece.name.startsWith(word));
      const [rice] = named('rice');
      Object.assign(rice, { kind: 'heap', start: 0.40, time: 1.15 });
      spread(named('roti_'), 0.08, 0.66, 'place', 0.50);
      spread(named('malai_'), 0.72, 1.30, 'fall', 0.52);
      spread(named('veg_'), 0.95, 1.75, 'fall', 0.48);
      this.pour(named('gravy_paneer')[0], 0.95, 0.60);
      spread(named('paneer_'), 1.62, 2.00, 'fall', 0.50);
      this.pour(named('gravy_dal')[0], 1.25, 0.65);
      this.pour(named('raita')[0], 1.55, 0.50);
      this.pour(named('cream_malai')[0], 1.75, 0.45);
      this.pour(named('chutney')[0], 1.95, 0.45);
      this.pour(named('masala_veg')[0], 2.05, 0.40);
      this.pour(named('drizzle_paneer')[0], 2.40, 0.55, { colour: CREAM, thick: 0.24 });
      spread(named('boondi_'), 2.05, 2.40, 'sprinkle', 0.42);
      spread(named('ring_'), 2.35, 2.70, 'flutter', 0.70);
      spread(named('leaf_'), 2.35, 2.95, 'flutter', 0.85);
      settle = 3.85;
    } else if (motion === 'pour') {
      const many = food.length > 30;                   // mince comes in as a rush of small spoonfuls
      spread(food, 0.10, many ? 1.75 : 0.90, 'fall', many ? 0.52 : 0.62);
      if (many) food.forEach((piece) => { piece.spin *= 0.35; piece.twist *= 0.3; piece.hop *= 0.3; piece.lean *= 0.5; });
      byOrder.filter((piece) => piece.role === 'pour')
        .forEach((piece, i) => this.pour(piece, many ? 0.15 : 0.95, 1.00, i ? null : { colour: this.sauce, at: [0.6, 0.4], thick: 1 }));
      const [swirl, drops] = ['drizzle_gravy', 'drizzle_dots'].map((name) => this.pieces.find((piece) => piece.name === name));
      const later = swirl ? 0.55 : 0;
      spread(of('garnish'), 2.0 + later, 2.65 + later, 'flutter', 0.95);
      if (swirl) {
        this.pour(swirl, 1.85, 0.95, { colour: CREAM, thick: 0.30 });
        Object.assign(drops, { kind: 'sprinkle', start: 2.55, time: 0.42 });
      }
      settle = 3.70 + later;
    } else {
      spread(of('side'), 0.05, 0.70, 'fall', 0.55);
      spread(food, heavy ? 0.35 : 0.12, food.length < 4 ? 0.90 : heavy ? 1.25 : motion === 'toss' ? 1.15 : 1.50, 'fall', heavy ? 0.66 : 0.60);
      if (this.spec.key === 'rolls') food.forEach((piece) => { piece.axis.set(0.55, 0.83, 0).normalize(); piece.spin = 4.2 * Math.sign(piece.spin); piece.twist = 0.5; piece.lean *= 0.35; });
      if (this.spec.soft) food.forEach((piece) => { piece.spin *= 0.62; piece.twist *= 0.5; piece.lean *= 0.7; });
      settle = heavy ? 2.35 : 2.45;
      if (motion === 'toss') {
        const depth = (piece) => (piece.centre.x - this.pivot.x) * this.towards.x + (piece.centre.y - this.pivot.y) * this.towards.y;
        food.forEach((piece) => {                      // the flick runs through the wok from the back to the front
          piece.toss = 2.00 + 0.022 * depth(piece) + 0.16 * seeded(piece.seed + 20);
          piece.flight = between(0.52, 0.70, piece.seed + 21);
        });
        spread(of('garnish'), 2.90, 3.35, 'flutter', 0.80);
        settle = 4.20;
      } else {
        spread(of('garnish'), heavy ? 1.65 : 1.75, heavy ? 2.15 : 2.35, 'flutter', 0.90);
        settle = heavy ? 3.05 : 3.20;
      }
    }
    // a piece that lands gives its neighbours a small knock
    const landing = this.pieces.filter((piece) => piece.kind === 'fall');
    for (const piece of landing) {
      piece.kicks = [];
      if (landing.length > 60) continue;
      for (const other of landing) {
        const at = other.start + other.time;
        if (other === piece || at < piece.start + piece.time) continue;
        const dx = piece.centre.x - other.centre.x;
        const dy = piece.centre.y - other.centre.y;
        const distance = Math.hypot(dx, dy);
        const reach = Math.max(other.half.x, other.half.y) + Math.max(piece.half.x, piece.half.y);
        if (distance < reach && distance > 0.01) piece.kicks.push({ at, axis: new THREE.Vector3(-dy / distance, dx / distance, 0), force: 0.075 * (1 - distance / reach) });
      }
    }
    this.times = { settle, end: settle + HANDOVER };
    this.steamAt = settle - 0.9;
  }

  // Gravy: a stream falls for a moment, and the pool spreads from where it lands.
  // Creams and masalas that only coat what is already there have no stream.
  pour(piece, start, time, from) {
    if (!piece) return;
    const colour = from === undefined ? this.sauce?.[piece.name] : from?.colour;
    piece.kind = 'rise';
    piece.start = start + (colour ? 0.14 : 0);
    piece.time = time + 0.20;
    piece.coats = /^(cream|masala|drizzle)/.test(piece.name);
    if (piece.role === 'draw') { piece.start = start + 0.18; piece.time = time; }
    if (!colour) return;
    let stream = this.streams.find((other) => other.start > 1e8);
    if (!stream) { stream = this.makeStream(); this.streams.push(stream); }
    stream.start = start;
    stream.end = start + time;
    stream.draws = piece.role === 'draw' ? { piece, line: piece.line() } : null;
    const u = stream.mesh.material.uniforms;
    u.uSauce.value.set(colour);
    u.uAt.value.set(...(from?.at || [piece.centre.x, piece.centre.y]));
    u.uThick.value = from?.thick || 0.62;
    u.uFloor.value = piece.low.z + piece.extent.z * 0.8;
  }

  // Loose rice grains for a heap: every grain has its own resting place on the finished surface.
  pourGrains(piece) {
    if (this.grains) {
      this.scene.remove(this.grains);
      this.grains = null;
    }
    if (!piece) return;
    const { position, index } = { position: piece.mesh.geometry.attributes.position, index: piece.mesh.geometry.index };
    const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const lean = new THREE.Vector3();
    const faces = [];
    let total = 0;
    for (let i = 0; i < index.count; i += 3) {
      corner.forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)));
      lean.copy(corner[1]).sub(corner[0]).cross(POINT.copy(corner[2]).sub(corner[0]));
      const size = lean.length();
      if (size < 1e-6 || lean.z / size < 0.25 || corner[0].z < piece.low.z + piece.extent.z * 0.30) continue;
      total += size;
      faces.push([i, total]);
    }
    const count = this.stage.phone ? 700 : 1300;
    const spot = new Float32Array(count * 3);
    const lie = new Float32Array(count * 4);
    const chance = new Float32Array(count * 4);
    for (let k = 0; k < count; k++) {
      const pick = seeded(k * 1.31 + 5) * total;
      let low = 0;
      let high = faces.length - 1;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (faces[middle][1] < pick) low = middle + 1;
        else high = middle;
      }
      const at = faces[low][0];
      corner.forEach((v, c) => v.fromBufferAttribute(position, index.getX(at + c)));
      let a = seeded(k * 2.17 + 9);
      let b = seeded(k * 3.71 + 2);
      if (a + b > 1) { a = 1 - a; b = 1 - b; }
      lean.copy(corner[1]).sub(corner[0]).cross(POINT.copy(corner[2]).sub(corner[0])).normalize();
      POINT.copy(corner[0]).addScaledVector(OFFSET.copy(corner[1]).sub(corner[0]), a).addScaledVector(OFFSET.copy(corner[2]).sub(corner[0]), b).addScaledVector(lean, 0.03);
      spot.set([POINT.x, POINT.y, POINT.z], k * 3);
      QA.setFromUnitVectors(Z_AXIS, lean).multiply(QB.setFromAxisAngle(Z_AXIS, seeded(k * 1.9) * 6.28)).multiply(QB.setFromAxisAngle(Y_AXIS, (seeded(k * 4.3) - 0.5) * 0.7));
      lie.set([QA.x, QA.y, QA.z, QA.w], k * 4);
      chance.set([seeded(k * 5.9 + 1), seeded(k * 6.7 + 3), seeded(k * 7.3 + 4), seeded(k * 8.1 + 6)], k * 4);
    }
    const grain = new THREE.SphereGeometry(1, 6, 5).scale(0.085, 0.085, 0.36).rotateY(Math.PI / 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = grain.index;
    geometry.attributes = { position: grain.attributes.position, normal: grain.attributes.normal };
    geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 3));
    geometry.setAttribute('lie', new THREE.InstancedBufferAttribute(lie, 4));
    geometry.setAttribute('chance', new THREE.InstancedBufferAttribute(chance, 4));
    geometry.instanceCount = count;
    const material = new THREE.ShaderMaterial({
      defines: this.pieceMaterial.defines,
      uniforms: {
        ...this.shared,
        uClock: { value: -1 }, uSpan: { value: 1 }, uGrow: { value: new THREE.Vector3(1, 1, 1) },
        uFoot: { value: new THREE.Vector3(piece.centre.x, piece.centre.y, piece.low.z) },
      },
      vertexShader: GLSL.GRAIN_VERTEX, fragmentShader: GLSL.GRAIN_FRAGMENT,
    });
    this.grains = new THREE.Mesh(geometry, material);
    this.grains.frustumCulled = false;
    this.scene.add(this.grains);
  }

  heap(piece, since, share) {
    const wide = 0.34 + 0.66 * share ** 0.6;
    GROW.set(wide, wide, 0.05 + 0.95 * share);
    piece.mesh.matrix.makeScale(GROW.x, GROW.y, GROW.z);
    piece.mesh.matrix.setPosition(piece.centre.x * (1 - GROW.x), piece.centre.y * (1 - GROW.y), piece.low.z * (1 - GROW.z));
    piece.mesh.visible = share > 0.02;
    const u = this.grains.material.uniforms;
    u.uClock.value = since;
    u.uSpan.value = piece.time - 0.30;
    u.uGrow.value.copy(GROW);
    this.grains.visible = since > 0;
  }

  place(piece, t, still) {
    const since = t - piece.start;
    const s = since / piece.time;
    if (s <= 0) {
      piece.mesh.visible = false;
      if (piece.kind === 'heap') this.grains.visible = false;
      return;
    }
    piece.near = ['rise', 'heap'].includes(piece.kind) ? 1 : ramp(0.6, 1.35, s);
    if (piece.kind === 'heap') { this.heap(piece, since, ramp(0.10, 1, s)); return; }
    const after = since - piece.time;
    const landed = s >= 1;

    if (piece.kind === 'hang') {
      // lowered on its hook, spinning, then swinging out
      const down = landed ? 0 : (1 - s) ** 2.4;
      const spin = piece.spin * (landed ? 0.10 * Math.exp(-2.6 * after) * Math.sin(5.2 * after) : (1 - s) ** 1.8);
      const time = this.stage.time;
      const calm = still ? 0 : 1;
      const swing = (landed ? Math.exp(-1.9 * after) * 0.10 * Math.sin(5.6 * after + piece.phase * 0.2) : 0.05 * Math.sin(s * 7 + piece.phase) * (1 - s) ** 0.5)
        + calm * piece.sway * Math.exp(-1.7 * (time - piece.swayAt)) * Math.sin(6.0 * (time - piece.swayAt))
        + calm * 0.006 * Math.sin(time * 0.9 + piece.order * 1.3);
      QA.setFromAxisAngle(Z_AXIS, spin + calm * piece.sway * 1.6 * Math.exp(-1.5 * (time - piece.swayAt)) * Math.sin(4.0 * (time - piece.swayAt)));
      QB.setFromAxisAngle(Y_AXIS, swing);
      QB.multiply(QA);
      const hook = 55 - piece.centre.z;                // it hangs from the rail, so it swings about the top
      OFFSET.set(-Math.sin(swing) * hook, 0, hook * (1 - Math.cos(swing)) + 48 * down);
      const { matrix } = piece.mesh;
      matrix.makeRotationFromQuaternion(QB);
      const e = matrix.elements;
      const { x, y, z } = piece.centre;
      e[12] = x + OFFSET.x - (e[0] * x + e[4] * y + e[8] * z);
      e[13] = y - (e[1] * x + e[5] * y + e[9] * z);
      e[14] = z + OFFSET.z - (e[2] * x + e[6] * y + e[10] * z);
      piece.mesh.visible = true;
      return;
    }

    if (piece.kind === 'rise') {
      piece.home();
      piece.fill = piece.role === 'draw' ? Math.min(1, s) : ramp(0, 1, s);
      if (!piece.coats) piece.mesh.matrix.elements[14] = -1.2 * (1 - piece.fill);
      return;
    }

    if (piece.kind === 'sprinkle') {                   // boondi: a handful, straight down
      const drop = landed ? 0 : 1 - s * s;
      const skip = landed && after < 0.2 ? 0.5 * 4 * (after / 0.2) * (1 - after / 0.2) : 0;
      OFFSET.set(piece.slide.x * 2 * drop, piece.slide.y * 2 * drop, 22 * drop + skip);
      piece.put(OFFSET, QA.identity());
      return;
    }

    if (piece.kind === 'flutter') {                    // leaves and rings swing down like leaves do
      const left = landed ? 0 : 1 - s;
      const swirl = 3.4 * left;
      OFFSET.set(Math.cos(piece.phase + s * 6.5) * swirl, Math.sin(piece.phase + s * 6.5) * swirl, 17 * left).addScaledVector(piece.from, left * 0.45);
      QA.setFromAxisAngle(piece.axis, left * (Math.sin(piece.phase + s * 10) * 1.1 + piece.spin * 0.8));
      QB.setFromAxisAngle(piece.second, left * piece.twist * 1.4);
      piece.put(OFFSET, QA.multiply(QB));
      return;
    }

    if (piece.kind === 'place') {                      // portions are set down, not thrown
      const left = landed ? 0 : 1 - s;
      const rest = landed ? 0.35 * Math.exp(-9 * after) * Math.cos(20 * after) : 1;
      const bounce = landed && after < 0.16 ? 0.55 * 4 * (after / 0.16) * (1 - after / 0.16) : 0;
      OFFSET.set(0, 0, 19 * (1 - Math.min(1, s) ** 2) + bounce).addScaledVector(piece.from, left * 0.55);
      QA.setFromAxisAngle(piece.axis, piece.lean * (landed ? 0.35 * rest : 0.35 + 0.9 * left));
      QB.setFromAxisAngle(Z_AXIS, piece.twist * 0.45 * left);
      piece.put(OFFSET, QA.multiply(QB));
      return;
    }

    // ---- thrown in from beside the lens, tumbling, hitting on an edge, tipping over and settling
    if (!landed) {
      const left = 1 - s;
      OFFSET.copy(piece.slide).addScaledVector(piece.from, left);
      OFFSET.z = piece.height * (1 - s * s);
      QA.setFromAxisAngle(piece.axis, piece.lean + piece.spin * left);
      QB.setFromAxisAngle(piece.second, piece.twist * left);
      piece.put(OFFSET, QA.multiply(QB));
      return;
    }
    let age = after;                                   // since it last came down
    let force = 1;
    if (piece.toss && t > piece.toss) {                // one flick of the wok
      const u = (t - piece.toss) / piece.flight;
      if (u < 1) {
        const arc = 4 * u * (1 - u);
        const turnover = u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
        OFFSET.copy(piece.slide).multiplyScalar(1.6 * arc).addScaledVector(this.towards, 1.6 * arc);
        OFFSET.z = (piece.height * 0.36 - 4.6) * arc;  // 4 to 7 cm, just high enough to turn over
        QA.setFromAxisAngle(piece.axis, 6.28318 * Math.sign(piece.spin) * turnover);
        QB.setFromAxisAngle(piece.second, piece.twist * 0.4 * Math.sin(u * Math.PI));
        piece.put(OFFSET, QA.multiply(QB));
        return;
      }
      age = t - piece.toss - piece.flight;
      force = 0.45;
    }
    const rattle = Math.exp(-8.5 * age) * force;
    if (rattle < 0.004 && !piece.kicks.length) { piece.home(); return; }
    const hop = piece.hop * force;
    const first = age / 0.19;
    const next = (age - 0.19) / 0.12;
    if (force < 1) {                                   // out of the toss it lands where it belongs, already level
      OFFSET.set(0, 0, 0);
      QA.setFromAxisAngle(piece.axis, piece.lean * rattle * Math.sin(19 * age));
    } else {
      OFFSET.copy(piece.slide).multiplyScalar(rattle);
      QA.setFromAxisAngle(piece.axis, piece.lean * rattle * Math.cos(19 * age));
    }
    OFFSET.z = first < 1 ? hop * 4 * first * (1 - first) : next < 1 ? hop * 0.28 * 4 * next * (1 - next) : 0;
    for (const kick of piece.kicks) {
      const ago = t - kick.at;
      if (ago <= 0 || ago > 0.5) continue;
      const knock = kick.force * Math.exp(-9 * ago) * Math.sin(24 * ago);
      QA.multiply(QB.setFromAxisAngle(kick.axis, knock));
      OFFSET.z += Math.abs(knock) * 1.6;
    }
    piece.put(OFFSET, QA, this.spec.soft ? 0.13 * rattle * Math.abs(Math.cos(15 * age)) : 0);
  }

  // the old flavour is flicked up and away before the new one falls
  leave(piece, g) {
    const wait = seeded(piece.seed + 30) * 0.22;
    const s = clamp((g - wait) / (CLEAR - 0.24));
    if (piece.role === 'pour') {
      piece.home();
      piece.fill = 1 - ramp(0.05, 0.5, g);
      if (!piece.coats) piece.mesh.matrix.elements[14] = -1.5 * ramp(0.05, 0.9, g / CLEAR);
      return;
    }
    if (piece.kind === 'heap') {
      this.heap(piece, g < 0.2 ? 9 : -1, 1 - ramp(0.1, 0.9, g / CLEAR));
      return;
    }
    const rise = s * s;
    piece.near = 1 - s;
    OFFSET.set(0, 0, 36 * rise).addScaledVector(piece.from || Z_AXIS, 0.7 * rise);
    QA.setFromAxisAngle(piece.axis || X_AXIS, (piece.spin || 4) * 0.8 * rise);
    QB.setFromAxisAngle(piece.second || Y_AXIS, (piece.twist || 1) * rise);
    piece.put(OFFSET, QA.multiply(QB));
    if (s >= 1) piece.mesh.visible = false;
  }

  pose(t, still = false) {
    const u = this.shared;
    for (const piece of this.pieces) this.place(piece, t, still);
    const handover = ramp(this.times.settle, this.times.end, t);
    u.uPhoto.value = u.uReveal.value = handover;
    if (this.spec.motion === 'hang') {
      const flick = t < 0.12 ? 0 : t < 0.20 ? 0.75 : t < 0.32 ? 0.12 : t < 0.40 ? 0.9 : t < 0.50 ? 0.35 : 1;
      u.uLight.value = Math.max(this.lightLevel, flick);
    }
    for (const stream of this.streams) {
      const s = stream.mesh.material.uniforms;
      s.uHead.value = clamp((t - stream.start) / 0.20);
      s.uTail.value = clamp((t - stream.end) / 0.20);
      stream.mesh.visible = s.uHead.value > 0 && s.uTail.value < 1;
      if (stream.draws) {                              // the thin stream runs along the line it leaves behind
        const { piece, line } = stream.draws;
        const [x, y, z] = line[Math.round(clamp((t - piece.start) / piece.time) * 64)];
        s.uAt.value.set(x, y);
        s.uFloor.value = z;
      }
    }
  }

  // The big light's view of the plate, for shadows.
  aimShadow() {
    const [key] = this.rig.lights;
    const eye = new THREE.OrthographicCamera(-27, 27, 27, -27, 12, 122);
    eye.position.set(...key.at);
    eye.up.set(0, 0, 1);
    eye.lookAt(this.pivot);
    eye.updateMatrixWorld(true);
    eye.layers.set(1);
    this.shadowEye = eye;
    this.shared.uShadowMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(eye.projectionMatrix)
      .multiply(eye.matrixWorldInverse);
  }

  drawShadow() {
    if (!this.shadowEye) return;
    const { renderer, shadows, depthOnly } = this.stage;
    renderer.setScissorTest(false);
    this.scene.overrideMaterial = depthOnly;
    shadows.forEach((target, k) => {
      if (k) this.shadowEye.layers.enable(2);          // first only what falls, then the dish as well
      else this.shadowEye.layers.set(1);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(this.scene, this.shadowEye);
    });
    this.scene.overrideMaterial = null;
    renderer.setRenderTarget(null);
  }

  makeStream() {
    const rings = 90;
    const around = 22;
    const position = new Float32Array((rings + 1) * (around + 1) * 3);
    const index = [];
    for (let i = 0; i <= rings; i++) {
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * Math.PI * 2;
        position.set([Math.cos(a), Math.sin(a), i / rings], (i * (around + 1) + k) * 3);
        if (i < rings && k < around) {
          const at = i * (around + 1) + k;
          index.push(at, at + 1, at + around + 1, at + 1, at + around + 2, at + around + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      uniforms: { ...this.shared, uSauce: { value: new THREE.Color() }, uHead: { value: 0 }, uTail: { value: 0 }, uTop: { value: 34 }, uFloor: { value: 3.4 }, uThick: { value: 1 }, uAt: { value: new THREE.Vector2() } },
      vertexShader: GLSL.STREAM_VERTEX, fragmentShader: GLSL.STREAM_FRAGMENT, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, start: 1e9, end: 1e9 };
  }

  addAtmosphere() {
    const { steam, embers } = this.spec;
    this.air = [];
    if (steam) {
      [0, 1].forEach((layer) => {
        const material = new THREE.ShaderMaterial({
          uniforms: { uAt: { value: new THREE.Vector3(...steam.at) }, uSize: { value: new THREE.Vector2(...steam.size).multiplyScalar(layer ? 1.25 : 1) }, uTime: this.shared.uTime, uAmount: { value: 0 }, uSeed: { value: 3.7 + layer * 11.3 } },
          vertexShader: GLSL.STEAM_VERTEX, fragmentShader: GLSL.STEAM_FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
        mesh.frustumCulled = false;
        mesh.renderOrder = 5;
        this.scene.add(mesh);
        this.air.push({ material, full: steam.amount * (layer ? 0.6 : 1) });
      });
    }
    if (embers) {
      const seeds = new Float32Array(embers.count * 4).map((_, i) => seeded(i * 1.7 + 3));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(embers.count * 3), 3));
      geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
      const material = new THREE.ShaderMaterial({
        uniforms: { uAt: { value: new THREE.Vector3(...embers.at) }, uSpread: { value: new THREE.Vector2(...embers.spread) }, uRise: { value: embers.rise }, uTime: this.shared.uTime, uPixel: this.stage.pixel, uDot: { value: embers.size * 2.2 }, uAmount: { value: 0 } },
        vertexShader: GLSL.EMBER_VERTEX, fragmentShader: GLSL.EMBER_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      points.renderOrder = 6;
      this.scene.add(points);
      this.air.push({ material, full: 0.9, always: this.spec.motion === 'hang' });
    }
  }

  start() {
    if (this.state !== 'idle') return;
    this.state = 'building';
    this.clock = 0;
  }

  rewind() {
    this.state = 'idle';
    this.clock = 0;
    if (this.ready) this.pose(0);
  }

  finish() {
    this.state = 'done';
    this.clock = this.times.end;
    if (this.ready) this.pose(this.clock, true);
  }

  // Clear the plate for another dish without showing the change.
  async restage(id) {
    this.rewind();
    this.coming = null;
    this.look = id;
    if (!this.ready || this.shown === id) return;      // load() will pick the new dish up
    this.hidden = true;
    const parts = await this.fetchLook(id);
    if (this.look !== id) return;
    this.serve(parts);
    this.pose(this.state === 'done' ? this.times.end : 0, this.state === 'done');
    this.hidden = false;
  }

  // A new flavour: the old one is flicked away and the new one falls in its place.
  async setLook(id) {
    if (!this.spec.looks[id] || id === this.look) return;
    this.look = id;
    if (!this.ready) return;                           // load() will pick the new flavour up
    const parts = await this.fetchLook(id);
    if (this.look !== id) return;
    this.hidden = false;
    if (this.stage.still || this.state === 'idle') {
      this.serve(parts);
      this.pose(this.state === 'done' ? this.times.end : 0, this.stage.still);
      return;
    }
    this.coming = parts;
    if (this.state !== 'clearing') {
      this.state = 'clearing';
      this.gone = 0;
    }
  }

  update(dt) {
    const u = this.shared;
    u.uTime.value = this.stage.time;
    if (this.state === 'clearing') {
      this.gone += dt;
      if (this.gone >= CLEAR) {
        this.serve(this.coming);
        this.coming = null;
        this.state = 'building';
        this.clock = 0;
        this.pose(0);
      } else {
        for (const piece of this.pieces) this.leave(piece, this.gone);
        u.uPhoto.value = Math.min(u.uPhoto.value, 1 - ramp(0, 0.10, this.gone));
        u.uReveal.value = Math.min(u.uReveal.value, 1 - ramp(0, 0.26, this.gone));
        this.streams.forEach((stream) => { stream.mesh.visible = false; });
      }
    } else if (this.state === 'building') {
      this.clock = Math.min(this.clock + dt, this.times.end);
      if (this.clock >= this.times.end) this.state = 'done';
      this.pose(this.clock);
    } else if (this.spec.motion === 'hang' && this.state === 'done') {
      this.pose(this.clock);
    }
    this.moving = this.state === 'building' || this.state === 'clearing';
    const warm = this.state === 'done' ? 1 : this.state === 'clearing' ? 1 - this.gone / CLEAR : ramp(this.steamAt || 1.2, this.times.end, this.clock);
    for (const layer of this.air) layer.material.uniforms.uAmount.value = layer.full * (layer.always ? 1 : warm);
    const t = this.stage.time;
    this.openMaterial.uniforms.uPulse.value = 1 + 0.05 * Math.sin(t * 2.3) + 0.035 * Math.sin(t * 5.1 + 1);
    this.shades = this.spec.motion === 'frame' || (this.moving && u.uReveal.value < 1);
  }

  // The part of the studio picture that fills the screen.
  window(viewAspect, zoom, building, phoneBox) {
    const { focus } = this.spec;
    let width = 1;
    let height = 1;
    if (viewAspect > this.aspect) height = this.aspect / viewAspect;
    else width = viewAspect / this.aspect;
    width /= zoom;
    height /= zoom;
    let left;
    let top;
    if (this.portrait) {                               // tall picture: centre the case in the space the words leave free
      const { middle, tall } = this.spec.phone;
      const [from, to] = this.stage.free;
      const goal = Math.max((from + to) / 2, from + tall / height / 2);
      left = (1 - width) / 2;
      top = clamp(middle - goal * height, 0, 1 - height);
    } else {
      if (this.spec.motion === 'hang' && viewAspect < 1.6) {   // squarer screens step back: above the case there is only night
        const room = 1.6 / viewAspect;
        width *= room;
        height *= room;
      }
      const wanted = phoneBox ? 0.5 : 0.5 + (focus[0] - 0.5) * (width < 0.97 / zoom ? 0.8 : 1);
      left = clamp(focus[0] - wanted * width - 0.045 * building, 0, 1 - width);
      top = height > 1 ? 1 - height : clamp(focus[1] * (1 - height), 0, 1 - height);
    }
    return { left, top, width, height };
  }

  // Aim the view: crop the studio frame to the screen, then orbit a few degrees for depth.
  aim(viewAspect, yaw, pitch, phoneBox) {
    const building = this.state === 'building' || this.state === 'idle' ? 1 - ramp(0.4, this.times.end - 0.2, this.clock) : 0;
    const zoom = 1.035 + 0.13 * building * (this.portrait ? 0.3 : 1);
    const { left, top, width, height } = this.window(viewAspect, zoom, building, phoneBox);
    const cx = (left + width / 2) * 2 - 1;
    const cy = 1 - (top + height / 2) * 2;
    CROP.set(1 / width, 0, 0, -cx / width, 0, 1 / height, 0, -cy / height, 0, 0, 1, 0, 0, 0, 0, 1);
    const { camera } = this;
    camera.projectionMatrix.multiplyMatrices(CROP, this.homeProjection);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    RIGHT.setFromMatrixColumn(this.homeWorld, 0);
    ORBIT.makeTranslation(this.pivot.x, this.pivot.y, this.pivot.z)
      .multiply(TURN.makeRotationZ(yaw))
      .multiply(TURN.makeRotationAxis(RIGHT, pitch))
      .multiply(TURN.makeTranslation(-this.pivot.x, -this.pivot.y, -this.pivot.z));
    camera.matrix.multiplyMatrices(ORBIT, this.homeWorld);
    camera.matrixWorldNeedsUpdate = true;
  }
}

// ---------------------------------------------------------------- a photographed dish

// How bright the rim of a photograph is, 0 to 1.
function brightEdge(image) {
  const side = 24;
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0, side, side);
  const { data } = pen.getImageData(0, 0, side, side);
  let sum = 0;
  let count = 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (Math.min(x, y, side - 1 - x, side - 1 - y) > 1) continue;
      const k = (y * side + x) * 4;
      sum += (0.3 * data[k] + 0.59 * data[k + 1] + 0.11 * data[k + 2]) / 255;
      count += 1;
    }
  }
  return ramp(0.45, 0.95, sum / count);
}

// The whole photograph, large beside the words, with its edges fading into the page. The light opens on it
// while the picture draws a little closer.
export class PhotoScene {
  constructor(stage, { file, tiny }) {
    this.stage = stage;
    this.file = file;
    this.tiny = tiny;
    this.state = 'idle';
    this.clock = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      tPhoto: { value: null }, tTiny: { value: null }, uSharp: { value: 0 }, uPlace: { value: new THREE.Vector4(0, 0, 1, 1) }, uScreen: { value: new THREE.Vector2(1, 1) },
      uLight: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uZoom: { value: 1 },
    };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: GLSL.PHOTO_VERTEX, fragmentShader: GLSL.PHOTO_FRAGMENT, depthTest: false, depthWrite: false,
    }));
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  async load() {
    const show = (picture) => {
      this.ratio = picture.image.width / picture.image.height;
      this.glare = brightEdge(picture.image);
      this.ready = true;
    };
    const tiny = this.stage.texture(this.tiny, false, true).then((picture) => {       // a few hundred bytes: a soft version, there almost at once
      this.uniforms.tTiny.value = picture;
      if (!this.sharp) show(picture);
    }).catch(() => {});
    const picture = await this.stage.texture(this.file, false, true);
    await tiny;
    this.uniforms.tPhoto.value = picture;
    this.uniforms.tTiny.value ??= picture;
    this.sharp = true;
    show(picture);
    return this;
  }

  dispose() {
    this.ready = false;
    this.stage.forget(this.file);
    this.stage.forget(this.tiny);
  }

  start() { this.state = 'building'; this.clock = 0; }
  finish() { this.state = 'done'; this.clock = 6; }
  rewind() { this.state = 'idle'; this.clock = 0; }

  update(dt) {
    this.uniforms.uTime.value = this.stage.time;
    if (this.sharp) this.uniforms.uSharp.value = this.stage.still ? 1 : Math.min(1, this.uniforms.uSharp.value + dt * 3);
    if (this.state !== 'building') return;
    this.clock = Math.min(this.clock + dt, 6);
    if (this.clock >= 6) this.state = 'done';
  }

  // Beside the words on a wide screen, below them on a phone. Always the complete picture.
  aim(viewAspect, yaw, pitch, phoneBox) {
    const { width, height } = this.stage.box(this);
    const u = this.uniforms;
    const room = phoneBox ? { x: [0, 1], y: [0.10, 0.99] } : { x: [0.355, 1.0], y: [0.115, 1.0] };
    const wide = (room.x[1] - room.x[0]) * width;
    const tall = (room.y[1] - room.y[0]) * height;
    const fit = Math.min(wide / this.ratio, tall) * 1.06;                 // a little larger than the space: only faded edge is lost
    const half = [(fit * this.ratio) / 2, fit / 2];
    const x = ((room.x[0] + room.x[1]) / 2) * width + yaw * width * 0.10;
    const y = ((room.y[0] + room.y[1]) / 2) * height + pitch * height * 0.10;
    u.uScreen.value.set(width, height);
    u.uPlace.value.set(x, y, half[0], half[1]);
    u.uFade.value = Math.min(half[0], half[1]) * (phoneBox ? 0.33 : 0.36) * (1 + 0.45 * this.glare);      // white backgrounds fade over a longer way
    u.uZoom.value = 1.0 + 0.075 * (1 - (1 - clamp(this.clock / 6)) ** 3);  // the slow push in
    u.uLight.value = ramp(0.02, 1.1, this.clock);
  }
}

// ---------------------------------------------------------------- the stage

export class Stage {
  constructor(canvas, { phone = false } = {}) {
    this.canvas = canvas;
    this.phone = phone;
    this.still = false;                                // true when the visitor prefers no animation
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.cache = new Map();
    this.pixel = { value: 1 };
    this.tone = { value: null };
    this.gains = {};                                   // how bright each piece is in the studio picture
    this.time = 0;
    this.pointer = { x: 0, y: 0, dx: 0, dy: 0 };
    this.free = [0.48, 0.92];                          // on phones: the share of the opening screen without words
    this.slow = 0;
    this.resting = false;                              // phones draw at half rate while nothing moves
    this.loading = 0;                                  // files on their way: frames may stutter, that says nothing about the graphics
    this.quality = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.75);

    const side = phone ? 768 : 1024;
    this.shadows = [0, 1].map(() => {
      const target = new THREE.WebGLRenderTarget(side, side, { depthBuffer: true });
      target.depthTexture = new THREE.DepthTexture(side, side, THREE.UnsignedIntType);
      return target;
    });
    [this.shadowOnSet, this.shadowOnFood] = this.shadows.map((target) => ({ value: target.depthTexture }));
    this.depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.scenes = SCENES.map((spec) => new DishScene(this, spec));
    this.resize();
  }

  keep(address, make) {
    if (!this.cache.has(address)) {
      const promise = make();
      this.loading += 1;
      promise.catch(() => this.cache.delete(address)).finally(() => { this.loading -= 1; });
      this.cache.set(address, promise);
    }
    return this.cache.get(address);
  }

  // urgent: the picture someone is waiting for goes ahead of what is only being prepared
  texture(address, colour = false, urgent = false) {
    return this.keep(address, async () => {
      const image = new Image();
      image.fetchPriority = urgent ? 'high' : this.ahead ? 'low' : 'auto';
      image.src = address;
      await image.decode();
      const texture = new THREE.Texture(image);
      texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;     // finished pictures are shown untouched
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.anisotropy = colour ? 4 : 1;
      texture.needsUpdate = true;
      this.renderer.initTexture(texture);
      return texture;
    });
  }

  forget(address) {
    this.cache.get(address)?.then((texture) => texture.dispose());
    this.cache.delete(address);
  }

  // Scenes for the page a single dish has.
  another(key) {
    return new DishScene(this, SCENES.find((spec) => spec.key === key));
  }

  photograph(file, tiny) {
    return new PhotoScene(this, { file, tiny });
  }

  // Fetch what a 3D dish needs before it is asked for.
  async warm(key, id) {
    await this.film();
    const spec = SCENES.find((entry) => entry.key === key);
    const look = spec.looks[id];
    this.shape(key);
    if (look.shape) this.shape(look.shape);
    this.texture(`${SCENE_FILES}${look.photo}.webp`);
    this.texture(`${SURFACE_FILES}${look.sheet || look.photo}.webp`, true);
    this.texture(`${SURFACE_FILES}${look.relief || look.layout}.relief.webp`);
    this.json(`${SURFACE_FILES}${look.layout}.json`);
  }

  json(address) {
    const priority = this.ahead ? 'low' : 'auto';
    return this.keep(address, () => fetch(address, { priority }).then((response) => response.json()));
  }

  // The film tone of the studio camera, as a table of colours.
  film() {
    return this.keep('tone', async () => {
      const [buffer, gains] = await Promise.all([
        fetch(`${SURFACE_FILES}tone.bin`).then((response) => response.arrayBuffer()),
        fetch(`${SURFACE_FILES}gains.json`).then((response) => response.json()).catch(() => ({})),
      ]);
      const raw = new Uint8Array(buffer);
      this.gains = gains;
      const size = 33;
      const count = size ** 3;
      const data = new Uint8Array(count * 4).fill(255);
      for (let c = 0; c < 3; c++) {                    // stored as the step from the colour next to it
        for (let i = 0; i < count; i++) {
          const beside = i % size ? data[(i - 1) * 4 + c] : (i / size) % size ? data[(i - size) * 4 + c] : 0;
          data[i * 4 + c] = beside + raw[c * count + i];
        }
      }
      const table = new THREE.Data3DTexture(data, size, size, size);
      table.format = THREE.RGBAFormat;
      table.minFilter = table.magFilter = THREE.LinearFilter;
      table.unpackAlignment = 1;
      table.needsUpdate = true;
      this.tone.value = table;
      return table;
    });
  }

  // A file of pieces, see shapes.js for how they are written down.
  shape(name) {
    const priority = this.ahead ? 'low' : 'auto';
    return this.keep(`shape:${name}`, async () => {
      const [manifest, buffer] = await Promise.all([
        fetch(`${SCENE_FILES}${name}.json`, { priority }).then((response) => response.json()),
        fetch(`${SCENE_FILES}${name}.bin`, { priority }).then((response) => response.arrayBuffer()),
      ]);
      const read = shapeReader(buffer, manifest.bits);
      const nodes = manifest.nodes.map((entry) => {
        const { position, index, along } = read(entry);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        if (along) geometry.setAttribute('along', new THREE.BufferAttribute(along, 1));
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        geometry.computeVertexNormals();
        return { entry, geometry };
      });
      return { ...manifest, nodes };
    });
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(this.width, this.height, false);
    this.pixel.value = this.quality;
  }

  setPhone(phone) {
    if (phone === this.phone) return;
    this.phone = phone;
    this.scenes.forEach((scene, index) => {
      if (!scene.spec.phone) return;
      const { state } = scene;
      const fresh = new DishScene(this, scene.spec);
      this.scenes[index] = fresh;
      if (scene.loading) this.prepare(index).then(() => { if (state !== 'idle') fresh.finish(); });
    });
  }

  prepare(index, ahead = false) {
    const scene = this.scenes[index];
    return scene ? this.bring(scene, ahead) : Promise.resolve(null);
  }

  // Load a scene once. ahead: nobody is looking at it yet, so it lets everything else go first.
  bring(scene, ahead = false) {
    if (!scene.loading) {
      this.ahead = ahead;
      scene.loading = scene instanceof PhotoScene ? scene.load() : Promise.all([this.film(), scene.load()]).then(() => scene);
      this.ahead = false;
    }
    return scene.loading;
  }

  // The rectangle a dish is drawn in: the full screen, or the part of a phone below the words (--seam in site.css).
  box(scene) {
    if (this.phone && !scene.portrait) {
      const start = 320 * Math.min(this.width / 390, 1.3);
      const seam = this.width >= 600 ? Math.max(start, this.height * 0.44) : start;
      return { x: 0, y: 0, width: this.width, height: Math.round(this.height - seam) };
    }
    return { x: 0, y: 0, width: this.width, height: this.height };
  }

  // list: [scene, shift] pairs, where shift is how many screens below the top the scene sits while the page slides
  draw(dt, list) {
    this.time += dt;
    this.adapt(dt);
    const p = this.pointer;
    p.dx += (p.x - p.dx) * Math.min(1, dt * 3.2);
    p.dy += (p.y - p.dy) * Math.min(1, dt * 3.2);
    const { renderer } = this;
    const visible = list.filter(([scene, shift]) => scene?.ready && !scene.hidden && Math.abs(shift) < 1);
    for (const [scene] of visible) scene.update(dt);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setClearColor(0x070506, 1);
    renderer.clear();
    for (const [scene, shift] of visible) {
      if (scene.shades) scene.drawShadow();
      renderer.setScissorTest(true);
      const box = this.box(scene);
      const y = box.y - shift * this.height;
      const reach = scene.spec?.motion === 'hang' ? 0.45 : 1;  // the glass case has hard edges, so it turns less
      const yaw = (p.dx * 0.040 + Math.sin(this.time * 0.23) * 0.012) * reach;
      const pitch = -p.dy * 0.018 - shift * 0.11;
      scene.aim(box.width / box.height, yaw, pitch, this.phone && !scene.portrait);
      renderer.setViewport(box.x, y, box.width, box.height);
      const bottom = Math.max(0, y);
      const top = Math.min(this.height, y + box.height);
      if (top <= bottom) continue;
      renderer.setScissor(box.x, bottom, box.width, top - bottom);
      renderer.render(scene.scene, scene.camera);
    }
  }

  // position is the fractional section index while the page slides
  frame(dt, position) {
    this.draw(dt, this.scenes.map((scene, index) => [scene, index - position]));
  }

  // A slower computer gets a slightly coarser picture instead of a stuttering one.
  adapt(dt) {
    const least = this.phone ? 1.25 : 1;
    if (this.loading || this.resting || !dt || this.quality <= least) { this.slow = 0; return; }
    this.slow = this.slow * 0.96 + (dt > 0.026 ? 1 : 0) * 0.04;
    if (this.slow < 0.72) return;
    this.quality = Math.max(least, this.quality - 0.25);
    this.slow = 0;
    this.resize();
  }

  // Which hanging skewer is under the pointer?
  hit(clientX, clientY) {
    const [scene] = this.scenes;
    if (!scene.ready || scene.state !== 'done') return null;
    const box = this.box(scene);
    let best = null;
    for (const piece of scene.pieces) {
      if (piece.group !== 'front') continue;
      const corner = (z) => {
        POINT.set(piece.centre.x, piece.centre.y, z).project(scene.camera);
        return [box.x + (POINT.x * 0.5 + 0.5) * box.width, this.height - box.y - box.height + (0.5 - POINT.y * 0.5) * box.height];
      };
      const [x, top] = corner(46);
      const [, bottom] = corner(12);
      const reach = (box.width / 1440) * (scene.portrait ? 62 : 26);
      const distance = Math.abs(clientX - x);
      if (distance < reach && clientY > top - 10 && clientY < bottom + 10 && (!best || distance < best.distance)) best = { node: piece, distance, x, top, bottom };
    }
    return best;
  }

  nudge(piece, strength = 0.12) {
    piece.sway = strength;
    piece.swayAt = this.time;
  }
}

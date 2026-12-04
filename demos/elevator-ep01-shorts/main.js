// 3D 쇼츠 EP01 — 엘리베이터 눈치게임, short-form 3-band layout: title band / 1:1 3D viewport / talking-icon + subtitle band.
// Rebuilt from original.html with the jelly cast.
// Every frame is a pure function of t (window.renderAt), so the harness can render it frame by frame.
//
// Motion rules this file follows (project rules):
//  1. Contact is never placed by hand-typed coordinates: the piston aims with lookAt() at the button's
//     getWorldPosition() and extends exactly distanceTo() so its ball tip touches the button face.
//  2. On impact: the button is pushed in along its own normal by the tip's real penetration, springs back
//     with easeOutBack, the rig + Orange recoil backwards with easeOutBack, the camera shakes.
//  3. No linear character motion: every move goes through anticEase (small counter-move, then easeOutBack)
//     and bodies squash & stretch on starts, landings and hits.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920, FPS = 30;
const VW = 1080, VH = 1080; // the 3D scene only renders into the centre 1:1 square (56% of the frame)
const cues = await (await fetch('cues.json')).json();
const T = cues.T;
const DUR = cues.duration;
window.DEMO = { width: W, height: H, fps: FPS, duration: DUR, motionBlur: { samples: 1, shutter: 0.5 } };

// ---------- easing helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOutCubic = (x) => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const easeInOutCubic = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeInCubic = (x) => { x = clamp(x); return x * x * x; };
const easeOutBack = (x, s = 1.70158) => { x = clamp(x); const c3 = s + 1; return 1 + c3 * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
const prog = (t, t0, d) => clamp((t - t0) / d);
// anticipation: a small move the other way (eased), then the real move with an elastic overshoot.
function anticEase(x, a = 0.14, split = 0.3, s = 1.9) {
  x = clamp(x);
  if (x <= 0) return 0;
  if (x < split) return -a * Math.sin((x / split) * Math.PI * 0.5);
  return lerp(-a, 1, easeOutBack((x - split) / (1 - split), s));
}
const anticAt = (t, t0, d, a, split, s) => anticEase((t - t0) / d, a, split, s);
// one-shot bump 0→1→0 (sin), and a damped jelly wobble after an event
const bump = (t, t0, d) => { const x = (t - t0) / d; return x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0; };
const wobble = (t, t0, freq = 4.5, decay = 5) => { const dt = t - t0; return dt > 0 ? Math.exp(-decay * dt) * Math.sin(2 * Math.PI * freq * dt) : 0; };
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(20261204);
const R = (a, b) => a + (b - a) * rnd();

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(VW, VH, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf3eee6);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const camera = new THREE.PerspectiveCamera(44, VW / VH, 0.05, 60);

// ---------- procedural textures ----------
function canvasTex(size, draw, { srgb = true, repeat = [1, 1] } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
function speckle(g, s, n, col, a0, a1, r0 = 0.5, r1 = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${R(a0, a1)})`; g.beginPath(); g.arc(R(0, s), R(0, s), R(r0, r1), 0, 7); g.fill(); }
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const knit = canvasTex(256, (g, S) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(0.5, '#b0b0b0'); gr.addColorStop(1, '#5a5a5a'); g.fillStyle = gr; g.fillRect(x, 0, 8, S); }
  speckle(g, S, 1500, '0,0,0', 0.05, 0.15, 0.5, 1.5);
}, { srgb: false, repeat: [6, 3] });
// ---------- jelly characters ----------
function jellyMat(hex, att = 0.28) {
  return new THREE.MeshPhysicalMaterial({
    color: hex, transmission: 0.82, thickness: 0.35, roughness: 0.1, ior: 1.42,
    attenuationColor: new THREE.Color(hex), attenuationDistance: att,
    clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 1, envMapIntensity: 0.75,
  });
}
const black = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
const mouthMat = new THREE.MeshStandardMaterial({ color: 0x2a0d10, roughness: 0.5 });
const HEAD_R = 0.215, HEAD_S = new THREE.Vector3(1.06, 0.96, 1.0), HEAD_Y = 0.165;
function onHead(x, dy, lift = 0) {
  const rx = HEAD_R * HEAD_S.x, ry = HEAD_R * HEAD_S.y, rz = HEAD_R * HEAD_S.z;
  const z = rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (dy / ry) ** 2));
  return new THREE.Vector3(x, HEAD_Y + dy, z + lift);
}
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }

const bodyGeo = (() => {
  const pts = [[0.0, 0.16], [0.1, 0.165], [0.145, 0.195], [0.165, 0.26], [0.165, 0.33], [0.152, 0.4], [0.122, 0.455], [0.08, 0.49], [0.0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(pts);
  return new THREE.LatheGeometry(curve.getPoints(40).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 48);
})();

function makeJelly(hex, { att } = {}) {
  const mat = jellyMat(hex, att);
  const root = new THREE.Group(); // ground position + yaw
  const bob = new THREE.Group(); root.add(bob); // jump / squash
  const C = { root, bob, mat };
  for (const s of [-1, 1]) {
    mesh(new THREE.CapsuleGeometry(0.075, 0.1, 8, 20), mat, bob, s * 0.085, 0.15, 0);
    const foot = mesh(new THREE.SphereGeometry(0.088, 24, 16), mat, bob, s * 0.088, 0.06, 0.022); foot.scale.set(1, 0.72, 1.18);
  }
  C.body = mesh(bodyGeo, mat, bob);
  C.arms = {};
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.148, 0.43, 0); bob.add(pivot);
    const arm = mesh(new THREE.CapsuleGeometry(0.055, 0.12, 8, 20), mat, pivot, 0, -0.1, 0);
    const hand = new THREE.Group(); hand.position.set(0, -0.2, 0.0); pivot.add(hand);
    pivot.userData = { s, arm };
    C.arms[s < 0 ? 'R' : 'L'] = { pivot, hand, s }; // character's right is -x (it faces +z)
  }
  const head = new THREE.Group(); head.position.set(0, 0.49, 0); bob.add(head); C.head = head;
  const skull = mesh(new THREE.SphereGeometry(HEAD_R, 48, 32), mat, head, 0, HEAD_Y, 0); skull.scale.copy(HEAD_S);
  C.eyes = [];
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.024, 20, 14), black, head); e.position.copy(onHead(s * 0.072, 0.005, -0.006)); e.scale.set(0.82, 1.18, 0.55); e.castShadow = false; C.eyes.push(e);
  }
  const smile = mesh(new THREE.TorusGeometry(0.026, 0.0055, 8, 24, Math.PI), black, head); smile.position.copy(onHead(0, -0.05, -0.004)); smile.rotation.z = Math.PI; smile.castShadow = false;
  const mouth = mesh(new THREE.SphereGeometry(0.03, 20, 14), mouthMat, head); mouth.position.copy(onHead(0, -0.058, -0.012)); mouth.scale.set(1, 0.6, 0.45); mouth.castShadow = false;
  C.smile = smile; C.mouth = mouth;
  return C;
}

// orange — hard hat
const orange = makeJelly(0xff8a12, { att: 0.32 });
{
  const hat = new THREE.MeshPhysicalMaterial({ color: 0xffa400, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 0.5 });
  const g = new THREE.Group(); g.position.set(0, HEAD_Y + 0.045, -0.005); g.rotation.x = -0.08; orange.head.add(g);
  const dome = mesh(new THREE.SphereGeometry(0.232, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), hat, g); dome.scale.set(1.06, 0.92, 1.04);
  const brim = mesh(new THREE.CylinderGeometry(0.262, 0.262, 0.018, 48), hat, g, 0, 0.0, 0.03); brim.scale.set(1, 1, 1.1);
  const ridge = mesh(new THREE.TorusGeometry(0.2, 0.017, 10, 40, Math.PI), hat, g, 0, 0.0, 0); ridge.rotation.y = Math.PI / 2; ridge.scale.set(1.05, 1.0, 1.05);
  const band = mesh(new THREE.TorusGeometry(0.248, 0.012, 8, 48), hat, g, 0, 0.02, 0.005); band.rotation.x = Math.PI / 2; band.scale.set(1.04, 1.04, 1);
}
// teal — round glasses + iced coffee
const teal = makeJelly(0x2fd8c8, { att: 0.3 });
{
  const g = new THREE.Group(); teal.head.add(g);
  // lenses centred exactly on the eyes, each tilted to the head's surface normal there so the rims hug the face
  for (const s of [-1, 1]) {
    const ex = s * 0.072, ey = 0.005;
    const p = onHead(ex, ey, 0.014);
    const ring = mesh(new THREE.TorusGeometry(0.05, 0.008, 12, 40), black, g, p.x, p.y, p.z);
    ring.rotation.set(-Math.asin(ey / (HEAD_R * HEAD_S.y)), Math.asin(ex / (HEAD_R * HEAD_S.x)), 0, 'YXZ');
    ring.castShadow = false;
  }
  const br = onHead(0, 0.018, 0.02);
  const bridge = mesh(new THREE.TorusGeometry(0.022, 0.007, 8, 20, Math.PI), black, g, br.x, br.y, br.z);
  // cup in its right hand (−x)
  const hand = teal.arms.R.hand;
  const cup = new THREE.Group(); cup.position.set(-0.005, -0.015, 0.075); hand.add(cup); teal.cup = cup;
  const clear = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.04, clearcoat: 1, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
  const coffee = new THREE.MeshPhysicalMaterial({ color: 0x2b1408, roughness: 0.15, clearcoat: 1, transmission: 0.25, thickness: 0.1 });
  const ice = new THREE.MeshPhysicalMaterial({ color: 0xe9f2ff, roughness: 0.05, transmission: 0.7, thickness: 0.03, transparent: true, opacity: 0.85 });
  mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.12, 32), coffee, cup, 0, 0.055, 0);
  for (let i = 0; i < 4; i++) { const c = mesh(new THREE.BoxGeometry(0.032, 0.032, 0.032), ice, cup, R(-0.022, 0.022), 0.1 + R(-0.015, 0.01), R(-0.02, 0.02)); c.rotation.set(R(0, 1), R(0, 1), R(0, 1)); }
  const shell = mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.15, 36, 1, true), clear, cup, 0, 0.07, 0); shell.castShadow = false;
  mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.012, 36), clear, cup, 0, 0.148, 0).castShadow = false;
  const dome = mesh(new THREE.SphereGeometry(0.058, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), clear, cup, 0, 0.152, 0); dome.scale.y = 0.35; dome.castShadow = false;
  const straw = mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.24, 10), black, cup, 0.012, 0.19, 0); straw.rotation.z = -0.18;
  teal.straw = straw; teal.strawLen = 0.24;
}
// purple — bunny ears + hoodie
const purple = makeJelly(0xb57cff, { att: 0.26 });
{
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.085, HEAD_Y + 0.17, -0.01); purple.head.add(piv);
    const ear = mesh(new THREE.CapsuleGeometry(0.046, 0.15, 8, 20), purple.mat, piv, 0, 0.11, 0); ear.scale.set(1, 1, 0.8);
    piv.rotation.z = -s * 0.12; (purple.ears ||= []).push(piv);
  }
  const fab = new THREE.MeshPhysicalMaterial({ color: 0x9c84de, roughness: 0.95, bumpMap: knit, bumpScale: 0.4, sheen: 0.25, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.6 });
  const pts = [[0.168, 0.2], [0.185, 0.24], [0.188, 0.33], [0.176, 0.41], [0.15, 0.46], [0.11, 0.495]].map(([x, y]) => new THREE.Vector2(x, y));
  const hood = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(24), 48);
  const fab2 = fab.clone(); fab2.side = THREE.DoubleSide;
  mesh(hood, fab2, purple.bob);
  const hem = mesh(new THREE.TorusGeometry(0.172, 0.026, 12, 48), fab, purple.bob, 0, 0.21, 0); hem.rotation.x = Math.PI / 2; hem.scale.set(1, 1, 0.9);
  const collar = mesh(new THREE.TorusGeometry(0.12, 0.05, 14, 40), fab, purple.bob, 0, 0.5, -0.02); collar.rotation.x = Math.PI / 2 - 0.25; collar.scale.set(1.05, 1.0, 1.0);
  const hoodBack = mesh(new THREE.SphereGeometry(0.12, 24, 16), fab, purple.bob, 0, 0.5, -0.12); hoodBack.scale.set(1.25, 0.75, 0.7);
  for (const s of [-1, 1]) {
    const str = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xece6fa, roughness: 0.8 }), purple.bob, s * 0.035, 0.43, 0.165); str.rotation.x = 0.25;
    mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8), new THREE.MeshStandardMaterial({ color: 0xd7cdf2, roughness: 0.5 }), purple.bob, s * 0.035, 0.375, 0.178);
  }
  const pocket = mesh(new THREE.BoxGeometry(0.2, 0.08, 0.02), fab, purple.bob, 0, 0.27, 0.178); pocket.rotation.x = -0.12;
  for (const k of ['L', 'R']) {
    const p = purple.arms[k].pivot;
    mesh(new THREE.CapsuleGeometry(0.068, 0.09, 8, 20), fab, p, 0, -0.07, 0);
    const cuff = mesh(new THREE.TorusGeometry(0.056, 0.02, 10, 28), fab, p, 0, -0.145, 0); cuff.rotation.x = Math.PI / 2;
  }
}


// ---------- elevator cabin + corridor ----------
const CAB = { x: 0.85, zb: -0.75, zf: 0.55, h: 2.15 };
const DOOR = { w: 0.86, h: 1.5 };
function box(w, h, d, mat, x, y, z, parent = scene, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const tiles = (a, b, n, rep) => canvasTex(512, (g, S) => {
  const s = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s); }
  speckle(g, S, 8000, '230,225,215', 0.04, 0.14, 0.4, 1.6);
  speckle(g, S, 5000, '10,10,10', 0.05, 0.18, 0.4, 1.4);
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, S); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(S, i * s); g.stroke(); }
}, { repeat: rep });
const brushed = canvasTex(512, (g, S) => {
  g.fillStyle = '#8e959c'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '40,40,45'},${R(0.03, 0.1)})`; g.fillRect(R(0, S), 0, R(0.5, 2), S); }
});
const MAT = {
  floor: new THREE.MeshStandardMaterial({ map: tiles('#c9ced4', '#e4e7ea', 4, [1.5, 1.2]), roughness: 0.55, metalness: 0.0 }),
  hallFloor: new THREE.MeshStandardMaterial({ map: tiles('#bdb6aa', '#d6d0c5', 4, [1, 4]), roughness: 0.4 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.5, metalness: 0.15, flatShading: true }), // bright, simple low-poly walls
  door: new THREE.MeshStandardMaterial({ color: 0xc9d3de, roughness: 0.4, metalness: 0.3 }),
  trim: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.22, metalness: 0.95 }),
  ceil: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.8 }),
  lightPanel: new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xfff1da, emissiveIntensity: 1.6 }),
  hallLight: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeef6ff, emissiveIntensity: 1.4 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe9e4dc, roughness: 0.9 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.5, metalness: 0.6 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.4, metalness: 0.3 }),
  exit: new THREE.MeshStandardMaterial({ color: 0x1fbf5a, emissive: 0x1fbf5a, emissiveIntensity: 1.2 }),
};
const doors = [];
{
  const fw = CAB.x * 2, fd = CAB.zf - CAB.zb;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), MAT.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (CAB.zf + CAB.zb) / 2); floor.receiveShadow = true; scene.add(floor);
  // back wall with the door opening
  const side = (fw - DOOR.w) / 2;
  for (const s of [-1, 1]) box(side, CAB.h, 0.04, MAT.steel, s * (DOOR.w / 2 + side / 2), CAB.h / 2, CAB.zb - 0.02);
  box(DOOR.w, CAB.h - DOOR.h, 0.04, MAT.steel, 0, DOOR.h + (CAB.h - DOOR.h) / 2, CAB.zb - 0.02);
  for (const s of [-1, 1]) box(0.03, DOOR.h, 0.05, MAT.trim, s * (DOOR.w / 2 + 0.015), DOOR.h / 2, CAB.zb);
  box(DOOR.w + 0.06, 0.03, 0.05, MAT.trim, 0, DOOR.h + 0.015, CAB.zb);
  box(DOOR.w, 0.012, 0.1, MAT.trim, 0, 0.006, CAB.zb - 0.03, scene, false); // sill
  // two door leaves, parked behind the wall (they slide in the doors-jam beat)
  for (const s of [-1, 1]) {
    const d = box(DOOR.w / 2, DOOR.h, 0.025, MAT.door, 0, DOOR.h / 2, CAB.zb - 0.07);
    d.userData.s = s; doors.push(d);
  }
  // side walls: steel, with kick plates
  for (const s of [-1]) { // diorama: the right wall is cut away for the quarter view
    box(0.04, CAB.h, fd, MAT.steel, s * (CAB.x + 0.02), CAB.h / 2, (CAB.zf + CAB.zb) / 2);
    box(0.02, 0.12, fd, MAT.dark, s * (CAB.x - 0.004), 0.06, (CAB.zf + CAB.zb) / 2, scene, false);
  }
  // cut-away front frame
  const FW = 4.5, FH = 5;
  void FW; void FH;
  // base plinth under the diorama (catches the drop shadow)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.18 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; scene.add(ground);
  box(fw + 0.1, 0.08, fd + 0.1, MAT.trim, 0, -0.04, (CAB.zf + CAB.zb) / 2, scene, false);
  // corridor behind the doors (where the colleague comes running from)
  const HZ0 = CAB.zb - 0.1, HZ1 = -8.0, HL = HZ0 - HZ1, HW = 1.9, HH = 2.0;
  const hf = new THREE.Mesh(new THREE.PlaneGeometry(HW, HL), MAT.hallFloor);
  hf.rotation.x = -Math.PI / 2; hf.position.set(0, 0, (HZ0 + HZ1) / 2); hf.receiveShadow = true; scene.add(hf);
  for (const s of [-1, 1]) {
    box(0.05, HH, HL, MAT.plaster, s * HW / 2, HH / 2, (HZ0 + HZ1) / 2, scene, false);
    for (let z = HZ0 - 1.2; z > HZ1 + 0.5; z -= 1.9) box(0.03, 1.2, 0.6, MAT.frame, s * (HW / 2 - 0.03), 0.6, z, scene, false); // office doors
  }
  box(HW, 0.05, HL, MAT.plaster, 0, HH, (HZ0 + HZ1) / 2, scene, false);
  for (let z = HZ0 - 0.6; z > HZ1; z -= 1.3) box(0.5, 0.02, 0.18, MAT.hallLight, 0, HH - 0.02, z, scene, false);
  box(HW, HH, 0.05, MAT.plaster, 0, HH / 2, HZ1, scene, false);
  box(0.42, 0.16, 0.02, MAT.exit, 0, 1.7, HZ1 + 0.04, scene, false);
}
// lights (original: warm key + cyan accent point light)
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a4, 1.35));
const key = new THREE.DirectionalLight(0xfff4e6, 2.6);
key.position.set(1.6, 4.5, 2.6); key.target.position.set(0, 0.3, -0.25);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.0, right: 2.0, top: 2.2, bottom: -2.0, near: 1, far: 10 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 4;
scene.add(key, key.target);
const fillL = new THREE.DirectionalLight(0xffe6ef, 0.5); fillL.position.set(3, 1.5, 3); scene.add(fillL);
const cyan = new THREE.PointLight(0x00d2d3, 0.6, 3, 1.5); cyan.position.set(0.6, 1.3, 0.4); scene.add(cyan);
const hallLamp = new THREE.PointLight(0xeef4ff, 2.0, 9, 1.2); hallLamp.position.set(0, 1.8, -3.5); scene.add(hallLamp);
const warnLight = new THREE.PointLight(0xff3838, 0, 1.6, 2); scene.add(warnLight);

// ---------- button panel (left wall, as in the original) ----------
const panelPivot = new THREE.Group(); // hinge at the top edge: the panel swings loose when it breaks
const PANEL_POS = new THREE.Vector3(-CAB.x + 0.012, 1.0, -0.25), PANEL_H = 0.62;
panelPivot.position.copy(PANEL_POS).add(new THREE.Vector3(0, PANEL_H / 2, 0.12)); panelPivot.rotation.y = Math.PI / 2; scene.add(panelPivot); // top-front corner screw
const swing = new THREE.Group(); panelPivot.add(swing);
const panel = new THREE.Group(); panel.position.set(0.12, -PANEL_H / 2, 0); swing.add(panel);
const HANG = Math.atan2(0.12, PANEL_H / 2); // swing angle that puts the centre of mass under the screw // local +z = into the cabin (world +x)
box(0.24, PANEL_H, 0.014, MAT.trim, 0, 0, 0, panel, true);
box(0.22, PANEL_H - 0.02, 0.004, MAT.steel, 0, 0, 0.008, panel, false);
const holeMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
box(0.22, PANEL_H - 0.02, 0.004, holeMat, -CAB.x + 0.003, PANEL_POS.y, PANEL_POS.z, scene, false).rotation.y = Math.PI / 2; // wall cavity behind the panel
const BTN_REST_Z = 0.009;
const labelTex = (txt, bg = '#26282c') => canvasTex(128, (g, S) => {
  g.fillStyle = bg; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${txt.length > 1 ? 48 : 64}px "DejaVu Sans", sans-serif`; g.fillText(txt, S / 2, S / 2 + 4);
});
const buttons = {};
function makeButton(name, label, lx, ly, r = 0.026, red = false) {
  const h = 0.016;
  const g = new THREE.Group(); g.position.set(lx, ly, BTN_REST_Z); panel.add(g);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xbfc3c8, metalness: 0.9, roughness: 0.25, emissive: red ? 0xff4757 : 0xffa21a, emissiveIntensity: red ? 0.4 : 0 });
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(r + 0.004, 0.004, 8, 32), ringMat); bezel.position.set(lx, ly, 0.009); panel.add(bezel);
  const capMat = red ? new THREE.MeshStandardMaterial({ color: 0xff4757, emissive: 0xff4757, emissiveIntensity: 0.4, roughness: 0.3 }) : MAT.trim; // original close button: red neon
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), capMat);
  cap.rotation.x = Math.PI / 2; cap.position.z = h / 2; cap.castShadow = true; g.add(cap);
  const lt = labelTex(label, red ? '#c62833' : '#26282c');
  const lm = new THREE.MeshStandardMaterial({ map: lt, emissive: red ? 0xff8a8a : 0xffb347, emissiveMap: lt, emissiveIntensity: red ? 0.5 : 0, roughness: 0.4 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 32), lm); face.position.z = h + 0.0006; g.add(face);
  buttons[name] = { g, lm, ringMat, capMat, r, h };
  return g;
}
for (let f = 1; f <= 6; f++) { const row = Math.floor((f - 1) / 2), col = (f - 1) % 2; makeButton(String(f), String(f), col ? 0.05 : -0.05, -0.02 + row * 0.075); }
makeButton('open', '◀▶', -0.05, -0.13);
makeButton('close', '▶◀', 0.05, -0.13, 0.032, true);
const TARGET = buttons.close;
const laserDot = new THREE.Mesh(new THREE.CircleGeometry(0.007, 16), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0 }));
laserDot.position.z = TARGET.h + 0.0012; TARGET.g.add(laserDot);
// floor display
const dispCanvas = document.createElement('canvas'); dispCanvas.width = 256; dispCanvas.height = 128;
const dispTex = new THREE.CanvasTexture(dispCanvas); dispTex.colorSpace = THREE.SRGBColorSpace;
let dispLast = '';
function drawDisplay(txt, col = '#ff5a2a') {
  if (txt + col === dispLast) return; dispLast = txt + col;
  const g = dispCanvas.getContext('2d');
  g.fillStyle = '#120806'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${txt.length > 2 ? 64 : 92}px "DejaVu Sans Mono", monospace`; g.fillText(txt, 128, 70);
  dispTex.needsUpdate = true;
}
drawDisplay('1');
box(0.2, 0.11, 0.01, MAT.dark, 0, 0.24, 0.006, panel, false);
const dispMat = new THREE.MeshStandardMaterial({ map: dispTex, emissive: 0xffffff, emissiveMap: dispTex, emissiveIntensity: 0.9, roughness: 0.3 });
const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), dispMat); disp.position.set(0, 0.24, 0.0115); panel.add(disp);
scene.updateMatrixWorld(true);

// world-space face of a button, measured from the mesh itself (rule 1)
const _n = new THREE.Vector3();
function buttonFace(b, out = new THREE.Vector3()) {
  const z = b.g.position.z; b.g.position.z = BTN_REST_Z; b.g.updateWorldMatrix(true, false);
  b.g.getWorldPosition(out); b.g.getWorldDirection(_n); // group +z = button normal, pointing into the cabin
  out.addScaledVector(_n, b.h);
  b.g.position.z = z; b.g.updateWorldMatrix(true, false);
  return { p: out, n: _n.clone() };
}

// ---------- cast ----------
// Orange = 안전모 실험체 (pilots the piston), Teal = 민트 (안경 + 아아), Purple = the colleague running down the corridor.
const CHARS = { orange, teal, purple };
const HOME = {
  orange: { x: -0.38, z: 0.08, yaw: -0.3, ph: 0.0, blink: [1.1, 3.9, 9.2, 11.6, 15.1] },
  teal: { x: 0.4, z: -0.22, yaw: -0.25, ph: 1.7, blink: [0.9, 4.6, 8.9, 12.2, 15.8] },
  purple: { x: -0.26, z: -7.4, yaw: 0, ph: 3.1, blink: [5.0, 10.0, 14.4] },
};
const BODY_R = 0.17;
const DOOR_STOP_Z = CAB.zb - 0.42; // where Purple brakes, just outside the doors
for (const [k, c] of Object.entries(CHARS)) { const h = HOME[k]; c.root.position.set(h.x, 0, h.z); c.root.rotation.y = h.yaw; scene.add(c.root); }
const sweatMat = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, transmission: 0.6, thickness: 0.02, roughness: 0.05, clearcoat: 1 });
for (const c of Object.values(CHARS)) {
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), sweatMat); d.scale.set(0.8, 1.25, 0.6);
  const p = onHead(-0.16, 0.09, 0.02); d.position.copy(p); d.visible = false; c.head.add(d); c.sweat = d; c.sweat0 = p.clone();
}
// dizzy stars over Orange after the crash
const stars = new THREE.Group(); orange.head.add(stars); stars.position.y = HEAD_Y + 0.33;
for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffb300, emissiveIntensity: 0.8 })); stars.add(s); }

// ---------- 초고압 듀얼 유압 닫힘 피스톤 (strapped to Orange's right arm) ----------
const RIGM = {
  body: new THREE.MeshStandardMaterial({ color: 0x718093, metalness: 0.85, roughness: 0.2 }),   // original piston base
  rod: new THREE.MeshStandardMaterial({ color: 0xf5f6fa, metalness: 0.95, roughness: 0.1 }),    // original piston rod
  band: new THREE.MeshStandardMaterial({ color: 0xffb142, roughness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.5, metalness: 0.6 }),
  led: new THREE.MeshStandardMaterial({ color: 0xff3838, emissive: 0xff3838, emissiveIntensity: 0.2 }), // original warning LED
  tip: new THREE.MeshPhysicalMaterial({ color: 0x2b2d31, roughness: 0.6, clearcoat: 0.2 }),
  laser: new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0, depthWrite: false }),
};
const BARREL_FRONT = 0.13, BALL_R = 0.022;
const rig = new THREE.Group(); scene.add(rig);
const turret = new THREE.Group(); rig.add(turret);
const cylZ = (r, len, mat, z, x = 0, y = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); m.castShadow = true; turret.add(m); return m; };
cylZ(0.05, 0.24, RIGM.body, 0.01);
cylZ(0.022, 0.2, RIGM.body, 0.0, 0.062, 0.0);   // second ("dual") cylinder
cylZ(0.053, 0.03, RIGM.band, 0.06); cylZ(0.053, 0.02, RIGM.dark, -0.1); cylZ(0.056, 0.02, RIGM.dark, BARREL_FRONT - 0.01);
const strap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 24), RIGM.dark); strap.position.z = -0.04; turret.add(strap);
const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10), RIGM.led); led.position.set(0, 0.06, -0.03); turret.add(led);
const unitRod = (r, mat) => { const g = new THREE.CylinderGeometry(r, r, 1, 20); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.castShadow = true; turret.add(m); return m; };
const rod1 = unitRod(0.028, RIGM.rod), rod2 = unitRod(0.017, RIGM.rod);
const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), RIGM.tip); ball.castShadow = true; turret.add(ball);
const laser = (() => { const g = new THREE.CylinderGeometry(0.0018, 0.0018, 1, 6); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, RIGM.laser); scene.add(m); return m; })(); // world space: ball → button face centre
function setExtension(e) {
  const len = Math.max(0.001, e);
  rod1.position.z = BARREL_FRONT - 0.02; rod1.scale.z = len * 0.55 + 0.02;
  rod2.position.z = BARREL_FRONT - 0.02 + len * 0.45; rod2.scale.z = len * 0.55 + 0.02;
  ball.position.z = BARREL_FRONT + e;
  rod1.visible = rod2.visible = e > 0.002;
}

// ---------- particles (deterministic ballistic) ----------
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffa801 }); // original particle colour
const chipMats = [new THREE.MeshStandardMaterial({ color: 0xdcdde1, metalness: 0.8, roughness: 0.25 }), new THREE.MeshStandardMaterial({ color: 0x555a60, metalness: 0.6, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0xff4757, emissive: 0xff4757, emissiveIntensity: 0.3 })];
const sparks = [], chips = [];
for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(R(0.006, 0.012)), sparkMat); m.visible = false; scene.add(m); sparks.push({ m, v: new THREE.Vector3(R(0.6, 2.2), R(0.4, 2.0), R(-1.2, 1.2)), life: R(0.35, 0.7) }); }
for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(R(0.008, 0.018)), chipMats[i % 3]); m.castShadow = true; m.visible = false; scene.add(m); chips.push({ m, v: new THREE.Vector3(R(0.2, 1.1), R(-0.2, 0.9), R(-0.6, 0.6)), spin: R(4, 14), y0: R(-0.25, 0.3) }); }
function ballistic(p0, v, dt, floorY = 0.01) {
  const g = -4.5;
  let x = p0.x + v.x * dt, z = p0.z + v.z * dt, y = p0.y + v.y * dt + 0.5 * g * dt * dt;
  if (y < floorY) { // one damped bounce, then rest
    const tc = (-v.y - Math.sqrt(Math.max(0, v.y * v.y - 2 * g * (p0.y - floorY)))) / g;
    const vyc = -(v.y + g * tc) * 0.35, d2 = dt - tc;
    x = p0.x + v.x * (tc + d2 * 0.4); z = p0.z + v.z * (tc + d2 * 0.4);
    y = Math.max(floorY, floorY + vyc * d2 + 0.5 * g * d2 * d2);
  }
  return new THREE.Vector3(clamp(x, -CAB.x + 0.02, CAB.x - 0.02), y, clamp(z, CAB.zb + 0.02, CAB.zf - 0.02));
}

// ---------- head-look tracks (all with anticipation) ----------
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function headWorld(c, out = new THREE.Vector3()) { c.head.updateWorldMatrix(true, false); return c.head.localToWorld(out.set(0, HEAD_Y, 0)); }
function aimHead(c, target) {
  const from = _a.copy(c.root.position).add(new THREE.Vector3(0, 0.66 * c.bob.scale.y + c.bob.position.y, 0));
  const d = _b.copy(target).sub(from);
  const yaw = Math.atan2(d.x, d.z) - c.root.rotation.y;
  const pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
  return { yaw: clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -1.15, 1.15), pitch: clamp(pitch * 0.8, -0.55, 0.35) };
}
const tgtPanel = () => buttonFace(TARGET).p.clone();
const tgtChar = (k) => () => CHARS[k].root.position.clone().add(new THREE.Vector3(0, 0.66, 0));
const tgtCam = () => new THREE.Vector3(0.05, 1.0, 3.5);
const LOOK = {
  orange: [[0, 0, tgtCam], [T.notice, 0.7, tgtChar('purple')], [T.eye, 0.55, tgtChar('teal')], [T.turn + 0.1, 0.6, tgtPanel], [T.stage4 + 0.6, 0.9, tgtChar('purple')], [T.arrive + 0.2, 0.6, tgtChar('purple')]],
  teal: [[0, 0, tgtChar('orange')], [T.notice + 0.15, 0.7, tgtChar('purple')], [T.eye + 0.08, 0.55, tgtChar('orange')], [T.aim, 0.6, tgtPanel], [T.stage4 + 0.3, 0.9, tgtChar('purple')]],
  purple: [[0, 0, tgtCam], [T.arrive - 0.6, 0.5, tgtChar('teal')], [T.arrive + 0.15, 0.5, tgtChar('orange')]],
};
function lookTrack(k, t) {
  const c = CHARS[k];
  let v = { yaw: 0, pitch: 0 };
  for (const [t0, d, fn] of LOOK[k]) {
    if (t < t0) break;
    const w = aimHead(c, fn());
    const e = d > 0 ? anticAt(t, t0, d, 0.12, 0.3, 1.6) : 1;
    v = { yaw: lerp(v.yaw, w.yaw, e), pitch: lerp(v.pitch, w.pitch, e) };
  }
  return v;
}

// ---------- speech + subtitles ----------
const LINES = cues.lines;
function mouthOpen(who, t) {
  let m = 0;
  for (const L of LINES) if (L.who === who) for (const [s, d] of L.syl) { const x = (t - s) / d; if (x > 0 && x < 1) m = Math.max(m, Math.sin(Math.PI * Math.pow(x, 0.7))); }
  return m;
}
const iconEls = Object.fromEntries(['orange', 'teal', 'purple'].map((k) => [k, document.getElementById('ic-' + k)]));
const speakerAt = (t) => { let cur = null; for (const L of LINES) if (t >= L.t0 && t < L.t1) cur = L; return cur; };

// ---------- piston timing + contact ----------
const HIT = { ready: false };
const PRESS_OVER = 0.024, MAX_DEPTH = 0.012;
T.kick = T.hit + T.freeze; // hit → 0.7 s frozen beat (button lit, nobody moves) → the recoil finally throws Orange back
const recoilAt = (t) => (t > T.kick ? 0.46 * easeOutBack(prog(t, T.kick, 0.7), 1.6) : 0);
function rigTarget() { const f = buttonFace(TARGET); return { face: f.p.clone(), n: f.n, aim: f.p.clone().addScaledVector(f.n, BALL_R) }; }
function extensionAt(t, contactE) {
  if (t < T.windup) return 0;
  if (t < T.fire) return lerp(0, -0.04, easeInOutCubic(prog(t, T.windup, T.fire - T.windup)));   // wind-up (anticipation)
  if (t < T.hit) return lerp(-0.04, contactE, easeInCubic(prog(t, T.fire, T.hit - T.fire)));        // accelerate into the button
  const e1 = contactE + PRESS_OVER * easeOutCubic(prog(t, T.hit, 0.045));                            // drive through
  return lerp(e1, 0, easeInOutCubic(prog(t, T.retract, 0.6)));                                       // retract
}
// Purple's run: distance along the corridor (eased, never linear) → a hop cycle driven by distance travelled
const runZ = (t) => lerp(HOME.purple.z, DOOR_STOP_Z, easeInOutCubic(prog(t, 0.0, T.arrive)));

// ---------- animation ----------
function animate(t) {
  let tealSip = 0; // set inside the cast loop, solved after it
  const hitDt = t - T.hit;
  // Orange's recoil along the ram axis (rule 2), with a hop arc and a landing
  const rec = recoilAt(t);
  const oPos = new THREE.Vector3(HOME.orange.x, 0, HOME.orange.z);
  if (HIT.ready && rec) oPos.addScaledVector(HIT.recoilDir, rec);
  const tPos = new THREE.Vector3(HOME.teal.x, 0, HOME.teal.z);
  const dOT = oPos.distanceTo(tPos);
  if (dOT < BODY_R * 2) { const pen = BODY_R * 2 - dOT, nrm = tPos.clone().sub(oPos).setY(0).normalize(); tPos.addScaledVector(nrm, pen * 0.5); oPos.addScaledVector(nrm, -pen * 0.5); }
  orange.root.position.copy(oPos); teal.root.position.copy(tPos);
  const pz = runZ(t); purple.root.position.set(HOME.purple.x, 0, pz);
  const landT = T.kick + 0.45;

  for (const [k, c] of Object.entries(CHARS)) {
    const h = HOME[k];
    const m = mouthOpen(k, t);
    let y = 0, sq = 1 + 0.012 * Math.sin((t * Math.PI * 2) / 2.8 + h.ph);
    let yaw = h.yaw, lean = 0, tiltZ = 0.015 * Math.sin(t * 1.1 + h.ph);
    let eyeOpen = 1, extraPitch = 0, extraYaw = 0;
    y += 0.005 * m; sq += 0.02 * m;
    // notice the colleague: a small dip of anticipation, then the look
    sq -= 0.035 * bump(t, T.notice - 0.1 + (k === 'teal' ? 0.15 : 0), 0.3);
    // eye contact hold (0.6 s): freeze, eyes wide
    const eyeHold = k === 'purple' ? 0 : smooth(prog(t, T.hold0 - 0.1, 0.15)) * (1 - smooth(prog(t, T.hold1, 0.2)));
    eyeOpen += 0.3 * eyeHold; sq -= 0.025 * eyeHold;
    // final eye contact with the colleague (0.8 s)
    const endHold = smooth(prog(t, T.eye2 - 0.1, 0.15)) * (1 - smooth(prog(t, T.eye2 + 0.8, 0.25)));
    eyeOpen += 0.3 * endHold;
    // stop jolt + power cut: everyone sags a little
    sq -= 0.08 * bump(t, T.collapse, 0.18); sq += 0.04 * wobble(t, T.collapse + 0.15, 4, 5);
    const A = { R: { z: -0.28, x: 0 }, L: { z: 0.28, x: 0 } };
    A.R.z += -0.035 * Math.sin(t * 1.3 + h.ph); A.L.z += 0.035 * Math.sin(t * 1.3 + h.ph + 1);

    if (k === 'orange') {
      // turn to the panel (counter-turn first, overshoot, settle)
      yaw = lerp(h.yaw, HIT.yaw ?? -1.4, anticAt(t, T.turn, 0.75, 0.16, 0.3, 1.8));
      sq -= 0.06 * bump(t, T.turn, 0.25); sq += 0.05 * bump(t, T.turn + 0.25, 0.3);
      yaw = lerp(yaw, -2.5, anticAt(t, T.stage4 + 0.6, 0.9, 0.14, 0.3, 1.6)); // turns round to the doors
      // deploy: crouch (anticipation) → fling the arm → piston clanks on
      const crouch = bump(t, T.deploy, 0.32); sq -= 0.12 * crouch; A.R.x += 0.8 * crouch;
      sq += 0.08 * bump(t, T.deploy + 0.25, 0.3);
      sq -= 0.08 * bump(t, T.clank, 0.12); sq += 0.05 * wobble(t, T.clank + 0.1, 4.5, 6);
      // raise the piston arm toward the panel (anticEase), hold it there until after the bang
      // 기계 꺼냄 hold (0.5 s): shows the piston off overhead, frozen, then lowers it to aim
      const show = anticAt(t, T.clank - 0.05, 0.35, 0.15, 0.3, 1.6) * (1 - easeInOutCubic(prog(t, T.raise, 0.4)));
      A.R.z -= 2.1 * show; A.R.x -= 0.2 * show; sq += 0.04 * show;
      const raise = anticAt(t, T.raise, 0.6, 0.2, 0.3, 1.5) * (1 - easeInOutCubic(prog(t, T.retract + 0.6, 0.7)));
      A.R.x -= 0.95 * raise; A.R.z -= 1.15 * raise; A.L.z -= 0.25 * raise; A.L.x -= 0.2 * raise; // right arm out toward the wall, left hand braces
      // charging: trembling, squinting
      const charge = smooth(prog(t, T.charge, 0.3)) * (1 - smooth(prog(t, T.fire, 0.03)));
      tiltZ += 0.012 * Math.sin(t * 57) * charge; sq += 0.008 * Math.sin(t * 43) * charge;
      eyeOpen -= 0.5 * smooth(prog(t, T.aimHold - 0.1, 0.2)) * (1 - smooth(prog(t, T.hit, 0.05)));
      sq -= 0.07 * smooth(prog(t, T.windup, T.fire - T.windup)) * (1 - smooth(prog(t, T.kick, 0.03)));
      // impact squash at the hit, then the frozen beat (eyes wide, only a tremble)
      sq -= 0.1 * bump(t, T.hit, 0.12);
      const frozen = smooth(prog(t, T.hit + 0.05, 0.05)) * (1 - smooth(prog(t, T.kick, 0.02)));
      eyeOpen += 0.9 * frozen; tiltZ += 0.006 * Math.sin(t * 71) * frozen;
      // recoil: squash on the kick, stretch in the air, squash on landing, then sit dazed
      if (t > T.kick) {
        const air = prog(t, T.kick, landT - T.kick);
        sq -= 0.24 * bump(t, T.kick, 0.12);
        if (air < 1) { y += 0.2 * 4 * air * (1 - air); sq += 0.12 * Math.sin(Math.PI * air); }
        lean = -0.15 * bump(t, T.kick, landT - T.kick + 0.2);
        tiltZ -= 0.5 * bump(t, T.kick, 0.6) + 0.12 * wobble(t, T.kick + 0.5, 2.6, 4);
        sq -= 0.26 * bump(t, landT, 0.2); sq += 0.1 * wobble(t, landT + 0.18, 3.6, 4);
        const daze = smooth(prog(t, landT, 0.3)) * (1 - smooth(prog(t, T.arrive - 0.6, 0.6)));
        sq -= 0.08 * daze; extraYaw += 0.15 * Math.sin(t * 5) * daze; tiltZ += 0.06 * Math.sin(t * 5 + 1) * daze;
        eyeOpen *= t < landT + 0.4 ? 0.2 : 1 - 0.4 * daze;
        stars.visible = daze > 0.05; stars.rotation.y = t * 4; stars.scale.setScalar(Math.max(0.001, daze));
        stars.children.forEach((s, i) => { const a = (i / 3) * Math.PI * 2; s.position.set(0.13 * Math.cos(a), 0.02 * Math.sin(t * 6 + i), 0.13 * Math.sin(a)); s.rotation.y = t * 6; });
      } else stars.visible = false;
    }
    if (k === 'teal') {
      // calm sips (start, and the deadpan ending)
      for (const [s0, d] of [[0.4, 1.3], [T.sip, 1.4]]) {
        const sip = anticAt(t, s0, 0.45, 0.15, 0.3, 1.4) * (1 - easeInOutCubic(prog(t, s0 + d - 0.4, 0.4)));
        if (Math.abs(sip) > Math.abs(tealSip)) tealSip = sip; extraPitch += 0.08 * clamp(sip);
      }
      // turn toward the colleague: body follows the eyes (anticipation + overshoot)
      yaw = lerp(h.yaw, -1.0, anticAt(t, T.notice + 0.15, 0.8, 0.14, 0.3, 1.6) * (1 - anticAt(t, T.eye, 0.7, 0.1, 0.3, 1.4)));
      yaw = lerp(yaw, -2.2, anticAt(t, T.stage4 + 0.3, 1.0, 0.12, 0.3, 1.5));
      yaw = lerp(yaw, 0.6, anticAt(t, T.sip - 0.6, 0.9, 0.12, 0.3, 1.5)); // deadpan: turns back to us for the sip
      // flinch at the bang, shoved if Orange lands on it
      if (hitDt > 0) { sq -= 0.1 * bump(t, T.hit + 0.03, 0.16); sq += 0.05 * wobble(t, T.hit + 0.18, 4.5, 5); }
      if (HIT.tealHit !== undefined && t > HIT.tealHit) { sq -= 0.14 * bump(t, HIT.tealHit, 0.14); sq += 0.07 * wobble(t, HIT.tealHit + 0.1, 4.2, 4.5); tiltZ -= 0.2 * bump(t, HIT.tealHit, 0.45); }
    }
    if (k === 'purple') {
      // running: hop cycle driven by distance (so it slows down with the ease), arms pumping
      const dist = pz - HOME.purple.z, speed = (runZ(t + 0.02) - runZ(t - 0.02)) / 0.04;
      const ph = dist * 3.0, run = clamp(speed / 0.5);
      const hopv = Math.abs(Math.sin(ph * Math.PI));
      y += 0.07 * hopv * run; sq += (0.1 * hopv - 0.06) * run; lean = 0.18 * run;
      A.R.x += 0.9 * Math.sin(ph * Math.PI) * run; A.L.x -= 0.9 * Math.sin(ph * Math.PI) * run; A.R.z -= 0.3 * run; A.L.z += 0.3 * run;
      // waving "잠깐만요~!"
      const wave = smooth(prog(t, T.call - 0.1, 0.3)) * (1 - smooth(prog(t, T.call + 1.6, 0.3)));
      A.L.z += 2.4 * wave + 0.3 * Math.sin(t * 10) * wave;
      // brake at the door: lean back (anticipation), skid squash, settle
      lean -= 0.35 * bump(t, T.arrive - 0.35, 0.5);
      sq -= 0.18 * bump(t, T.arrive - 0.05, 0.22); sq += 0.07 * wobble(t, T.arrive + 0.15, 4, 4.5);
      const vy = 0.07 * hopv * run * 12;
      purple.ears.forEach((e, i) => {
        const s = i ? 1 : -1;
        e.rotation.z = -s * (0.12 + 0.12 * clamp(vy, -1, 1) + 0.03 * Math.sin(t * 2.6 + i) + 0.25 * endHold);
        e.rotation.x = -0.08 - 0.35 * run + 0.5 * bump(t, T.arrive - 0.1, 0.5) + 0.05 * Math.sin(t * 2 + i);
      });
    }
    c.root.rotation.y = yaw;
    c.bob.position.y = y; c.bob.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    const lk = lookTrack(k, t);
    if (k === 'orange') lk.yaw = clamp(lk.yaw, -0.5, 0.8); // keep the face readable while it aims
    const headYaw = lk.yaw + extraYaw + 0.03 * Math.sin(t * 0.6 + h.ph) * (1 - eyeHold);
    const headPitch = lk.pitch + extraPitch + 0.02 * Math.sin(t * 0.9 + h.ph) - 0.04 * m;
    c.bob.rotation.z = tiltZ; c.bob.rotation.x = lean;
    c.head.rotation.set(headPitch, headYaw, 0.02 * Math.sin(t * 1.5 + h.ph) - tiltZ * 0.5);
    c.arms.R.pivot.rotation.set(A.R.x, 0, A.R.z);
    c.arms.L.pivot.rotation.set(A.L.x, 0, A.L.z);
    c.mouth.visible = m > 0.12; c.smile.visible = !c.mouth.visible;
    c.mouth.scale.set(0.9 + 0.2 * m, 0.35 + 0.85 * m, 0.45);
    let bl = 1; for (const b of h.blink) { const x = (t - b) / 0.16; if (x > 0 && x < 1) bl = Math.min(bl, 1 - Math.sin(Math.PI * x)); }
    c.eyes.forEach((e) => { e.scale.y = 1.18 * Math.max(0.12, bl) * Math.max(0.1, eyeOpen); e.scale.x = 0.82 * (1 + 0.15 * (eyeOpen - 1)); });
    const sw = k === 'purple' ? prog(t, T.eye2, 1.2) : k === 'orange' ? prog(t, T.hold0, 1.0) : prog(t, T.hold0 + 0.1, 1.1);
    c.sweat.visible = sw > 0 && sw < 1;
    if (c.sweat.visible) { c.sweat.position.copy(c.sweat0).add(new THREE.Vector3(0, -0.07 * easeInCubic(sw), 0)); const s = easeOutBack(prog(sw, 0, 0.25)); c.sweat.scale.set(0.8 * s, 1.25 * s, 0.6 * s); }
  }
  // the sip: arm angles solved so the straw tip stops right at the mouth surface (never inside the head)
  if (tealSip !== 0) {
    const pr = teal.arms.R.pivot.rotation, rest = { x: pr.x, z: pr.z };
    const sol = solveSip();
    const w = Math.min(1, tealSip); // anticipation (<0) allowed, no overshoot into the face
    pr.set(lerp(rest.x, sol.x, w), 0, lerp(rest.z, sol.z, w));
    teal.cup.rotation.set(-pr.x + sol.c * clamp(w), 0, -pr.z);
    if (w > 0.999) window.__sipErr = { err: sol.err, headR: sol.r };
  } else { const p = teal.arms.R.pivot.rotation; teal.cup.rotation.set(-p.x, 0, -p.z); }

  // --- panel breaks loose after the hold: swings on its top screws (damped pendulum) ---
  const pd = t - T.collapse;
  // hangs from its last screw (front-top corner): pendulum in the wall plane + a slight peel off the wall
  swing.rotation.z = pd > 0 ? -HANG * (1 - Math.exp(-2.4 * pd) * Math.cos(2 * Math.PI * 1.25 * pd)) : 0;
  swing.rotation.x = pd > 0 ? -0.14 * smooth(pd / 0.3) : 0;
  swing.position.x = 0.004 * wobble(t, T.hit, 9, 9); // the hit itself shoves the plate

  // --- the piston: deploy on the right hand, aim with lookAt, extend by distanceTo ---
  scene.updateMatrixWorld(true);
  const hand = orange.arms.R.hand, shoulder = orange.arms.R.pivot;
  const handW = hand.getWorldPosition(new THREE.Vector3()), shW = shoulder.getWorldPosition(new THREE.Vector3());
  const armDir = handW.clone().sub(shW).normalize();
  const dep = easeOutBack(prog(t, T.deploy + 0.2, 0.45), 2.0);
  rig.visible = t > T.deploy + 0.2;
  rig.position.copy(handW).addScaledVector(armDir, 0.02);
  rig.scale.setScalar(Math.max(0.001, dep));
  rig.updateMatrixWorld(true);
  const tg = rigTarget();
  const restQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), armDir);
  turret.quaternion.identity(); turret.updateMatrixWorld(true); turret.lookAt(tg.aim);
  const aimQ = turret.quaternion.clone();
  const aimIn = anticAt(t, T.aim, 0.5, 0.18, 0.3, 1.6), aimOut = easeInOutCubic(prog(t, T.retract + 0.4, 0.6));
  turret.quaternion.copy(restQ).slerp(aimQ, aimIn * (1 - aimOut));
  turret.updateMatrixWorld(true);
  // after contact the ram follows the button straight in along its normal (stays dead centre)
  const pressK = t >= T.hit ? easeOutCubic(prog(t, T.hit, 0.045)) : 0;
  if (pressK > 0 && t < T.kick) {
    const pressed = tg.aim.clone().addScaledVector(tg.n, -MAX_DEPTH * pressK);
    turret.lookAt(pressed); turret.updateMatrixWorld(true);
  }
  const pivotW = turret.getWorldPosition(new THREE.Vector3());
  let ext;
  if (t < T.hit) ext = extensionAt(t, pivotW.distanceTo(tg.aim) - BARREL_FRONT);
  else if (t < T.kick) ext = pivotW.distanceTo(tg.aim.clone().addScaledVector(tg.n, -MAX_DEPTH * pressK)) - BARREL_FRONT;
  else ext = lerp(HIT.distPressed - BARREL_FRONT, 0, easeInOutCubic(prog(t, T.retract, 0.6))); // ram locked as the kick throws Orange back
  setExtension(ext);
  // button travel = real penetration of the ball along the button normal
  const ballW = ball.getWorldPosition(new THREE.Vector3());
  const pen = BALL_R - ballW.clone().sub(tg.face).dot(tg.n);
  const over = ballW.clone().sub(tg.face).projectOnPlane(tg.n).length() < TARGET.r;
  const contactDepth = over ? clamp(pen, 0, MAX_DEPTH) : 0;
  const latch = hitDt > 0.05 ? lerp(MAX_DEPTH, 0.009, easeOutBack(prog(t, T.hit + 0.05, 0.35), 2.4)) : 0; // springs back, stays jammed in
  TARGET.g.position.z = BTN_REST_Z - Math.max(contactDepth, latch);
  TARGET.g.scale.set(1 + 0.25 * bump(t, T.hit, 0.1), 1 + 0.25 * bump(t, T.hit, 0.1), 1 - 0.35 * bump(t, T.hit, 0.1)); // squash of the cap
  // LED + charge glow
  const charge = smooth(prog(t, T.charge, 0.4)) * (1 - smooth(prog(t, T.hit + 0.2, 0.6)));
  const blink = 0.5 + 0.5 * Math.sign(Math.sin(t * lerp(8, 40, prog(t, T.charge, T.fire - T.charge))));
  RIGM.led.emissiveIntensity = 0.2 + 2.5 * charge * blink;
  warnLight.position.copy(led.getWorldPosition(new THREE.Vector3())); warnLight.intensity = 1.2 * charge * blink;
  cyan.intensity = 0.6 + 1.2 * charge; // original: accent light pumps up while charging
  const lz = smooth(prog(t, T.aim + 0.45, 0.2)) * (1 - smooth(prog(t, T.fire, 0.05)));
  RIGM.laser.opacity = 0.75 * lz * (0.8 + 0.2 * Math.sin(t * 40));
  laser.position.copy(ballW); laser.lookAt(tg.face); laser.scale.z = Math.max(0.001, ballW.distanceTo(tg.face)); laser.visible = lz > 0.01;
  window.__aimCheck = { t, laserEndToCentre: laser.localToWorld(new THREE.Vector3(0, 0, 1)).distanceTo(tg.face), ballOffCentre: ballW.clone().sub(tg.face).projectOnPlane(tg.n).length(), ballGap: ballW.clone().sub(tg.face).dot(tg.n) - BALL_R };
  laserDot.material.opacity = lz;
  // close button: red neon → blown out
  const dead = smooth(prog(t, T.collapse, 0.3));
  const glow = smooth(prog(t, T.hit, 0.04)) * (1 - smooth(prog(t, T.kick + 0.3, 0.5)));
  TARGET.capMat.emissiveIntensity = 0.4 + 4 * glow - 0.35 * dead; // pops in and lights up
  TARGET.lm.emissiveIntensity = 0.5 - 0.45 * dead; TARGET.ringMat.emissiveIntensity = 0.4 - 0.38 * dead;

  // --- sparks from the button face at the hit, chips when the panel breaks ---
  if (!HIT.ready) { for (const s of sparks) s.m.visible = false; for (const s of chips) s.m.visible = false; }
  else {
    for (const s of sparks) {
      const dt = t - T.hit; s.m.visible = dt > 0 && dt < s.life;
      if (s.m.visible) { const v = s.v.clone(); v.x *= HIT.n.x >= 0 ? 1 : -1; s.m.position.copy(ballistic(HIT.face, v, dt)); s.m.scale.setScalar(1 - dt / s.life); }
    }
    for (const s of chips) {
      const dt = t - T.collapse; s.m.visible = dt > 0;
      if (s.m.visible) { const p0 = HIT.face.clone().add(new THREE.Vector3(0.02, s.y0, 0)); s.m.position.copy(ballistic(p0, s.v, dt)); s.m.rotation.set(s.spin * Math.min(dt, 1.2), s.spin * 0.7 * Math.min(dt, 1.2), 0); }
    }
  }
  // --- power cut: flicker, error display, doors try to close and jam ---
  const fl = t > T.collapse && t < T.collapse + 1.1 ? (Math.sin(Math.floor(t * 14) * 12.9898) * 43758.5453 % 1 + 1) % 1 : 1;
  const flick = t > T.collapse && t < T.collapse + 1.1 ? (fl > 0.45 ? 1 : 0.15) : 1;
  const dim = t > T.collapse ? lerp(1, 0.62, smooth(prog(t, T.collapse + 1.1, 0.3))) : 1;
  MAT.lightPanel.emissiveIntensity = 1.6 * flick * dim; key.intensity = 2.3 * (0.45 + 0.55 * flick) * dim;
  const err = t > T.collapse;
  drawDisplay(err ? (Math.floor(t * 3) % 2 ? 'STOP' : '⚠') : '1', err ? '#ff2a2a' : '#ff5a2a');
  dispMat.emissiveIntensity = err ? 0.6 + 0.6 * flick : 0.9;
  const dTry = anticAt(t, T.doors, 0.5, 0.15, 0.3, 1.2) * (1 - easeOutBack(prog(t, T.doors + 0.75, 0.5), 2.0));
  const jam = t > T.doors + 0.45 && t < T.doors + 0.8 ? 0.008 * Math.sin(t * 90) : 0;
  for (const d of doors) { const s = d.userData.s; d.position.x = s * lerp(0.665, 0.215, 0.38 * dTry) + jam * s; }
}
const smoothstepT = (t, t0, d) => smooth(prog(t, t0, d));
// gradient descent on Teal's right arm (x, z rotation) to put the straw tip 6 mm in front of the mouth
const _tip = new THREE.Vector3();
function strawTip(x, z, c = 0) {
  teal.arms.R.pivot.rotation.set(x, 0, z); teal.cup.rotation.set(-x + c, 0, -z);
  teal.arms.R.pivot.updateMatrixWorld(true);
  return teal.straw.localToWorld(_tip.set(0, teal.strawLen / 2, 0));
}
function solveSip() {
  teal.root.updateMatrixWorld(true);
  const target = teal.head.localToWorld(onHead(0, -0.058, 0.006)); // mouth surface + 6 mm
  const inv = new THREE.Matrix4().copy(teal.head.matrixWorld).invert(), hl = new THREE.Vector3();
  const inside = (w) => { hl.copy(w).applyMatrix4(inv); hl.y -= HEAD_Y; return Math.hypot(hl.x / (HEAD_R * HEAD_S.x), hl.y / (HEAD_R * HEAD_S.y), hl.z / (HEAD_R * HEAD_S.z)); };
  // 3 unknowns: arm pitch, arm roll, cup tilt toward the mouth (|tilt| ≤ 0.6); heavy penalty if the tip enters the head
  const f = (q) => { const w = strawTip(q[0], q[1], clamp(q[2], -0.6, 0.6)); const r = inside(w); return w.distanceToSquared(target) + (r < 1.03 ? 4 * (1.03 - r) ** 2 : 0); };
  let q = [-1.9, 0.1, 0], fq = f(q), step = 0.4;
  for (let i = 0; i < 160 && step > 1e-5; i++) {
    const h = 1e-4, g = q.map((_, j) => { const d = q.slice(); d[j] += h; return (f(d) - fq) / h; }), gn = Math.hypot(...g) || 1;
    const n = q.map((v, j) => v - step * g[j] / gn), nf = f(n);
    if (nf < fq) { q = n; fq = nf; step *= 1.2; } else step *= 0.5;
  }
  const tip = strawTip(q[0], q[1], clamp(q[2], -0.6, 0.6)).clone();
  return { x: q[0], z: q[1], c: clamp(q[2], -0.6, 0.6), err: tip.distanceTo(target), r: inside(tip) };
}

// ---------- camera: hard cuts every 1.5–2.5 s, each with a small easeOutCubic push ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SH = { // [start pose, end pose] per shot
  quarter: [{ pos: V(2.1, 2.3, 3.1), look: V(-0.15, 0.45, -0.7), fov: 40 }, { pos: V(1.9, 2.1, 2.8), look: V(-0.15, 0.45, -0.7), fov: 39 }],
  twoShot: [{ pos: V(0.02, 0.88, 1.85), look: V(0.0, 0.64, -0.08), fov: 40 }, { pos: V(0.02, 0.86, 1.65), look: V(0.0, 0.64, -0.08), fov: 39 }],
  machine: [{ pos: V(-0.42, 0.78, 1.05), look: V(-0.66, 0.6, -0.12), fov: 46 }, { pos: V(-0.45, 0.76, 0.92), look: V(-0.68, 0.62, -0.12), fov: 44 }],
  side: [{ pos: V(-0.6, 0.68, 0.66), look: V(-0.76, 0.68, -0.2), fov: 46 }, { pos: V(-0.61, 0.69, 0.6), look: V(-0.77, 0.7, -0.2), fov: 44 }],
  flying: [{ pos: V(1.7, 1.35, 2.6), look: V(-0.1, 0.42, 0.0), fov: 42 }, { pos: V(1.8, 1.4, 2.75), look: V(-0.05, 0.42, 0.0), fov: 43 }],
  wreck: [{ pos: V(0.8, 1.55, 1.7), look: V(-0.5, 0.65, -0.3), fov: 44 }, { pos: V(0.75, 1.5, 1.55), look: V(-0.5, 0.65, -0.3), fov: 43 }],
  door: [{ pos: V(-0.72, 1.3, 2.1), look: V(-0.28, 0.6, -1.1), fov: 40 }, { pos: V(-0.68, 1.28, 1.9), look: V(-0.28, 0.6, -1.1), fov: 39 }],
  sip: [{ pos: V(1.05, 1.0, 1.6), look: V(0.3, 0.6, -0.3), fov: 40 }, { pos: V(1.0, 0.98, 1.45), look: V(0.3, 0.6, -0.3), fov: 39 }],
};
const CUTS = cues.camera; // [t0, shot]
function cameraAt(t) {
  let i = 0; while (i + 1 < CUTS.length && t >= CUTS[i + 1][0]) i++;
  const [t0, name] = CUTS[i], t1 = i + 1 < CUTS.length ? CUTS[i + 1][0] : DUR;
  const [a, b] = SH[name], k = easeOutCubic((t - t0) / (t1 - t0));
  return { pos: a.pos.clone().lerp(b.pos, k), look: a.look.clone().lerp(b.look, k), fov: lerp(a.fov, b.fov, k) };
}
function shake(t) { // decaying micro-shake on the hit, a bigger one on the recoil kick, a soft one when the panel breaks
  let a = 0;
  const dh = t - T.hit; if (dh > 0) a += 0.014 * Math.exp(-dh * 14);
  const dk = t - T.kick; if (dk > 0) a += 0.03 * Math.exp(-dk * 8);
  const dc = t - T.collapse; if (dc > 0) a += 0.01 * Math.exp(-dc * 6);
  return V(a * Math.sin(t * 73), a * 0.8 * Math.sin(t * 91 + 1.3), a * 0.4 * Math.sin(t * 57 + 2));
}

// ---------- overlays: one-line subtitle + the talking character's icon bounces on each syllable ----------
function placeOverlays(t) { // no subtitles: only the speaker's silhouette icon bounces on each syllable
  const L = speakerAt(t);
  for (const [who, el] of Object.entries(iconEls)) {
    let hop = 0;
    for (const M of LINES) if (M.who === who) for (const [s0, d] of M.syl) { const x = (t - s0) / (d + 0.1); if (x > 0 && x < 1) hop = Math.max(hop, Math.sin(Math.PI * x)); }
    const talking = L && L.who === who;
    const sq = 1 - 0.12 * hop;
    el.style.opacity = talking ? 1 : 0.32;
    el.style.transform = `translateY(${-26 * hop}px) scale(${(talking ? 1.12 : 0.92) / Math.sqrt(sq)}, ${(talking ? 1.12 : 0.92) * sq})`;
  }
}

// ---------- contact calibration (once) ----------
{
  const f = buttonFace(TARGET).p;
  HIT.yaw = 0.3 * Math.atan2(f.x - HOME.orange.x, f.z - HOME.orange.z); // Orange turns halfway to the real button (3/4 view, arm to the wall)
  animate(T.hit - 1e-4);
  const tg = rigTarget();
  const pivotW = turret.getWorldPosition(new THREE.Vector3());
  HIT.dist = pivotW.distanceTo(tg.aim);
  HIT.face = tg.face.clone(); HIT.n = tg.n.clone();
  HIT.recoilDir = pivotW.clone().sub(tg.aim).setY(0).normalize();
  HIT.ready = true;
  animate(T.kick - 1e-4);
  HIT.distPressed = ball.position.z; // ball centre distance from the pivot along the ram at the end of the press
  for (let tt = T.kick; tt < T.kick + 1.0; tt += 1 / 240) {
    const o = V(HOME.orange.x, 0, HOME.orange.z).addScaledVector(HIT.recoilDir, recoilAt(tt));
    if (o.distanceTo(V(HOME.teal.x, 0, HOME.teal.z)) < BODY_R * 2) { HIT.tealHit = tt; break; }
  }
  window.__contact = { tealHit: HIT.tealHit ?? null, dist: HIT.dist, yaw: HIT.yaw };
}

window.__dbg = () => Object.fromEntries(Object.entries(CHARS).map(([k, c]) => [k, c.root.position.toArray().map((v) => +v.toFixed(2)).concat(+c.root.rotation.y.toFixed(2))]));
window.renderAt = async (t) => {
  animate(t);
  const s = cameraAt(t), sh = shake(t);
  camera.fov = s.fov; camera.position.copy(s.pos).add(sh);
  camera.lookAt(s.look.clone().add(sh.multiplyScalar(0.5)));
  camera.updateProjectionMatrix();
  scene.updateMatrixWorld(true);
  renderer.render(scene, camera);
  placeOverlays(t);
};

await document.fonts.load('64px BHS');
await window.renderAt(0);
window.__ready = true;

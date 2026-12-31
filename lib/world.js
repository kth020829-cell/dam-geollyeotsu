// 실제 대청호 3D 지도. 지형은 terrain.js, 사용법은 docs/MAP.md. 1칸 = 100m. three 0.188 기준
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEF } from './sim.js';
import { spotAt } from './sail.js';
import { BOX, BRIDGE, DAM, DOCK, HOUSE, LEG, LOOP, SITE, grid } from './terrain.js';

const { x0, x1, z0, z1, nx, nz } = BOX, dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, G = grid(), RIVER = -1.62;
let seed = 7;
const rnd = () => { seed = seed * 1664525 + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mix = (a, b, k) => a + (b - a) * k;
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const at = (a, x, z) => { const u = cl((x - x0) / dx, 0, nx - 0.001), v = cl((z - z0) / dz, 0, nz - 0.001), i = u | 0, j = v | 0, k = j * (nx + 1) + i; return mix(mix(a[k], a[k + 1], u - i), mix(a[k + nx + 1], a[k + nx + 2], u - i), v - j); };
/** 땅 높이 */
const land = (x, z) => at(G.Y, x, z) / 1000;
/** 호수 물가까지 거리. 음수면 물 위 */
const lake = (x, z) => at(G.D, x, z) / 20;
const V = (p, y = 0) => new T.Vector3(p[0], y, p[1]), curveOf = (p, div = 600) => { const c = new T.CatmullRomCurve3(p); c.arcLengthDivisions = div; return c; };

const curve = {};
for (const k in LEG) { const p = LEG[k].map(q => V(q)); curve[k] = curveOf(p); curve[k[1] + k[0]] = curveOf([...p].reverse()); }
// sim.js의 way()가 준 길 조각을 곡선 하나로 잇는다
const roads = new Map(), road = path => {
  const id = JSON.stringify(path); let c = roads.get(id); if (c) return c;
  const s = path[0];
  if (path.length === 1 && s.leg && Math.abs(s.a - s.b) === 1) c = curve[s.a < s.b ? s.leg : s.leg[1] + s.leg[0]];
  else {
    const q = [], put = v => { if (!q.length || q.at(-1).distanceTo(v) > 0.3) q.push(v); };
    for (const g of path) { if (g.at) put(new T.Vector3(g.at[0], 0, g.at[1])); else { const n = Math.max(2, Math.ceil(Math.abs(g.b - g.a) * curve[g.leg].getLength() / 2)); for (let i = 0; i <= n; i++) put(curve[g.leg].getPointAt(mix(g.a, g.b, i / n))); } }
    if (q.length < 2) q.push(q[0].clone().add(new T.Vector3(0.2, 0, 0)));
    c = curveOf(q);
  }
  if (roads.size > 200) roads.clear(); roads.set(id, c); return c;
};
/** 넘친 부유물이 흘러가는 길. 하류 쪽 물길을 따라간다 */
const tail = (c, len) => curveOf(Array.from({ length: 9 }, (_, i) => c.getPointAt(i / 8 * Math.min(1, len / c.getLength()))), 100);
/** 차단막 줄 하나 */
const boomOf = l => { const c = new T.CatmullRomCurve3(l.map(p => V(p)), false, 'centripetal'); c.arcLengthDivisions = 200; return c; };
const OUT = { A: tail(curve.AS, 16), B: curveOf([boomOf(SITE.B.c).getPointAt(0.5), V([-55, -61.1]), V([-55.8, -61.3])], 100), C: tail(curve.CS, 12) };
const UL = curveOf(LOOP.map(q => V(q)));
/** 물건 크기. 실제 크기로는 보이지 않아서 크게 그린다. 멀리서 볼 때는 더 키운다 */
const P = 0.42, BIT = 24, BED = 300; // 부유물 조각 하나 = 24㎡, 지도 1칸(실제 10,000㎡)에 300㎡를 펼쳐 넓이를 서로 비교할 수 있게 한다
const TOWER = [-55.35, -61.9]; // 계획 위치. 댐과 댐 앞 차단막 사이에 둔다

export function world(el) {
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  R.domElement.setAttribute('aria-hidden', 'true'); el.prepend(R.domElement);
  const S = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, 1, 900);
  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }), add = (o, p = S) => (p.add(o), o), mesh = (g, m, p = S, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; return add(o, p); };
  const box = (w, h, d, m, x, y, z, p) => { const o = mesh(new T.BoxGeometry(w, h, d), m, p); o.position.set(x, y, z); return o; };
  const hemi = add(new T.HemisphereLight('#f4f9ff', '#b9cdb4', 2.1)), sun = add(new T.DirectionalLight('#fff3dc', 2.5)); add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.08;
  const M = { navy: mat('#2f3c7e'), white: mat('#fbfcff'), coral: mat('#e5604f'), boom: mat('#f0894f', { roughness: 0.6 }), conc: mat('#dde1ec'), conc2: mat('#b9bfd4'), dark: mat('#3a4162'), yel: mat('#f3b63f'), wood: mat('#c9a877'), glass: mat('#7fcdd1', { roughness: 0.3 }), lamp: mat('#fff', { emissive: '#ffd27a', emissiveIntensity: 0 }) };

  // 땅
  let ground;
  {
    const g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, x0 + (i % (nx + 1)) * dx, G.Y[i] / 1000, z0 + Math.floor(i / (nx + 1)) * dz);
    const q = g.toNonIndexed(), a = q.attributes.position, c = new Float32Array(a.count * 3), C = new T.Color(), g1 = new T.Color('#cfe5c4'), g2 = new T.Color('#8fc295'), sand = new T.Color('#e6dcb9'), bed = new T.Color('#7fbec6'), rock = new T.Color('#c4c6cf');
    for (let i = 0; i < a.count; i += 3) {
      const x = (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3, y = (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3, z = (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3, d = lake(x, z), hi = Math.max(a.getY(i), a.getY(i + 1), a.getY(i + 2)) - Math.min(a.getY(i), a.getY(i + 1), a.getY(i + 2));
      if (d < 0 || y < RIVER) C.copy(bed); else if (d < 0.55 && y < 0.5) C.copy(sand); else { C.copy(g1).lerp(g2, ss(0.2, 5, y) * 0.85 + noise(x * 0.3, z * 0.3) * 0.35); if (hi > 1) C.lerp(rock, ss(1, 1.9, hi) * 0.7); }
      C.multiplyScalar(0.95 + hash(x, z) * 0.08); for (let j = 0; j < 3; j++) C.toArray(c, (i + j) * 3);
    }
    q.setAttribute('color', new T.BufferAttribute(c, 3)); q.computeVertexNormals(); ground = mesh(q, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0 }));
    // 잘린 옆면
    const v = [], B = -5, side = (n, f) => { for (let i = 0; i < n; i++) { const [a1, b1] = f(i / n), [a2, b2] = f((i + 1) / n), h1 = Math.max(land(a1, b1), lake(a1, b1) < 0 ? 0 : -9), h2 = Math.max(land(a2, b2), lake(a2, b2) < 0 ? 0 : -9); v.push(a1, h1, b1, a1, B, b1, a2, h2, b2, a2, h2, b2, a1, B, b1, a2, B, b2); } };
    side(nx, t => [mix(x0, x1, t), z1]); side(nz, t => [x1, mix(z1, z0, t)]); side(nx, t => [mix(x1, x0, t), z0]); side(nz, t => [x0, mix(z0, z1, t)]);
    const s = new T.BufferGeometry(); s.setAttribute('position', new T.Float32BufferAttribute(v, 3)); s.computeVertexNormals(); mesh(s, mat('#c8b795', { side: T.DoubleSide }), S, false);
  }

  // 물: 호수와 댐 아래 강에 닿은 칸만 깐다
  const sheet = (y, inside) => {
    const id = new Map(), p = [], f = [], n = nx + 1, vert = k => { if (!id.has(k)) { id.set(k, p.length / 3); p.push(x0 + (k % n) * dx, y, z0 + Math.floor(k / n) * dz); } return id.get(k); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * n + i, q = [k, k + 1, k + n, k + n + 1]; if (q.some(inside)) { const [a, b, c, d] = q.map(vert); f.push(a, c, b, b, c, d); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(f); g.computeVertexNormals(); return g;
  };
  const wg = sheet(0, k => G.D[k] < 4), wp = wg.attributes.position, w0 = wp.array.slice(), wm = new T.MeshStandardMaterial({ color: '#4fafc9', transparent: true, opacity: 0.86, roughness: 0.28, metalness: 0.05, flatShading: true });
  mesh(wg, wm, S, false);
  const wc = [new T.Color('#4fafc9'), new T.Color('#7597a3'), new T.Color('#3f7396')];
  mesh(sheet(RIVER, k => G.R[k >> 3] >> (k & 7) & 1), new T.MeshStandardMaterial({ color: '#6cc0d2', transparent: true, opacity: 0.88, roughness: 0.3 }), S, false);

  // 대청댐. 안쪽 좌표는 +x가 하류, z가 댐 길이 방향
  const falls = [], DS = 0.27;
  {
    const g = add(new T.Group()); g.position.copy(V(DAM.at)); g.rotation.y = Math.atan2(-DAM.down[1], DAM.down[0]); g.scale.setScalar(DS); const L = -6.4;
    const sh = new T.Shape([[-1.1, -8.5], [-1.1, 2.1], [0.7, 2.1], [0.9, 1], [5.6, -8.5]].map(p => new T.Vector2(...p))), lo = new T.Shape([[-1.1, -8.5], [-1.1, -0.9], [0.2, -0.7], [1.3, -1.6], [5.6, -8.5]].map(p => new T.Vector2(...p)));
    const ex = (s, a, b) => { mesh(new T.ExtrudeGeometry(s, { depth: b - a, bevelEnabled: false }), M.conc, g).position.set(0, 0, a - 12); };
    ex(sh, 0, 7.4); ex(sh, 17, 24); ex(lo, 7.4, 17);
    for (let i = 0; i <= 4; i++) { const z = -4.5 + i * 2.35; box(2.2, 3.6, 0.42, M.conc2, -0.1, 0.4, z, g); box(0.9, 1.1, 0.9, M.conc, -0.1, 2.9, z, g); box(0.5, 0.35, 0.95, M.lamp, -0.1, 3, z, g); }
    for (let i = 0; i < 4; i++) {
      const z = -3.33 + i * 2.35; box(0.3, 2.4, 1.9, M.navy, -0.75, 0.05, z, g);
      const f = []; for (let j = 0; j <= 10; j++) { const t = j / 10; f.push([mix(-0.4, 5.4, t), (t < 0.25 ? mix(-0.45, -1.2, t * 4) : mix(-1.2, L, (t - 0.25) / 0.75)) + 0.22]); }
      const q = new T.BufferGeometry(), v = []; for (let j = 0; j < 10; j++) { const [a, b] = f[j], [c, d] = f[j + 1]; v.push(a, b, -0.9, a, b, 0.9, c, d, -0.95, c, d, -0.95, a, b, 0.9, c, d, 0.95); } q.setAttribute('position', new T.Float32BufferAttribute(v, 3)); q.computeVertexNormals();
      const o = mesh(q, new T.MeshBasicMaterial({ color: '#f2faff', transparent: true, opacity: 0.92, side: T.DoubleSide }), g, false); o.position.set(0, 0, z); falls.push(o);
    }
    box(1.5, 0.22, 24.6, M.white, -0.2, 2.22, 0, g);
    const foam = mesh(new T.CircleGeometry(4.6, 18), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75 }), g, false); foam.rotation.x = -Math.PI / 2; foam.scale.set(0.6, 1, 1); foam.position.set(7, RIVER / DS + 0.3, 0.2); falls.push(foam);
  }
  // 취수탑
  {
    const g = add(new T.Group()); g.position.copy(V(TOWER)); g.scale.setScalar(0.3); const c = (a, b, h, m, y, n = 14) => { mesh(new T.CylinderGeometry(a, b, h, n), m, g).position.y = y; };
    c(1.15, 1.3, 6, M.conc, 0.2); c(1.5, 1.5, 0.3, M.conc2, 3.2); c(1.05, 1.05, 1.4, M.white, 4); c(1.07, 1.07, 0.35, M.lamp, 4.2); c(0, 1.6, 1, M.navy, 5.2);
    const to = [DAM.at[0] - TOWER[0], DAM.at[1] - TOWER[1]], l = Math.hypot(...to) / 0.3 - 1.6, b = box(l, 0.18, 0.7, M.conc2, 0, 2.4, 0, g), a = Math.atan2(-to[1], to[0]); b.rotation.y = a; b.position.set(Math.cos(a) * l / 2, 2.4, -Math.sin(a) * l / 2);
  }
  // 선착장과 관리동
  {
    const g = add(new T.Group()); g.position.copy(V([DOCK[0] - 0.5, DOCK[1]])); g.scale.setScalar(0.34); box(6.4, 0.25, 1.4, M.wood, -2.6, 0.86, 0, g); box(1.4, 0.25, 5, M.wood, 0.9, 0.86, 0, g); for (const [x, z] of [[-5, 0.5], [-5, -0.5], [-2, 0.5], [-2, -0.5], [0.9, 2.3], [0.9, -2.3]]) mesh(new T.CylinderGeometry(0.12, 0.12, 2.6, 6), M.dark, g).position.set(x, 0, z);
    const h = add(new T.Group()); h.position.set(HOUSE[0], Math.max(0.3, land(...HOUSE)), HOUSE[1]); h.scale.setScalar(0.42); box(5, 2.2, 3, M.white, 0, 1.1, 0, h); box(5.3, 0.35, 3.3, M.navy, 0, 2.35, 0, h); box(4.2, 0.7, 0.1, M.lamp, 0, 1.3, 1.53, h); box(1.8, 3.4, 1.8, M.white, -2.7, 1.7, -0.8, h); box(2.1, 0.3, 2.1, M.navy, -2.7, 3.5, -0.8, h);
  }
  // 다리
  for (const [a, b] of Object.values(BRIDGE)) { const g = add(new T.Group()), l = Math.hypot(b[0] - a[0], b[1] - a[1]); g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); g.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); box(l + 0.6, 0.12, 0.42, M.conc, 0, 0.62, 0, g); for (let i = 1; i < 4; i++) box(0.16, 0.9, 0.34, M.conc2, -l / 2 + l * i / 4, 0.15, 0, g); }

  // 나무
  {
    const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), C = new T.Color(c); for (let i = 0; i < n; i++) C.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
    const cone = (r, h, y, c) => { const g = new T.ConeGeometry(r, h, 6); g.translate(0, y, 0); return paint(g, c); }, cyl = () => { const g = new T.CylinderGeometry(0.12, 0.16, 0.8, 5); g.translate(0, 0.3, 0); return paint(g, '#a98a6b'); }, ico = new T.IcosahedronGeometry(0.95, 0); ico.translate(0, 1.5, 0);
    const bare = l => mergeGeometries(l.map(g => (g.deleteAttribute('uv'), g))), GEO = [bare([cyl(), cone(0.95, 1.5, 1.2, '#fff'), cone(0.72, 1.3, 2, '#fff')]), bare([cyl(), paint(ico, '#fff')])], pts = [[], []], keep = [...Object.values(SITE).flatMap(s => [s.ex, s.pile]), HOUSE];
    for (let i = 0; i < 40000 && pts[0].length + pts[1].length < 2600; i++) { const x = mix(x0 + 1, x1 - 1, rnd()), z = mix(z0 + 1, z1 - 1, rnd()), h = land(x, z); if (noise(x * 0.11 + 4, z * 0.11) < 0.4 + rnd() * 0.2 || lake(x, z) < 0.7 || h < 0.25) continue; if (Math.hypot(x - DAM.at[0], z - DAM.at[1]) < 4.5 || keep.some(p => Math.hypot(x - p[0], z - p[1]) < 1.8)) continue; pts[rnd() < 0.62 ? 0 : 1].push([x, h, z]); }
    const o = new T.Object3D(), C = new T.Color(); pts.forEach((p, k) => { const m = add(new T.InstancedMesh(GEO[k], new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), p.length)); m.castShadow = m.receiveShadow = true; p.forEach(([x, y, z], i) => { const s = (0.75 + rnd() * 0.75) * 0.5; o.position.set(x, y - 0.08, z); o.rotation.y = rnd() * 6; o.scale.set(s, s * (0.9 + rnd() * 0.35), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, C.setHSL(0.35 + rnd() * 0.05, 0.33 + rnd() * 0.12, (k ? 0.5 : 0.4) + rnd() * 0.1)); }); });
  }

  // 부유물 조각
  const lg = new T.CylinderGeometry(0.11, 0.13, 1, 6); lg.rotateZ(Math.PI / 2);
  const cols = ['#8a6238', '#a97b48', '#6d4a2a', '#c39a63', '#7a6a3a', '#b98a55', '#f7f7fb'].map(c => new T.Color(c)), lm = mat('#fff', { roughness: 0.95 }), dummy = new T.Object3D(), HID = new T.Matrix4().makeScale(0, 0, 0);
  const logs = n => { const m = add(new T.InstancedMesh(lg, lm, n)); m.castShadow = true; m.frustumCulled = false; const p = []; for (let i = 0; i < n; i++) { const t = rnd() < 0.1; p.push({ len: (t ? 0.35 : 0.55 + rnd() * 1.15) * P, w: (t ? 1.8 : 0.7 + rnd() * 0.8) * P, ry: rnd() * 3.14, y: rnd() * 0.06, ph: rnd() * 6, a: rnd(), b: rnd() * 2 - 1 }); m.setColorAt(i, cols[t ? 6 : rnd() * 6 | 0]); } return { m, p }; };
  const B = {};
  for (const k in SITE) {
    const s = SITE[k], cv = boomOf(s.c), up = new T.Vector3(s.up[0], 0, s.up[1]).normalize(), mid = cv.getPointAt(0.5);
    // 차단막 부표. 석호는 두 줄이다
    const fg = new T.CapsuleGeometry(0.13, 0.2, 4, 8); fg.rotateZ(Math.PI / 2);
    const rows = [cv, ...(s.c2 ? [boomOf(s.c2)] : [])].map(c => { const len = c.getLength(), n = Math.round(len / 0.38), f = add(new T.InstancedMesh(fg, M.boom, n)); f.castShadow = true; f.frustumCulled = false; return { c, n, f, p: c.getSpacedPoints(Math.max(30, Math.ceil(len / 0.2))) }; }), bp = rows[0].p;
    for (const e of rows.flatMap(r => [r.p[0], r.p.at(-1)])) mesh(new T.CylinderGeometry(0.08, 0.1, 0.9, 8), M.dark).position.set(e.x, Math.max(land(e.x, e.z), 0) + 0.35, e.z);
    // 상류 쪽 물 위에 고르게 뿌리고, 차단막에서 가까운 순으로 정렬
    const N = Math.round(DEF[k].lim / BIT), q = [];
    for (let i = 0; i < 90000 && q.length < N * 4; i++) { const x = mid.x + (rnd() - 0.5) * 34, z = mid.z + (rnd() - 0.5) * 34; let d = 1e9, b = null; for (const p of bp) { const r = (p.x - x) ** 2 + (p.z - z) ** 2; if (r < d) { d = r; b = p; } } const u = (x - b.x) * up.x + (z - b.z) * up.z; if (u < 0.2 || u < Math.sqrt(d) * 0.5 || lake(x, z) > -0.12) continue; q.push([Math.sqrt(d) + rnd() * 0.35, x, z]); }
    q.sort((a, b) => a[0] - b[0]);
    // 밀도를 맞추기: 차단막에서 가까운 칸부터 정해진 수만큼만 놓는다
    const cell = new Map(), keep = []; for (const v of q) { const id = Math.floor(v[1] * 2) + ',' + Math.floor(v[2] * 2), had = cell.get(id) || 0; if (had < Math.ceil(BED / BIT / 4) + 1) { cell.set(id, had + 1); keep.push(v); if (keep.length === N) break; } }
    while (keep.length < N && q.length) keep.push(q[rnd() * q.length | 0]);
    const l = logs(N), o = logs(420);
    // 굴삭기
    const e = add(new T.Group()), ep = V(s.ex); e.position.set(ep.x, Math.max(0.3, land(ep.x, ep.z)), ep.z); e.scale.setScalar(0.5);
    for (const z of [-0.55, 0.55]) box(2, 0.45, 0.4, M.dark, 0, 0.23, z, e); const top = new T.Group(); top.position.y = 0.5; e.add(top); box(1.5, 0.6, 1.1, M.yel, -0.15, 0.4, 0, top); box(0.6, 0.75, 0.5, M.glass, 0.35, 0.95, -0.25, top); box(0.5, 0.5, 1, M.dark, -0.75, 0.5, 0, top);
    const arm = new T.Group(); arm.position.set(0.5, 0.6, 0.15); top.add(arm); box(2.2, 0.24, 0.24, M.yel, 0.95, 0.45, 0, arm).rotation.z = 0.5; const fo = new T.Group(); fo.position.set(1.95, 1, 0); arm.add(fo); box(1.7, 0.2, 0.2, M.yel, 0.6, -0.4, 0, fo).rotation.z = -0.7; box(0.5, 0.5, 0.6, M.dark, 1.25, -1.05, 0, fo);
    const pp = V(s.pile), pl = add(new T.InstancedMesh(lg, lm, 70)); pl.castShadow = true; pl.frustumCulled = false; for (let i = 0; i < 70; i++) { const r = Math.sqrt(rnd()) * 0.7 * (1 - i / 110), t = rnd() * 6.28, x = pp.x + Math.cos(t) * r, z = pp.z + Math.sin(t) * r; dummy.position.set(x, Math.max(0.1, land(x, z)) + 0.05 + i / 70 * 0.5 * (1 - r), z); dummy.rotation.set(0, rnd() * 3, (rnd() - 0.5) * 0.5); dummy.scale.set((0.7 + rnd()) * P, 1.3 * P, 1.3 * P); dummy.updateMatrix(); pl.setMatrixAt(i, dummy.matrix); pl.setColorAt(i, cols[rnd() * 6 | 0]); } pl.count = 0;
    B[k] = { cv, rows, mid, up, keep, l, o, top, arm, pl, face: Math.atan2(-(mid.z - ep.z + up.z * 1.5), mid.x - ep.x + up.x * 1.5), back: Math.atan2(-(pp.z - ep.z), pp.x - ep.x) };
  }
  // 물길에 흩어진 적은 양: 무인선 담당
  const lo = logs(60); lo.p.forEach((p, i) => { p.u = 0.12 + 0.76 * (i + 0.5) / 60; const q = UL.getPointAt(p.u); p.x = q.x + (rnd() - 0.5) * 1.6; p.z = q.z + (rnd() - 0.5) * 1.6; });

  // 수거선과 무인선
  const ship = add(new T.Group()); { const s = new T.Shape(); s.moveTo(-1.9, -0.8); s.lineTo(1, -0.8); s.quadraticCurveTo(1.9, -0.55, 2.4, 0); s.quadraticCurveTo(1.9, 0.55, 1, 0.8); s.lineTo(-1.9, 0.8); const g = new T.ExtrudeGeometry(s, { depth: 0.75, bevelEnabled: false }); g.rotateX(-Math.PI / 2); mesh(g, M.navy, ship).position.y = -0.15; const d = new T.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }); d.rotateX(-Math.PI / 2); d.scale(0.96, 1, 0.9); mesh(d, M.white, ship).position.y = 0.6; box(1.1, 1, 1, M.white, -0.9, 1.15, 0, ship); box(1.16, 0.36, 1.04, M.lamp, -0.86, 1.3, 0, ship); box(1.3, 0.14, 1.2, M.coral, -0.9, 1.7, 0, ship); box(1.9, 0.14, 0.14, M.coral, 0.55, 1.5, 0, ship).rotation.z = 0.55; box(0.14, 1, 0.14, M.coral, -0.1, 1.05, 0, ship); }
  const usv = add(new T.Group()); for (const z of [-0.5, 0.5]) box(1.9, 0.35, 0.3, M.coral, 0, 0.15, z, usv); box(1.2, 0.25, 1.1, M.white, -0.2, 0.45, 0, usv); box(1, 0.1, 0.75, M.dark, 0.75, 0.3, 0, usv).rotation.z = -0.4; box(0.35, 0.5, 0.35, M.navy, -0.5, 0.8, 0, usv);
  const wk = new T.Shape([[0, 0], [-4.6, 1.5], [-3.6, 0], [-4.6, -1.5]].map(p => new T.Vector2(...p))), wake = add(new T.Mesh(new T.ShapeGeometry(wk), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.5, depthWrite: false })), ship); wake.rotation.x = -Math.PI / 2; wake.position.set(-1.3, 0.12, 0);
  // 경로
  const rg = add(new T.Group()), rm = { good: new T.MeshBasicMaterial({ color: '#2f3c7e' }), bad: new T.MeshBasicMaterial({ color: '#c23f2e' }), past: new T.MeshBasicMaterial({ color: '#00b9ed' }) }, ag = new T.ConeGeometry(0.55, 1.3, 8); ag.rotateZ(-Math.PI / 2);
  let tubes = [], pasts = [], rkey = ''; const arrows = Array.from({ length: 24 }, () => mesh(ag, rm.good, rg, false));
  // 담당자가 누른 물 위 지점
  const pins = [0, 1, 2].map(() => { const g = add(new T.Group()), o = add(new T.Mesh(new T.RingGeometry(0.95, 1.35, 28), new T.MeshBasicMaterial({ color: '#00b9ed', transparent: true, opacity: 0.9, depthWrite: false })), g); o.rotation.x = -Math.PI / 2; o.position.y = 0.3; const s = mesh(new T.ConeGeometry(0.42, 1.5, 10), M.navy, g); s.rotation.x = Math.PI; s.position.y = 1.25; g.visible = false; return g; });

  // 하늘: 비, 눈, 구름. 보고 있는 곳 둘레에만 뿌린다
  const RN = 900, rp = new Float32Array(RN * 6), rq = Array.from({ length: RN }, () => [rnd() - 0.5, rnd(), rnd() - 0.5]), rgm = new T.BufferGeometry(); rgm.setAttribute('position', new T.BufferAttribute(rp, 3)); const rain = add(new T.LineSegments(rgm, new T.LineBasicMaterial({ color: '#7f93c4', transparent: true, opacity: 0.6 }))); rain.frustumCulled = false;
  const SN = 1500, sp = new Float32Array(SN * 3), sq = Array.from({ length: SN }, () => [rnd() - 0.5, rnd(), rnd() - 0.5, rnd() * 6]), sgm = new T.BufferGeometry(); sgm.setAttribute('position', new T.BufferAttribute(sp, 3)); const snow = add(new T.Points(sgm, new T.PointsMaterial({ color: '#ffffff', size: 4, sizeAttenuation: false, transparent: true, opacity: 0.9 }))); snow.frustumCulled = false;
  const cm = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0, roughness: 1, flatShading: true, depthWrite: false }), puff = mergeGeometries([[0, 0, 0, 1], [1.2, -0.1, 0.2, 0.75], [-1.2, -0.1, -0.1, 0.7], [0.4, 0.35, -0.5, 0.6]].map(([x, y, z, s]) => { const g = new T.IcosahedronGeometry(s, 1); g.translate(x, y, z); return g; }));
  const clouds = Array.from({ length: 12 }, (_, i) => { const o = add(new T.Mesh(puff, cm)), s = 5 + rnd() * 4; o.scale.set(s, s * 0.42, s * 0.8); o.userData = { u: rnd(), z: mix(z0, z1, (i + 0.5) / 12), y: 21 + rnd() * 5 }; return o; });

  // 시점
  // 끌면 옮기고, 휠을 굴리면 가리킨 곳으로 확대하고, 오른쪽 버튼으로 끌면 돌린다. 휴대폰은 한 손가락으로 옮기고 두 손가락으로 확대하고 돌린다
  const NEAR = 14, FAR = 720, ctl = new OrbitControls(cam, R.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: 0.09, zoomToCursor: true, screenSpacePanning: false, minDistance: NEAR, maxDistance: FAR, minPolarAngle: 0.12, maxPolarAngle: 1.36, mouseButtons: { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE }, touches: { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_ROTATE } });
  let auto = true, w = 0, h = 0, focus = null, snap = true, side = 0; const goal = { p: new T.Vector3(), t: new T.Vector3() };
  ctl.addEventListener('start', () => auto = false);
  const padX = () => (side && w > 600 ? side : w > 700 ? +(el.dataset.pad || 0) : 0); // 왼쪽 창이 가리는 폭
  /** 지도 네 귀퉁이가 화면에 다 들어오는 거리 */
  const DIR = new T.Vector3(0.12, 1, 0.62).normalize(), MID = new T.Vector3(6, 0, 1), fit = () => {
    const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), DIR).normalize(), up = new T.Vector3().crossVectors(DIR, right), tan = Math.tan(cam.fov * Math.PI / 360), free = cl((w - padX()) / w, 0.4, 1);
    for (let d = 150; ; d += 6) { let ok = true; for (const x of [x0, x1]) for (const z of [z0, z1]) { const v = new T.Vector3(x, 0, z).sub(MID), depth = d - v.dot(DIR); if (Math.abs(v.dot(right)) > depth * tan * cam.aspect * free * 1.03 || Math.abs(v.dot(up)) > depth * tan * 1.01) ok = false; } if (ok || d > 700) return d; }
  };
  const view = () => {
    const a = Math.max(1.1, 1.36 / cam.aspect), near = (t, x, y, z) => { goal.t.copy(t); goal.p.set(x, y, z).multiplyScalar(a).add(t); };
    if (focus === 'dam') near(V(DAM.at, -0.4), DAM.down[0] * 7, 9, 8);
    else if (focus === 'usv' || focus === 'ship') near(focus === 'ship' ? ship.position : usv.position, 2, 9, 10);
    else if (focus && B[focus]) near(B[focus].mid.clone().addScaledVector(B[focus].up, focus === 'B' ? 1.5 : 1), 2, 10, 10);
    else { goal.t.copy(MID); goal.p.copy(DIR).multiplyScalar(fit()).add(MID); }
    auto = true;
  };
  const size = () => { w = el.clientWidth; h = el.clientHeight; if (!w || !h) return; R.setSize(w, h); cam.aspect = w / h; const pad = padX(); if (pad) cam.setViewOffset(w, h, -pad / 2, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); if (auto) { view(); snap = true; } }, ro = new ResizeObserver(size); ro.observe(el); size();
  const zoom = k => { auto = false; const v = cam.position.clone().sub(ctl.target); v.setLength(cl(v.length() * k, NEAR, FAR)); cam.position.copy(ctl.target).add(v); };
  // 이름표 위에서 굴린 휠도 지도로 넘긴다. 손가락으로 벌릴 때는 손가락을 따라오게 천천히 확대한다
  const onWheel = e => { ctl.zoomSpeed = 2.4; if (e.target === R.domElement) return; e.preventDefault(); e.stopPropagation(); R.domElement.dispatchEvent(new WheelEvent('wheel', e)); }, onTouch = e => { ctl.zoomSpeed = e.pointerType === 'touch' ? 1 : 2.4; };
  el.addEventListener('wheel', onWheel, { capture: true, passive: false }); el.addEventListener('pointerdown', onTouch, true);
  const lead = new T.Vector3(); let led = ''; // 따라가던 배가 전에 있던 자리

  const tmp = new T.Vector3(), tan = new T.Vector3(), day = [new T.Color('#fff3dc'), new T.Color('#ffb070'), new T.Color('#9fb4e8')], hs = [new T.Color('#f4f9ff'), new T.Color('#8ea4d6')], wave = (x, z, t) => Math.sin(x * 0.9 + t * 1.1) * 0.025 + Math.sin(z * 1.1 - t * 0.9 + x * 0.3) * 0.022;
  const now0 = { rain: 0, snow: 0, cloud: 0, fog: 0, day: 1, dusk: 0 }; // 하늘은 천천히 바뀐다
  let slow = 0, cnt = 0, lv = 0, shade = 0, prev = 0;
  /** 상태의 뜻은 docs/MAP.md */
  function render(st, now, dt) {
    const gap = (now - prev) / 1000; prev = now;
    if (lv < 2 && gap < 0.4) { slow += gap; if (++cnt === 45) { if (slow / 45 > 0.045) { lv++; if (lv === 1) R.setPixelRatio(1); else sun.castShadow = false; } slow = cnt = 0; } } // 느린 기기: 해상도를 낮추고, 그래도 느리면 그림자를 끈다. 다른 탭을 보느라 멈춘 때는 세지 않는다
    const t = now / 1000, sky = st.sky, k1 = snap ? 1 : Math.min(1, dt * 1.6), far = cam.position.distanceTo(ctl.target), big = cl(far / 40, 1, 4.2);
    for (const [k, v] of [['rain', sky.rain], ['snow', sky.snow], ['cloud', sky.cloud], ['fog', sky.fog], ['day', ss(-6, 6, sky.alt)], ['dusk', ss(-7, 0, sky.alt) * (1 - ss(3, 14, sky.alt))]]) now0[k] += (v - now0[k]) * k1;
    const gray = Math.max(now0.cloud * 0.7, now0.rain, now0.fog * 0.8), rough = 1 + now0.rain * 0.7 + cl(sky.wind / 12);
    for (let i = 0; i < wp.count; i++) wp.array[i * 3 + 1] = wave(w0[i * 3], w0[i * 3 + 2], t) * rough; wp.needsUpdate = true;
    // 빛: 실제 해의 방향과 높이. 밤에는 달빛처럼 옅은 푸른빛
    const el0 = Math.max(24, sky.alt) * Math.PI / 180, az = (now0.day > 0.05 ? sky.az : 150) * Math.PI / 180;
    hemi.intensity = mix(1.75, mix(2.1, 1.45, gray), now0.day); hemi.color.copy(hs[1]).lerp(hs[0], now0.day); sun.intensity = mix(0.95, mix(2.5, 0.75, gray), now0.day); sun.color.copy(day[2]).lerp(day[0], now0.day).lerp(day[1], now0.dusk * 0.7 * (1 - gray));
    sun.target.position.copy(ctl.target); sun.position.set(Math.sin(az) * Math.cos(el0), Math.sin(el0), -Math.cos(az) * Math.cos(el0)).multiplyScalar(170).add(ctl.target);
    const span = cl(far * 0.6, 14, 125); if (Math.abs(span - shade) > shade * 0.08) { shade = span; Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 420 }); sun.shadow.camera.updateProjectionMatrix(); }
    wm.color.copy(wc[2]).lerp(wc[0], now0.day).lerp(wc[1], gray * now0.day * 0.8); ground.material.emissiveIntensity = now0.snow * 0.3 * mix(0.35, 1, now0.day); M.lamp.emissiveIntensity = (1 - now0.day) * 1.6; M.lamp.color.set(now0.day > 0.5 ? '#7fcdd1' : '#ffe6b0');
    const ar = cl(far * 0.85, 22, 190), hi = ar * 0.34; rain.visible = now0.rain > 0.03; snow.visible = now0.snow > 0.03;
    if (rain.visible) { const n = Math.round(RN * cl(now0.rain * 0.8 + 0.2)); rq.forEach((q, i) => { q[1] -= dt * 1.5; if (q[1] < 0) q[1] += 1; const x = ctl.target.x + q[0] * ar, z = ctl.target.z + q[2] * ar, y = q[1] * hi; rp.set([x, y, z, x - hi * 0.006 * (1 + sky.wind / 5), y + hi * 0.045, z], i * 6); }); rgm.setDrawRange(0, n * 2); rgm.attributes.position.needsUpdate = true; }
    if (snow.visible) { const n = Math.round(SN * cl(now0.snow * 0.7 + 0.3)); sq.forEach((q, i) => { q[1] -= dt * 0.12; if (q[1] < 0) q[1] += 1; sp.set([ctl.target.x + (q[0] + Math.sin(t * 0.7 + q[3]) * 0.012) * ar, q[1] * hi, ctl.target.z + (q[2] + Math.cos(t * 0.5 + q[3]) * 0.012) * ar], i * 3); }); sgm.setDrawRange(0, n); sgm.attributes.position.needsUpdate = true; }
    const cv = ss(0.15, 0.9, now0.cloud) * 0.62 * ss(60, 130, far); cm.opacity = cv * mix(0.55, 1, now0.day); cm.color.setScalar(mix(0.7, mix(1, 0.72, now0.rain), now0.day)); clouds.forEach((o, i) => { o.visible = cv > 0.02 && i / clouds.length < now0.cloud * 1.05; o.position.set(mix(x0 - 12, x1 + 12, (o.userData.u + t * (0.0012 + sky.wind * 0.0006)) % 1), o.userData.y, o.userData.z); });
    falls.forEach((f, i) => { f.visible = st.spillway; if (st.spillway) f.material.opacity = 0.8 + Math.sin(t * 9 + i) * 0.12; });

    for (const k in B) {
      const b = B[k], a = st.amt[k], n = Math.min(b.keep.length, Math.round(a.in / BIT)), fat = cl(big, 1, 2.6);
      for (const r of b.rows) { for (let i = 0; i < r.n; i++) { r.c.getPointAt((i + 0.5) / r.n, tmp); r.c.getTangentAt((i + 0.5) / r.n, tan); dummy.position.set(tmp.x, 0.06 + wave(tmp.x, tmp.z, t), tmp.z); dummy.rotation.set(0, -Math.atan2(tan.z, tan.x), 0); dummy.scale.set(1, fat, fat); dummy.updateMatrix(); r.f.setMatrixAt(i, dummy.matrix); } r.f.instanceMatrix.needsUpdate = true; }
      b.l.p.forEach((p, i) => { if (i >= n) { b.l.m.setMatrixAt(i, HID); return; } const q = b.keep[i]; dummy.position.set(q[1], 0.05 + p.y + wave(q[1], q[2], t), q[2]); dummy.rotation.set(0, p.ry + Math.sin(t * 0.7 + p.ph) * 0.06, 0); dummy.scale.set(p.len, p.w, p.w); dummy.updateMatrix(); b.l.m.setMatrixAt(i, dummy.matrix); }); b.l.m.instanceMatrix.needsUpdate = true;
      const so = Math.min(420, Math.round(a.out / BIT)), r = st.bs[k].r, L0 = st.bs[k].a >= st.bs[k].lim ? 0 : (st.bs[k].lim - st.bs[k].a) / Math.max(r, 1e-6);
      b.o.m.visible = so > 0; if (so) { b.o.p.forEach((p, i) => { if (i >= so) { b.o.m.setMatrixAt(i, HID); return; } const age = Math.max(0, st.hours - L0 - i * BIT / r), u = cl((1 - Math.exp(-age / 3.5)) * (0.25 + 0.75 * p.a)); OUT[k].getPointAt(u, tmp); OUT[k].getTangentAt(u, tan); const wd = Math.max(0.2, Math.min(3, -lake(tmp.x, tmp.z) * 0.8)), x = tmp.x - tan.z * p.b * wd, z = tmp.z + tan.x * p.b * wd; dummy.position.set(x, 0.05 + wave(x, z, t), z); dummy.rotation.set(0, p.ry + t * 0.05, 0); dummy.scale.set(p.len, p.w, p.w); dummy.updateMatrix(); b.o.m.setMatrixAt(i, dummy.matrix); }); b.o.m.instanceMatrix.needsUpdate = true; }
      const on = a.ph === 'work' && !st.rest, c = on ? (t * 0.45) % 1 : 0, sw = on ? ss(0.3, 0.5, c) - ss(0.8, 1, c) : 0; let d = b.back - b.face; d = Math.atan2(Math.sin(d), Math.cos(d)); b.top.rotation.y = b.face + d * sw; b.arm.rotation.z = on ? -0.35 * Math.sin(cl(c / 0.3) * 3.14) + 0.12 : 0.12;
      b.pl.count = Math.round(70 * cl((a.ph === 'work' || a.ph === 'done') ? (a.top - a.in) / a.top / 0.9 : 0) * cl(0.35 + a.top / 6000));
    }
    lo.p.forEach((p, i) => { if (!(st.loose > (i + 0.5) / 60 && !(st.usv != null && st.usv >= p.u))) { lo.m.setMatrixAt(i, HID); return; } dummy.position.set(p.x + Math.sin(t * 0.3 + p.ph) * 0.1, 0.05 + wave(p.x, p.z, t), p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.len, p.w, p.w); dummy.updateMatrix(); lo.m.setMatrixAt(i, dummy.matrix); }); lo.m.instanceMatrix.needsUpdate = true;
    // 배
    let mv = false; const bt = st.boat;
    if (bt.path) { const c = road(bt.path), f = cl(bt.f); c.getPointAt(f, tmp); c.getTangentAt(Math.min(0.999, f), tan); mv = bt.f > 0.002 && bt.f < 0.998; }
    else if (bt.xz) { tmp.set(bt.xz[0] + Math.cos(t * 0.7) * 0.5, 0, bt.xz[1] + Math.sin(t * 0.7) * 0.5); tan.set(-Math.sin(t * 0.7), 0, Math.cos(t * 0.7)); }
    else if (bt.at && bt.at !== 'S') { const b = B[bt.at], u = 0.5 + (st.rest ? 0 : Math.sin(t * 0.8) * 0.2); b.cv.getPointAt(u, tmp); b.cv.getTangentAt(u, tan); if (Math.cos(t * 0.8) < 0 && !st.rest) tan.negate(); tmp.addScaledVector(b.up, bt.at === 'B' ? 0.9 : -0.9); }
    else { tmp.copy(V(DOCK)); tan.set(0, 0, 1); }
    ship.scale.setScalar(P * big); ship.position.set(tmp.x, 0.03 + wave(tmp.x, tmp.z, t), tmp.z); { let d = -Math.atan2(tan.z, tan.x) - ship.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); ship.rotation.y += d * Math.min(1, dt * 7); } wake.visible = mv;
    { const u = st.usv == null ? 0 : cl(st.usv); UL.getPointAt(u, tmp); UL.getTangentAt(Math.min(0.999, u), tan); usv.scale.setScalar(P * 0.9 * big); usv.position.set(tmp.x + (u === 0 || u === 1 ? 0.9 : 0), 0.03 + wave(tmp.x, tmp.z, t), tmp.z); usv.rotation.y = -Math.atan2(tan.z, tan.x); }
    pins.forEach((g, i) => { const s = st.spots?.[i]; g.visible = !!s; if (s) { g.scale.setScalar(0.5 * big); g.position.set(s.x, wave(s.x, s.z, t), s.z); g.children[1].position.y = 1.25 + Math.sin(t * 2.4) * 0.12; } });
    // 경로
    rg.visible = !!st.route;
    if (st.route) {
      const key = st.route.key + (st.route.late.length ? 'x' : '') + JSON.stringify(st.route.spots) + Math.round(big);
      if (key !== rkey) { rkey = key; const m = st.route.late.length ? rm.bad : rm.good, on = st.route.stops.map(s => road(s.path)), lay = (r, mt) => on.map(c => { const o = mesh(new T.TubeGeometry(c, Math.max(12, Math.ceil(c.getLength() / 1.4)), r * cl(big, 1, 4.2), 6), mt, rg, false); o.position.y = 0.25; return o; }); [...tubes, ...pasts].forEach(o => { rg.remove(o); o.geometry.dispose(); }); tubes = lay(0.075, m); pasts = lay(0.1, rm.past); arrows.forEach((a, i) => { a.material = m; a.userData.i = i % on.length; a.userData.road = on[i % on.length]; a.userData.o = Math.floor(i / on.length) / Math.floor(24 / on.length); }); }
      pasts.forEach((o, i) => { const all = o.geometry.index.count, n = Math.floor(all / 36 * (st.trail?.[i] ?? 0)); o.visible = n > 0; o.geometry.setDrawRange(0, n * 36); }); // 배가 지나온 길
      arrows.forEach(a => { a.visible = !(st.trail?.[a.userData.i] >= 1); const c = a.userData.road, u = (a.userData.o + t * 6 / c.getLength()) % 1; c.getPointAt(u, tmp); c.getTangentAt(u, tan); a.scale.setScalar(0.5 * cl(big, 1, 3)); a.position.set(tmp.x, 0.35, tmp.z); a.rotation.y = -Math.atan2(tan.z, tan.x); });
    }
    if (auto) { if (focus === 'usv' || focus === 'ship') view(); const k = snap ? 1 : 1 - Math.exp(-dt * 2.6); cam.position.lerp(goal.p, k); ctl.target.lerp(goal.t, k); snap = false; }
    { const who = focus === 'ship' ? ship.position : focus === 'usv' ? usv.position : null; if (!auto && who && led === focus) { tmp.copy(who).sub(lead).setY(0); cam.position.add(tmp); ctl.target.add(tmp); } led = who ? focus : ''; if (who) lead.copy(who); } // 따라가는 동안 확대하거나 돌려도 배를 놓치지 않는다
    ctl.update();
    if (!auto) { const x = cl(ctl.target.x, x0, x1) - ctl.target.x, z = cl(ctl.target.z, z0, z1) - ctl.target.z; if (x || z) { ctl.target.x += x; cam.position.x += x; ctl.target.z += z; cam.position.z += z; } } // 지도 밖으로 나가지 않는다
    R.render(S, cam);
  }
  const LAB = { A: [B.A.mid, 1.1], B: [B.B.mid, 1.1], C: [B.C.mid, 1.1], dock: [V(DOCK), 1.2], intake: [V(TOWER), 2], dam: [V(DAM.at), 1.4], ...Object.fromEntries(Object.entries(BRIDGE).map(([k, [a, b]]) => [k, [V([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), 1.1]])) };
  /** 화면에서 누른 곳이 배가 갈 수 있는 물이면 지점, 아니면 null. 길 찾기는 sail.js가 한다 */
  const ray = new T.Raycaster(), sea = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const pick = (cx, cy) => {
    const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), cam); const v = ray.ray.intersectPlane(sea, new T.Vector3());
    if (!v) return null;
    const hit = ray.intersectObject(ground)[0]; if (hit && hit.distance < v.distanceTo(cam.position) - 0.5) return null;
    return spotAt(v.x, v.z);
  };
  const project = k => { if (k === 'usv') tmp.copy(usv.position); else if (k === 'ship') tmp.copy(ship.position).setY(ship.scale.x * 2.4); else if (Array.isArray(k)) tmp.set(k[0], 1, k[1]); else { const [p, y] = LAB[k]; tmp.set(p.x, y, p.z); } tmp.project(cam); return tmp.z > 1 ? [-999, -999] : [(tmp.x + 1) / 2 * w, (1 - tmp.y) / 2 * h]; };
  return {
    render, project, pick, zoom, view: k => { focus = k || null; view(); }, side(px) { if (px === side) return; side = px; size(); view(); }, get focus() { return focus; }, get size() { return [w, h]; }, get far() { return cam.position.distanceTo(ctl.target); }, canvas: R.domElement,
    /** React에서 화면이 사라질 때 반드시 호출 (StrictMode에서 캔버스가 두 개 생기는 것을 막음) */
    dispose() { ro.disconnect(); el.removeEventListener('wheel', onWheel, true); el.removeEventListener('pointerdown', onTouch, true); ctl.dispose(); S.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); }); R.dispose(); R.domElement.remove(); },
  };
}

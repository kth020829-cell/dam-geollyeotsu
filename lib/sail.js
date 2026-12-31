// 지도에서 누른 물 위 자리까지 배가 갈 수 있는 길. 물길(LEG)에서 물만 따라가는 가장 짧은 길을 찾는다. 땅과 차단막은 지나지 않는다.
import { BOX, LEG, SITE, grid } from './terrain.js';
const { x0, x1, z0, z1, nx, nz } = BOX, dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, STEP = 0.25, W = Math.floor((x1 - x0) / STEP), H = Math.floor((z1 - z0) / STEP), SAFE = 0.3; // 칸 25m, 차단막에서 떨어질 거리 30m
let G = null;
/** 물가까지 거리. 음수면 물 위(1칸 = 100m) */
export function shore(x, z) {
  G ??= grid().D;
  const u = Math.min(nx - 0.001, Math.max(0, (x - x0) / dx)), v = Math.min(nz - 0.001, Math.max(0, (z - z0) / dz)), i = u | 0, j = v | 0, k = j * (nx + 1) + i, f = u - i, g = v - j;
  return ((G[k] * (1 - f) + G[k + 1] * f) * (1 - g) + (G[k + nx + 1] * (1 - f) + G[k + nx + 2] * f) * g) / 20;
}
const far = (p, a, b) => { const x = b[0] - a[0], z = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + z * t - p[1]); };
/** 차단막 줄. 양 끝은 물가에 묶여 있으므로 100m씩 늘려 틈으로 새지 않게 한다 */
const ROWS = Object.values(SITE).flatMap(s => [s.c, ...(s.c2 ? [s.c2] : [])]).map(l => { const out = (a, b) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / d, a[1] + (a[1] - b[1]) / d]; }; return [out(l[0], l[1]), ...l, out(l.at(-1), l.at(-2))]; });
const bar = p => Math.min(...ROWS.map(l => { let d = 99; for (let i = 1; i < l.length; i++) d = Math.min(d, far(p, l[i - 1], l[i])); return d; }));
/** 두 자리 사이를 곧게 가도 되는지 */
const clear = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1)); for (let i = 0; i <= n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; if (shore(...p) > -0.03 || bar(p) < SAFE * 0.7) return false; } return true; };

/** 물길의 모든 자리에서 물만 따라 퍼져 나가며, 칸마다 가장 가까운 물길 자리와 그리로 가는 다음 칸을 적어 둔다. 처음 한 번만 만든다 */
let net = null;
function build() {
  const N = W * H, wet = new Uint8Array(N), dist = new Float64Array(N).fill(1e9), next = new Int32Array(N).fill(-1), from = new Int32Array(N).fill(-1), at = i => [x0 + (i % W + 0.5) * STEP, z0 + (Math.floor(i / W) + 0.5) * STEP], src = [], heap = [];
  for (let i = 0; i < N; i++) { const p = at(i); wet[i] = shore(...p) < -0.05 && bar(p) > SAFE ? 1 : 0; }
  const up = (d, i) => { let k = heap.push([d, i]) - 1; while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
  const down = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let k = 0; for (; ;) { let m = 2 * k + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[k][0] <= heap[m][0]) break; [heap[k], heap[m]] = [heap[m], heap[k]]; k = m; } } return top; };
  for (const leg in LEG) {
    const l = LEG[leg], acc = [0]; for (let i = 1; i < l.length; i++) acc.push(acc[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    for (let i = 1; i < l.length; i++) for (let t = 0; t < 1; t += 0.12) {
      const p = [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t], c = Math.floor((p[1] - z0) / STEP) * W + Math.floor((p[0] - x0) / STEP), q = at(c), d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (wet[c] && d < dist[c]) { dist[c] = d; from[c] = src.push({ leg, f: Math.min(1, (acc[i - 1] + (acc[i] - acc[i - 1]) * t) / acc.at(-1)), p }) - 1; up(d, c); }
    }
  }
  while (heap.length) {
    const [d, i] = down(); if (d > dist[i] + 1e-6) continue;
    const x = i % W, z = Math.floor(i / W);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      if ((!a && !b) || x + a < 0 || x + a >= W || z + b < 0 || z + b >= H) continue;
      const j = i + b * W + a, e = d + Math.hypot(a, b) * STEP;
      if (wet[j] && (!a || !b || (wet[i + a] && wet[i + b * W])) && e < dist[j] - 1e-6) { dist[j] = e; next[j] = i; from[j] = from[i]; up(e, j); }
    }
  }
  return { at, next, from, src };
}

/** 누른 자리가 배가 갈 수 있는 물이면 지점 { leg, f, off(km), x, z, via }, 아니면 null */
export function spotAt(x, z) {
  if (x < x0 + 1 || x > x1 - 1 || z < z0 + 1 || z > z1 - 1 || shore(x, z) > -0.15) return null;
  net ??= build();
  // 누른 자리 둘레에서 곧게 갈 수 있는 가장 가까운 칸부터 시작한다
  const cx = Math.floor((x - x0) / STEP), cz = Math.floor((z - z0) / STEP), near = [];
  for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) { const i = (cz + b) * W + cx + a; if (cx + a >= 0 && cx + a < W && cz + b >= 0 && cz + b < H && net.from[i] >= 0) near.push([Math.hypot(...net.at(i).map((v, k) => v - [x, z][k])), i]); }
  const hit = near.sort((a, b) => a[0] - b[0]).find(([, i]) => clear([x, z], net.at(i))); if (!hit) return null;
  const { leg, f, p } = net.src[net.from[hit[1]]], way = [[x, z]]; for (let i = hit[1]; i >= 0; i = net.next[i]) way.push(net.at(i)); way.push(p);
  // 곧게 갈 수 있는 곳은 가운데 자리를 뺀다
  const out = [way[0]]; for (let i = 0; i < way.length - 1;) { let j = way.length - 1; while (j > i + 1 && !clear(way[i], way[j])) j--; out.push(way[j]); i = j; }
  const r = v => Math.round(v * 100) / 100, km = out.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - out[i][0], q[1] - out[i][1]), 0) / 10, via = out.slice(1, -1).map(q => [r(q[0]), r(q[1])]);
  return { leg, f: Math.round(f * 1e4) / 1e4, off: r(km), x: r(x), z: r(z), ...(via.length && { via }) };
}

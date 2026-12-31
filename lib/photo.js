// 사진으로 부유물 넓이를 재는 계산. 담당자가 맞춘 네 귀퉁이로 구역을 위에서 본 모습으로 펴고, AI는 칸마다 몇 % 덮였는지만 답한다. 넓이는 여기서 계산한다.
export const COLS = 5, ROWS = 6, DAYS = 7; // 가로 칸, 세로 줄, 이만큼(일)보다 오래된 사진은 받지 않는다
/** i 왼쪽부터, j 카메라에 가까운 줄부터. A1이 가장 가까운 왼쪽 칸 */
export const cellId = (i, j) => 'ABCDE'[i] + (j + 1);
export const CELLS = Array.from({ length: COLS * ROWS }, (_, n) => cellId(n % COLS, Math.floor(n / COLS)));
/** 처음 놓아 두는 네 귀퉁이. 사진의 가로와 세로를 1로 본 자리이고, 가까운 왼쪽, 가까운 오른쪽, 먼 오른쪽, 먼 왼쪽 순서다 */
export const CORNERS = [[0.08, 0.88], [0.92, 0.88], [0.7, 0.45], [0.3, 0.45]];
/** 만든 사진. 부유물을 그린 넓이를 알고 있어 AI의 답과 견줄 수 있다. pct 정답(%), w·l 구역의 가로와 세로(m) */
export const SAMPLE = { src: '/sample-photo.jpg', pct: 62, w: 60, l: 120, corners: [[0.0343, 0.87], [0.9657, 0.87], [0.6331, 0.3856], [0.3669, 0.3856]] };

/** 구역의 (u 왼쪽에서 오른쪽, v 가까운 쪽에서 먼 쪽, 모두 0~1) 자리가 사진의 어디인지. 멀수록 작게 보이는 것까지 맞춰, 나눈 칸의 실제 넓이가 모두 같다 */
export function onto([p, q, r, s]) {
  const dx = [q[0] - r[0], s[0] - r[0], p[0] - q[0] + r[0] - s[0]], dy = [q[1] - r[1], s[1] - r[1], p[1] - q[1] + r[1] - s[1]], det = dx[0] * dy[1] - dx[1] * dy[0];
  const g = (dx[2] * dy[1] - dx[1] * dy[2]) / det, h = (dx[0] * dy[2] - dx[2] * dy[0]) / det;
  const [a, b] = [0, 1].map(n => q[n] - p[n] + g * q[n]), [c, d] = [0, 1].map(n => s[n] - p[n] + h * s[n]);
  return (u, v) => { const k = g * u + h * v + 1; return [(a * u + c * v + p[0]) / k, (b * u + d * v + p[1]) / k]; };
}
/** 구역을 위에서 본 모습으로 편다. 멀리서 눌려 보이던 칸도 같은 크기로 보여, 사진을 그대로 볼 때보다 AI가 훨씬 덜 틀린다. src 사진의 RGBA 값(sw x sh), 돌려주는 것은 W x H의 RGBA 값이고 맨 아래가 가까운 쪽 */
export function flatten(src, sw, sh, corners, W, H) {
  const f = onto(corners), out = new Uint8ClampedArray(W * H * 4), row = sw * 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let n = 0; n < 4; n++) { // 한 점마다 네 자리를 섞어, 가까운 쪽이 줄어들 때 거칠어지지 않게 한다
      const [px, py] = f((x + (n % 2 ? 0.75 : 0.25)) / W, 1 - (y + (n > 1 ? 0.75 : 0.25)) / H), X = Math.min(sw - 1.001, Math.max(0, px * sw - 0.5)), Y = Math.min(sh - 1.001, Math.max(0, py * sh - 0.5)), i = X | 0, j = Y | 0, a = X - i, d = Y - j, o = j * row + i * 4;
      const A = (1 - a) * (1 - d), B = a * (1 - d), C = (1 - a) * d, E = a * d;
      r += src[o] * A + src[o + 4] * B + src[o + row] * C + src[o + row + 4] * E; g += src[o + 1] * A + src[o + 5] * B + src[o + row + 1] * C + src[o + row + 5] * E; b += src[o + 2] * A + src[o + 6] * B + src[o + row + 2] * C + src[o + row + 6] * E;
    }
    const t = (y * W + x) * 4; out[t] = r / 4; out[t + 1] = g / 4; out[t + 2] = b / 4; out[t + 3] = 255;
  }
  return out;
}
/** 네 귀퉁이로 구역을 만들 수 있는지: 사진 안에 있고, 서로 엇갈리거나 움푹하지 않고, 너무 작지 않아야 한다 */
export function fits(c) {
  if (!Array.isArray(c) || c.length !== 4 || !c.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && v >= 0 && v <= 1))) return false;
  const turn = c.map((p, i) => { const q = c[(i + 1) % 4], r = c[(i + 2) % 4]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); });
  const size = Math.abs(c.reduce((a, p, i) => { const q = c[(i + 1) % 4]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return size >= 0.02 && (turn.every(t => t > 1e-4) || turn.every(t => t < -1e-4));
}
/** 적은 길이(m). 1~2,000 사이 숫자가 아니면 null */
export function meters(text) { const t = String(text ?? '').replace(/[,\s]/g, ''), v = Number(t); return /^\d+(\.\d+)?$/.test(t) && v >= 1 && v <= 2000 ? v : null; }

/** 구역이 덮인 비율(%). 칸의 넓이가 모두 같아서 평균을 내면 된다 */
export const share = cells => Math.round(CELLS.reduce((a, id) => a + cells[id], 0) / CELLS.length);
/** 부유물 넓이(㎡). 화면에 보이는 비율로 곱해서, 보이는 숫자끼리 곱한 값과 같다 */
export const areaOf = (cells, w, l) => Math.round(w * l * share(cells) / 100);

/** AI가 쓴 글에서 칸마다의 비율을 읽는다. 하나라도 빠지거나 이상하면 null이고, 채워 넣지 않는다 */
export function readCells(text) {
  try {
    const x = JSON.parse(String(text).match(/\{[\s\S]*\}/)[0]), l = CELLS.map(id => x.cells[id]);
    if (!l.every(v => typeof v === 'number' && v >= 0 && v <= 100)) return null;
    return { cells: Object.fromEntries(CELLS.map((id, i) => [id, Math.round(l[i])])), view: x.view === '안 보임' ? '안 보임' : '보임' };
  } catch { return null; }
}

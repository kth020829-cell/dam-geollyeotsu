// QR 코드 만들기(ISO 18004, 글자 그대로 담기, 오류 보정 M). 주소를 바깥 서비스에 보내지 않으려고 앱 안에서 만든다. 213글자까지 담는다.
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 285 : x << 1; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
/** 크기(1~10)마다 [묶음마다 오류 보정 글자 수, [묶음 수, 자료 글자 수]…] */
const SIZE = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];

function check(data, n) { // 오류 보정 글자
  let g = [1]; for (let i = 0; i < n; i++) g = [...g, 0].map((v, j) => v ^ (j ? mul(g[j - 1], EXP[i]) : 0));
  const r = [...data, ...Array(n).fill(0)]; data.forEach((_, i) => { const k = r[i]; if (k) g.forEach((v, j) => { r[i + j] ^= mul(v, k); }); });
  return r.slice(data.length);
}
const bch = (v, poly, len) => { let d = v << len; const top = x => 32 - Math.clz32(x); while (top(d) >= top(poly)) d ^= poly << (top(d) - top(poly)); return (v << len) | d; };

/** 글을 담은 네모판. true가 검은 칸. mask를 주지 않으면 읽기 가장 쉬운 무늬를 고른다 */
export function qr(text, mask = null) {
  const bytes = [...new TextEncoder().encode(text)], room = v => SIZE[v].slice(1).reduce((s, [n, d]) => s + n * d, 0), lenBits = v => (v < 10 ? 8 : 16);
  const ver = SIZE.findIndex((s, v) => s && 4 + lenBits(v) + bytes.length * 8 <= room(v) * 8); if (ver < 0) throw new Error('QR에 담기에는 글이 너무 길어요');
  const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); }, total = room(ver) * 8;
  put(4, 4); put(bytes.length, lenBits(ver)); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, total - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; data.length < room(ver); i++) data.push(i % 2 ? 17 : 236);
  const [ec, ...groups] = SIZE[ver], blocks = []; let at = 0; for (const [n, d] of groups) for (let i = 0; i < n; i++) { const b = data.slice(at, at += d); blocks.push([b, check(b, ec)]); }
  const out = []; for (const j of [0, 1]) for (let i = 0; i < Math.max(...blocks.map(b => b[j].length)); i++) for (const b of blocks) if (i < b[j].length) out.push(b[j][i]);
  const N = ver * 4 + 17, make = m => {
    const g = Array.from({ length: N }, () => Array(N).fill(null)), set = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) g[r][c] = !!v; };
    for (const [r, c] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) set(r + i, c + j, i >= 0 && i < 7 && j >= 0 && j < 7 && (i % 6 === 0 || j % 6 === 0 || (i > 1 && i < 5 && j > 1 && j < 5)));
    for (const r of ALIGN[ver]) for (const c of ALIGN[ver]) if (g[r][c] === null) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
    for (let i = 8; i < N - 8; i++) { g[6][i] ??= i % 2 === 0; g[i][6] ??= i % 2 === 0; }
    const f = bch(m, 0x537, 10) ^ 0x5412; // 오류 보정 M은 앞의 두 자리가 00
    for (let i = 0; i < 15; i++) { const v = (f >> i) & 1; set(i < 6 ? i : i < 8 ? i + 1 : N - 15 + i, 8, v); set(8, i < 8 ? N - 1 - i : i < 9 ? 15 - i : 14 - i, v); }
    set(N - 8, 8, 1);
    if (ver > 6) { const v = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const b = (v >> i) & 1, r = Math.floor(i / 3), c = i % 3 + N - 11; set(r, c, b); set(c, r, b); } }
    let k = 0, up = true;
    for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < N; i++) { const r = up ? N - 1 - i : i; for (const x of [c, c - 1]) if (g[r][x] === null) { const v = k < out.length * 8 ? (out[k >> 3] >> (7 - (k & 7))) & 1 : 0; k++; g[r][x] = !!(v ^ (MASK[m](r, x) === 0 ? 1 : 0)); } } up = !up; }
    return g;
  };
  if (mask !== null) return make(mask);
  const cost = g => { // 같은 색이 길게 이어지거나 뭉치거나, 한쪽 색이 많으면 읽기 어렵다
    let s = 0; const flip = g[0].map((_, i) => g.map(r => r[i]));
    for (const m of [g, flip]) for (const r of m) { let n = 1; for (let i = 1; i <= N; i++) { if (i < N && r[i] === r[i - 1]) n++; else { if (n > 4) s += n - 2; n = 1; } } const t = r.map(v => (v ? 1 : 0)).join(''); for (const p of ['10111010000', '00001011101']) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) s += 40; }
    for (let r = 1; r < N; r++) for (let c = 1; c < N; c++) if (g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) s += 3;
    return s + Math.floor(Math.abs(g.flat().filter(Boolean).length / N / N * 100 - 50) / 5) * 10;
  };
  return MASK.map((_, m) => make(m)).sort((a, b) => cost(a) - cost(b))[0];
}

// 판단 규칙. 화면, 챗봇, 3D가 모두 이 파일의 계산 결과만 사용한다.
// a: 지금 쌓인 넓이(㎡), r: 1시간에 늘어나는 넓이(㎡, 모르면 null), lim: 한계 면적(㎡), rp: 넘치면 닿을 곳 점수
export const DEF = {
  A: { lim: 5000, reach: '뱃길', rp: 20, a: 4000, r: 200 },
  B: { lim: 20000, reach: '취수구', rp: 30, a: 6000, r: 200 },
  C: { lim: 3000, reach: '없음', rp: 0, a: 900, r: 60 },
};
/** 차단막 이름. 세 곳 모두 지도 자료나 위성사진에서 확인한 실제 자리. 근거는 docs/MAP.md */
export const NAME = { A: '석호', B: '댐 앞', C: '추소' };
const KM = { SA: 31, SB: 1, SC: 32, AB: 32, AC: 5, BC: 33 }; // S = 선착장. 실제 대청호 물길을 따라 잰 거리(km). terrain.js의 LEG와 같은 길
export const km = (p, q) => KM[p + q] ?? KM[q + p];
export const SPEED = 20, WORK = 8, DAY = 24, KEEP = 0.1; // 배 시속 20km, 낮에 하루 한 곳씩 8시간, 10%는 남는다고 가정

/** 가득 찰 때까지 남은 시간. 속도를 모르면 null, 늘지 않으면 Infinity */
export function left(b) {
  if (b.a >= b.lim) return 0;
  if (b.r == null) return null;
  return b.r > 0 ? (b.lim - b.a) / b.r : Infinity;
}

/** 100점 만점. t 시간(또는 찬 정도) + p 닿을 곳 + m 넓이 */
export function score(b) {
  const l = left(b), full = b.a / b.lim;
  const t = l === null ? (full >= 0.8 ? 40 : full >= 0.5 ? 25 : 10) : l <= 12 ? 50 : l <= 48 ? 25 : 0;
  const m = b.a >= 5000 ? 20 : b.a >= 1000 ? 10 : 5;
  return { t, p: b.rp, m, sum: t + b.rp + m };
}
const L = b => left(b) ?? Infinity;
/** 직접 재거나 보고할 때 적을 수 있는 가장 큰 넓이(㎡). 한계를 넘겨 쌓일 수도 있다 */
export const most = b => b.lim * 3;
export const pct = b => Math.round(b.a / b.lim * 100);

/** 알림 단계. 0 정상, 1 주의, 2 긴급 */
export function alertLevel(b) {
  const l = L(b), full = b.a / b.lim;
  return full >= 0.8 || l <= 12 ? 2 : full >= 0.5 || l <= 48 ? 1 : 0;
}
/** 긴급인 이유. 많이 찼지만 천천히 느는 곳은 '47일 남음'과 '긴급'이 어긋나 보이지 않게 풀어 쓴다 */
export const why = b => { const l = L(b); return b.a > b.lim ? `한계를 ${num(b.a - b.lim)}㎡ 넘었어요` : l === 0 ? '가득 찼어요' : l <= 12 ? `${pct(b)}% 찼고 ${fmt(l)} 뒤 가득 차요` : `${pct(b)}% 찼어요. 지금은 ${l === Infinity ? '더 늘지 않지만' : '천천히 늘지만'} 큰비가 오면 금방 넘쳐요`; };
/** 급한 순서: 알림 단계 먼저, 같은 단계면 점수, 점수도 같으면 남은 시간 */
export const rank = bs => Object.keys(bs).sort((x, y) => alertLevel(bs[y]) - alertLevel(bs[x]) || score(bs[y]).sum - score(bs[x]).sum || L(bs[x]) - L(bs[y]));
/** 두 번 연속 기준을 넘었을 때만 알림을 확정한다. levels: 오래된 것부터 */
export const confirmedLevel = levels => (levels.length < 2 ? 0 : Math.min(levels.at(-1), levels.at(-2)));

// 물 위 지점: 담당자가 지도에서 누른 곳. { leg, f, off, x, z } = 가장 가까운 물길(leg)의 f(0~1) 자리에서 off km 떨어진 곳. 이름은 '1', '2', '3'
export const STOP = 1, LIGHT = 10, SPOTS = ['1', '2', '3']; // 지점에 머무는 시간, 하루에 일할 수 있는 시간, 넣을 수 있는 지점. 모두 가정값
export const isSpot = k => SPOTS.includes(k);
/** 갈 곳 이름과 길 이름 */
export const place = k => (isSpot(k) ? `지점 ${k}` : k);
export const route = p => p.ord.map(place).join(' → ');

/** 두 곳 사이의 가장 가까운 물길. 지점에서 물길까지는 via를 차례로 지난다. path는 지도에 그릴 조각: 물길 { leg, a, b }(0~1 구간) 또는 지점 { at: [x, z] } */
export function way(u, v, spots = {}) {
  const ends = k => { const s = spots[k]; return s ? [{ n: s.leg[0], d: s.off + s.f * KM[s.leg], f: 0 }, { n: s.leg[1], d: s.off + (1 - s.f) * KM[s.leg], f: 1 }] : [{ n: k, d: 0 }]; };
  const U = spots[u], V = spots[v], line = (p, q) => (KM[p + q] ? { leg: p + q, a: 0, b: 1 } : { leg: q + p, a: 1, b: 0 });
  const at = s => [[s.x, s.z], ...(s.via ?? [])].map(p => ({ at: p })), out = U ? at(U) : [], end = V ? at(V).reverse() : [], all = [];
  if (U && V && U.leg === V.leg) all.push({ km: U.off + V.off + Math.abs(U.f - V.f) * KM[U.leg], path: [...out, { leg: U.leg, a: U.f, b: V.f }, ...end] });
  for (const x of ends(u)) for (const y of ends(v)) all.push({ km: x.d + y.d + (x.n === y.n ? 0 : km(x.n, y.n)), path: [...out, ...(U ? [{ leg: U.leg, a: U.f, b: x.f }] : []), ...(x.n === y.n ? [] : [line(x.n, y.n)]), ...(V ? [{ leg: V.leg, a: y.f, b: V.f }] : []), ...end] });
  return all.sort((x, y) => x.km - y.km)[0];
}

// 해 뜨고 지는 시각과 해의 자리. 인터넷 없이 날짜로 계산한다(대청댐 기준, 한국 시각)
const LAT = 36.4775, LON = 127.4807, RAD = Math.PI / 180, SUNUP = -0.833;
const solar = date => { const n = (+date - Date.UTC(2000, 0, 1, 12)) / 864e5, g = (357.529 + 0.98560028 * n) * RAD, q = 280.459 + 0.98564736 * n, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD; return { dec: Math.asin(Math.sin(e) * Math.sin(l)), eot: ((((q - ra) % 360) + 540) % 360 - 180) / 15 }; };
/** { rise, set } 0~24시 */
export function sunTimes(date) {
  const noonOf = new Date(Math.floor((+date + 9 * 36e5) / 864e5) * 864e5 + 3 * 36e5), { dec, eot } = solar(noonOf), noon = 12 + 9 - LON / 15 - eot, half = Math.acos((Math.sin(SUNUP * RAD) - Math.sin(LAT * RAD) * Math.sin(dec)) / (Math.cos(LAT * RAD) * Math.cos(dec))) / RAD / 15;
  return { rise: noon - half, set: noon + half };
}
/** 해의 높이 alt(도, 음수면 진 뒤)와 방향 az(북쪽 0, 동쪽 90) */
export function sunPos(date) {
  const { dec, eot } = solar(date), h = ((+date / 36e5) % 24 + LON / 15 + eot - 12) * 15 * RAD, alt = Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(h));
  return { alt: alt / RAD, az: (Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(LAT * RAD) - Math.tan(dec) * Math.cos(LAT * RAD)) / RAD + 180) % 360 };
}
/** 출동 계획에 쓰는 시계. now 승인한 때, rise 해 뜰 때, set 해 질 때 */
export const clockOf = date => { const k = new Date(+date + 9 * 36e5); return { now: k.getUTCHours() + k.getUTCMinutes() / 60, ...sunTimes(date) }; };
/** 출동 후 h시간이 되는 실제 시각을 '오늘 21:05'처럼 적는다. from 승인한 때(ISO), now 지금 */
export function timeText(from, h, now = new Date()) {
  const k = new Date(+new Date(from) + h * 36e5 + 9 * 36e5), day = d => Math.floor(+d / 864e5), gap = day(k) - day(+now + 9 * 36e5), p = n => String(n).padStart(2, '0');
  return `${gap === 0 ? '오늘' : gap === 1 ? '내일' : `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
}

/** 한 순서로 돌았을 때. 해가 지기 전에 다음 곳의 일을 끝낼 수 없으면 다음 날 아침에 출발한다. 차단막은 하루에 한 곳씩 치우게 된다
 *  halts: 그곳으로 가는 길에 멈춘 일들 { A: [{ f, h, open }] }. f(0~1) 자리에서 h시간. open이면 아직 다시 출발하지 않았다
 *  clock: 실제 출동이면 clockOf(승인한 때). 해 뜰 때부터 해 질 때까지만 일하고, 다 못 치우면 그 자리에서 밤을 보낸 뒤 이어서 한다(pause). 없으면 아침에 나가 하루 LIGHT시간 일한다고 본다
 *  fins: 현장이 일을 끝냈다고 알려 온 때 { A: 출동 후 시간 }. 있으면 계산한 끝나는 때 대신 쓴다
 *  @param {any} [clock] */
export function plan(bs, ord, spots = {}, halts = {}, clock = null, fins = {}) {
  let h = 0, d = 0, at = 'S', open = 0; // open 아직 다시 출발하지 않아 넣어 둔 시간. 늦었는지 볼 때는 뺀다
  /** h시간 뒤에 need시간 걸리는 일을 시작할 수 있는 가장 이른 때 */
  const start = need => {
    if (!clock) { const day = Math.floor(h / DAY) * DAY; return h > day && h - day + need > LIGHT ? day + DAY : h; }
    const now = clock.now + h, day = Math.floor(now / DAY) * DAY, rise = day + clock.rise;
    return now < rise + 0.01 ? Math.max(h, rise - clock.now) : now + need > day + clock.set ? rise + DAY - clock.now : h;
  };
  /** arr에 도착해 work시간 일할 때 끝나는 때. 해가 지면 다음 날 아침까지 쉰다 */
  const finish = (arr, work) => {
    if (!clock) return { fin: arr + work };
    const day = Math.floor((clock.now + arr) / DAY) * DAY - clock.now, h0 = Math.max(arr, day + clock.set), h1 = day + DAY + clock.rise;
    return arr + work <= day + clock.set + 0.5 ? { fin: arr + work } : { fin: h1 + work - (h0 - arr), pause: { h0, h1 } }; // 해가 진 뒤 30분까지는 마무리할 수 있다고 본다
  };
  const stops = ord.map(k => {
    const { km: q, path } = way(at, k, spots), work = spots[k] ? STOP : WORK, l = spots[k] ? Infinity : L(bs[k]);
    h = start(q / SPEED + (clock ? Math.min(work, 2) : work)); // 실제 출동은 도착해서 2시간은 일할 수 있을 때 나간다
    const go = h, cuts = halts[k] ?? [], stay = l => l.reduce((x, c) => x + c.h, 0), arr = go + q / SPEED + stay(cuts), sure = arr - (open += stay(cuts.filter(c => c.open))), late = sure > l, spill = late ? (sure - l) * bs[k].r : 0;
    const end = fins[k] === undefined ? finish(arr, work) : { fin: Math.max(arr, fins[k]) };
    d += q; h = end.fin;
    const s = { k, from: at, km: q, path, go, arr, ...end, late, spill, ...(cuts.length && { halt: cuts }) };
    at = k;
    return s;
  });
  const back = clock ? start(way(at, 'S', spots).km / SPEED) : h; // 선착장으로 돌아오기 시작하는 때
  return { ord, key: ord.join(''), km: Math.round(d * 10) / 10, stops, spots, late: stops.filter(s => s.late).map(s => s.k), spill: stops.reduce((x, s) => x + s.spill, 0), end: h, back, clock };
}
/** 모든 순서를 비교. best = 늦지 않는 길 중 가장 짧은 길. 모두 늦으면(ok=false) 넘치는 양이 가장 적은 길
 *  keys: 담당자가 고른 차단막. 고르지 않으면 모든 차단막. spots: 함께 들를 물 위 지점. few: 화면에 보여줄 길 6개까지
 *  @param {any} [clock] */
export function plans(bs, keys = Object.keys(bs), spots = {}, clock = null) {
  const go = [...Object.keys(bs).filter(k => keys.includes(k)), ...Object.keys(spots)];
  const perm = a => (a.length < 2 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])));
  const all = perm(go).map(o => plan(bs, o, spots, {}, clock)).sort((x, y) => x.km - y.km);
  const first = rank(bs).find(k => go.includes(k)), arr = p => p.stops.find(s => s.k === first)?.arr ?? 0, ok = all.filter(p => !p.late.length);
  const best = ok.length ? [...ok].sort((x, y) => x.km - y.km || arr(x) - arr(y))[0] : [...all].sort((x, y) => x.spill - y.spill || x.km - y.km)[0];
  const few = [best, ...all.filter(p => p !== best).sort((x, y) => x.late.length - y.late.length || x.spill - y.spill || x.km - y.km)].slice(0, 6).sort((x, y) => x.km - y.km);
  return { all, best, few, short: all[0], ok: ok.length > 0 };
}

/** 먼저 골라 둘 차단막. 긴급인 곳(없으면 주의인 곳)을 고르고, 그곳들에 닿는 때를 늦추지 않으면 주의인 곳도 함께 넣는다. 급한 곳이 없으면 모두
 *  @param {any} [clock] */
export function suggest(bs, clock = null) {
  const all = rank(bs), lv = n => all.filter(k => alertLevel(bs[k]) === n), hot = lv(2).length ? lv(2) : lv(1);
  if (!hot.length) return all;
  const arr = keys => Object.fromEntries(plans(bs, keys, {}, clock).best.stops.map(s => [s.k, s.arr]));
  let set = hot, was = arr(set);
  for (const k of lv(1).filter(k => !hot.includes(k))) { const now = arr([...set, k]); if (hot.every(x => now[x] <= was[x] + 0.01)) { set = [...set, k]; was = now; } }
  return set;
}

/** 출동 h시간 뒤 차단막 k의 상태. in 차단막 안, out 넘쳐서 퍼진 양, ph wait|over|work|done. 가지 않는 곳은 치우지 않은 채 계속 쌓인다 */
export function amount(bs, p, k, h) {
  const b = bs[k], r = b.r ?? 0, s = p.stops.find(x => x.k === k) ?? { arr: Infinity }, l = L(b);
  const out = Math.max(0, b.a - b.lim) + (Math.max(0, Math.min(h, s.arr) - l) * r || 0);
  if (h < s.arr) return { in: Math.min(b.lim, b.a + r * h), out, ph: out > 0 ? 'over' : 'wait', left: Math.max(0, l - h) };
  const f = Math.min(1, (s.pause && h > s.pause.h0 ? s.pause.h0 - s.arr + Math.max(0, h - s.pause.h1) : h - s.arr) / WORK), top = Math.min(b.lim, b.a + r * s.arr);
  return { in: top * (1 - (1 - KEEP) * f), out, ph: f < 1 ? 'work' : 'done', top };
}
/** 승인한 출동에서 보여줄 차단막 상태. 얼마나 치웠는지는 배 위치로 알 수 없으므로, 완료 보고(left: 남은 넓이)를 받기 전에는 줄이지 않는다. melt: 가정한 출동이라 계산대로 줄어드는 모습을 보여준다 */
export function field(bs, p, k, h, left, melt = false) {
  const a = amount(bs, p, k, h);
  if (a.ph !== 'work' && a.ph !== 'done') return a;
  return left[k] === undefined ? { ...a, in: melt ? a.in : a.top, ph: 'work' } : { ...a, in: left[k], ph: 'done' };
}
/** 실제 출동 중에 지도에 보여줄 상태. 아직 닿지 않았거나 이번에 가지 않는 곳은 새로 받은 값(now)을 그대로 보여준다 */
export function onSite(now, bs, p, k, h, left) {
  const a = field(bs, p, k, h, left), b = now[k];
  return a.ph === 'work' || a.ph === 'done' ? a : { in: Math.min(b.lim, b.a), out: Math.max(0, b.a - b.lim), ph: b.a >= b.lim ? 'over' : 'wait', left: L(b) };
}
/** 다시 촬영한 넓이로 구하는 수거율(%) */
export const recovery = (before, after) => (1 - after / before) * 100;
/** 치운 정도(0~100%). top 치우기 전 넓이, left 남은 넓이 */
export const cleared = (top, left) => (top > 0 ? Math.min(100, Math.max(0, Math.round(recovery(top, left)))) : 0);
/** 치운 정도로 구하는 남은 넓이(㎡) */
export const remain = (top, pct) => Math.round(top * (100 - pct)) / 100;
export const fmt = h => (h === null ? '속도 모름' : h === Infinity ? '늘지 않음' : h < 1 ? Math.round(h * 60) + '분' : h >= 365 * DAY ? '1년 넘게' : h >= 96 ? Math.round(h / DAY) + '일' : (h < 10 ? Math.round(h * 10) / 10 : Math.round(h)) + '시간');
export const num = n => Math.round(n).toLocaleString('ko-KR');
/** 화면과 챗봇이 함께 쓰는 남은 시간 문구 */
export const leftText = b => { const l = left(b); return l === 0 ? '가득 참' : l === null || l === Infinity ? fmt(l) : fmt(l) + ' 남음'; };

/** 출동해도 되는지. ok가 false면 승인 버튼을 잠그고 reasons를 보여준다 */
export function gate(sit) {
  const reasons = [sit.discharging && '방류', sit.rain && '큰비', sit.wind && '강풍', sit.night && '일몰'].filter(Boolean);
  return { ok: !reasons.length, reasons };
}
const PACE = 15; // 빠르게 볼 때 멈춘 1시간을 보여주는 화면 시간(초)
/** 출동 과정을 화면 시간(초)에 맞춰 재생. at(0~1) -> 지난 시간, 며칠째, 밤인지, 배 위치, 멈춰 있으면 멈춘 시간(halt)과 몇 번째 멈춤인지(cut)
 *  wait(left) -> 완료 보고를 아직 받지 못한 첫 차단막에서 배가 기다리는 화면 시간(초). 모두 받았으면 끝나는 시간 */
export function playback(p) {
  const slow = p.gps ? 2 : 1, // 실제 출동은 배 위치를 따라볼 수 있게 이동을 천천히 보여준다
    T = [], end = p.ord.at(-1), home = way(end, 'S', p.spots), xz = k => p.spots?.[k] && [p.spots[k].x, p.spots[k].z];
  p.stops.forEach((s, i) => {
    if (!i && s.go > 0) T.push({ at: 'S', rest: true, h0: 0, h1: s.go, w: 1.2 }); // 해가 뜨기를 기다렸다 나간다
    const was = p.stops[i - 1], w = (1.3 + s.km * 0.24) * slow, leg = { from: s.from, to: s.k, path: s.path }, sail = s.km / SPEED; let f0 = 0, h0 = s.go;
    if (was && s.go > was.fin) T.push({ at: was.k, rest: true, h0: was.fin, h1: s.go, w: 1.2 });
    (s.halt ?? []).forEach((c, cut) => { const h = h0 + sail * (c.f - f0); T.push({ ...leg, f0, f1: c.f, h0, h1: h, w: Math.max(1e-6, w * (c.f - f0)) }, { ...leg, f0: c.f, f1: c.f, halt: true, cut, h0: h, h1: h + c.h, w: Math.max(1e-6, c.h * PACE) }); f0 = c.f; h0 = h + c.h; });
    T.push({ ...leg, f0, f1: 1, h0, h1: s.arr, w: w * (1 - f0) });
    if (s.pause) T.push({ at: s.k, part: true, h0: s.arr, h1: s.pause.h0, w: 1.6 }, { at: s.k, rest: true, h0: s.pause.h0, h1: s.pause.h1, w: 1.2 }, { at: s.k, h0: s.pause.h1, h1: s.fin, w: 1.6 });
    else T.push({ at: s.k, h0: s.arr, h1: s.fin, w: isSpot(s.k) ? 1.4 : 3.1 });
  });
  if (p.back > p.end) T.push({ at: end, rest: true, h0: p.end, h1: p.back, w: 1.2 });
  T.push({ from: end, to: 'S', path: home.path, f0: 0, f1: 1, h0: p.back, h1: p.back + home.km / SPEED, w: 3 * slow });
  const still = x => x.rest || x.halt, seconds = T.reduce((a, x) => a + x.w, 0), sea = T.reduce((a, x) => a + (still(x) ? 0 : x.w), 0);
  let sum = 0; const ends = []; for (const x of T) { sum += x.w; if (x.at && !x.rest && !x.part && !isSpot(x.at)) ends.push({ k: x.at, s: sum }); }
  /** 멈춰 있지 않은 구간을 잘게 나눈 때(0~1). 오래 멈춘 출동에서도 배가 움직인 때를 빠뜨리지 않는다 */
  const marks = () => { let s = 0; return [...T.flatMap(x => { const n = still(x) ? 1 : 60, l = Array.from({ length: n }, (_, i) => (s + x.w * i / n) / seconds); s += x.w; return l; }), 1]; };
  return { seconds, marks, parts: T.map(x => ({ w: x.w, kind: still(x) ? 'rest' : x.path ? 'sail' : 'work' })), wait(left) { const e = ends.find(x => left[x.k] === undefined); return e ? e.s - 0.001 : seconds; },
  /** 화면 시간 w(초)에서 실제로 dh시간이 지난 뒤의 화면 시간 */
  after(w, dh) {
    let i = 0, s = 0, d = dh; while (i < T.length - 1 && w >= s + T[i].w) s += T[i++].w;
    let f = (w - s) / T[i].w;
    for (; ;) { const len = T[i].h1 - T[i].h0, rest = len * (1 - f); if (d < rest) return s + T[i].w * (f + d / len); d -= rest; s += T[i].w; f = 0; if (++i === T.length) return seconds; }
  }, at(t) {
    let w = Math.min(1, Math.max(0, t)) * seconds, i = 0, sailed = 0;
    while (i < T.length - 1 && w > T[i].w) { if (!still(T[i])) sailed += T[i].w; w -= T[i++].w; }
    const g = T[i], f = Math.min(1, w / g.w), hours = g.h0 + (g.h1 - g.h0) * f;
    return { hours, day: Math.floor((hours + (p.clock?.now ?? 0)) / DAY) + 1, night: !!g.rest, halt: g.halt ? hours - g.h0 : null, cut: g.cut ?? null, sail: (sailed + (still(g) ? 0 : f * g.w)) / sea, boat: g.path ? { from: g.from, to: g.to, path: g.path, f: g.f0 + (g.f1 - g.f0) * f } : { at: g.at, xz: xz(g.at) } };
  } };
}

const FILM = { sail: 3.6, work: 6.5, rest: 1 };
/** 시뮬레이션 모드의 화면 시간(초). 이동은 짧게, 치우는 때는 길게 보여 부유물이 줄어드는 모습이 잘 보인다. at(초) -> playback의 at에 재생 t(0~1)를 더한 값 */
export function reel(p) {
  const pb = playback(p), L = pb.parts.map(x => ({ w: x.w, s: FILM[x.kind] })), seconds = L.reduce((n, x) => n + x.s, 0);
  return { seconds, at(sec) {
    let r = Math.min(seconds, Math.max(0, sec)), w = 0, i = 0;
    while (i < L.length - 1 && r > L[i].s) { r -= L[i].s; w += L[i++].w; }
    const t = sec >= seconds ? 1 : (w + L[i].w * Math.min(1, r / L[i].s)) / pb.seconds;
    return { ...pb.at(t), t };
  } };
}

/** 담당자가 이번 길에서 뺀 곳. 배가 돌아올 때까지 넘칠 양(out)을 함께 준다 */
export const skipped = (bs, p) => rank(bs).filter(k => !p.ord.includes(k)).map(k => ({ k, out: amount(bs, p, k, playback(p).at(1).hours).out }));

/** 무인선. 수거선이 차단막을 치우는 동안 물길을 한 바퀴 돌며 흩어진 부유물을 모은다. 밤에는 멈춘다. 모두 팀의 가정값 */
export const USV = { name: '무인선 1호', loose: 340, use: 70 }; // 흩어진 부유물 넓이(㎡), 한 바퀴에 쓰는 배터리(%)
const usvOf = s => {
  const u = Math.min(1, s.sail * 1.1), got = Math.min(1, Math.max(0, (u - 0.12) / 0.76)); // 지도에서 부유물이 놓인 구간과 같다
  return { u, ph: u >= 1 ? 'home' : s.night ? 'rest' : u < 0.12 ? 'go' : u < 0.88 ? 'work' : 'back', got: Math.round(USV.loose * got), battery: Math.round(100 - USV.use * u), hours: s.hours, day: s.day };
};
/** 재생 t(0~1)일 때 무인선 상태. ph: go 이동, work 수거, rest 밤이라 멈춤, back 복귀, home 도착 */
export const usvAt = (p, t) => usvOf(playback(p).at(t));
/** 한 번 출동하는 동안의 기록. 오래된 것부터 { t, hours, day, text } */
export function usvLog(p) {
  const pb = playback(p), out = [], TEXT = { go: '선착장에서 출발', work: '흩어진 부유물 수거 시작', rest: '해가 져서 물 위에서 멈춤', back: '수거를 마치고 복귀 시작', home: '선착장에 도착' };
  let was = '';
  for (const t of pb.marks()) {
    const s = usvOf(pb.at(t));
    if (s.ph !== was) out.push({ t, hours: s.hours, day: s.day, text: s.ph === 'rest' && s.u === 0 ? '선착장에서 해가 뜨기를 기다림' : was === 'rest' && s.ph !== 'home' && s.u > 0.001 ? '날이 밝아 다시 시작' : TEXT[s.ph] });
    was = s.ph;
  }
  return out;
}
/** 배가 가는 곳 이름 */
export const port = k => (k === 'S' ? '선착장' : isSpot(k) ? place(k) : `${k} 차단막`);
/** 차단막을 치우는 수거선이 지금 하는 일 */
export function shipText(p, t) {
  const { boat, night, halt } = playback(p).at(t), name = port;
  return boat.path ? `${name(boat.from)}에서 ${name(boat.to)}${boat.to === '1' || boat.to === '2' ? '로' : '으로'} ${halt === null ? '이동 중' : '가다가 멈춤'}` : night ? (boat.at === 'S' ? '선착장에서 아침을 기다리는 중' : `${name(boat.at)} 앞에서 밤새 대기`) : `${name(boat.at)} 수거 중`;
}

// 실제 출동. 배에 GPS 단말이 없어서 계획대로 계산한 위치를 쓴다. 단말이 보낸 위치와 시각을 받으면 trip()에 넣는 값만 바꾼다
export const OPEN = 400 * DAY, NOTICE = 10 / 60, SLOW = 1; // 다시 출발하기 전까지 넣어 두는 멈춘 시간, 이만큼(시간) 늦으면 표시하고, 보고가 이만큼 늦으면 알린다. 모두 가정값
/** 출동의 화면 시간(초). 실제 출동은 승인한 뒤 지난 시간에, 가정한 출동은 mark(ISO)에 from초였던 때부터 맞춘다. 어느 기기에서 보아도 같다. t: 지금(밀리초) */
export function secAt(run, t) {
  const pb = playback(run.plan), end = run.live ? pb.wait(run.live.left) : pb.seconds; // 승인한 출동은 완료 보고를 받아야 다음 곳으로 간다
  return Math.min(end, run.fast ? (run.from ?? 0) + Math.max(0, t - +new Date(run.mark ?? run.at)) / 1000 : pb.after(0, Math.max(0, t - +new Date(run.at)) / 36e5));
}
/** 승인한 길을 배를 따라가는 출동으로 바꾼다. halts: 가는 길에 멈춘 일, fins: 완료 보고를 받은 때 */
export const track = (bs, p, halts = p.halts ?? {}, fins = p.fins ?? {}) => ({ ...plan(bs, p.ord, p.spots, halts, p.clock, fins), halts, fins, gps: true });
/** 멈춤 신고: 화면 시간 w(초)에 이동 중인 배를 그 자리에 멈춘다. 다시 출발했다고 알릴 때까지 멈춰 있다. 이동 중이 아니거나 이미 멈춰 있으면 그대로 둔다 */
export function stall(bs, p, w) {
  const pb = playback(p), { boat, halt } = pb.at(w / pb.seconds), cuts = p.halts[boat.to] ?? [];
  return !boat.path || boat.to === 'S' || halt !== null || cuts.at(-1)?.open ? p : track(bs, p, { ...p.halts, [boat.to]: [...cuts, { f: Math.min(0.98, Math.max(0.02, cuts.at(-1)?.f ?? 0, boat.f)), h: OPEN, open: true }] });
}
/** 다시 출발: 멈춰 있던 시간을 그때까지로 정한다. 2분 안에 다시 누르면 잘못 누른 것으로 보고 지운다 */
export function resume(bs, p, w) {
  const pb = playback(p), { boat, halt } = pb.at(w / pb.seconds), cuts = p.halts[boat.to] ?? [], c = cuts.at(-1);
  return halt === null || !c?.open ? p : track(bs, p, { ...p.halts, [boat.to]: [...cuts.slice(0, -1), ...(halt < 2 / 60 ? [] : [{ f: c.f, h: halt }])] });
}
/** 출동 후 h시간까지 가는 길에 멈춘 시간의 합 */
export const lost = (p, h) => p.stops.reduce((sum, s) => { let from = s.go; for (const c of s.halt ?? []) { sum += Math.min(c.h, Math.max(0, h - from - c.f * s.km / SPEED)); from += c.h; } return sum; }, 0);
/** 화면 시간 w(초)의 출동 현황. base 승인한 길, p 멈춘 일까지 넣은 길, left 완료 보고로 받은 넓이
 *  ph: move 이동, halt 멈춤, work 작업, report 완료 보고 기다림, rest 밤이라 대기, back 복귀, home 도착
 *  km, eta 다음 곳까지 남은 거리와 시간, halt 이번 길에서 멈춘 일, top 치우기 전 넓이, pct 작업한 시간으로 계산한 치운 정도(%). rows의 rate는 완료 보고로 받은 치운 정도(%)
 *  gone 승인한 뒤 실제로 지난 시간. wait 끝날 때가 지났는데 완료 보고가 오지 않은 시간 */
export function trip(bs, base, p, w, left = {}, gone = 0) {
  const pb = playback(p), { hours, day, night, halt, cut, boat } = pb.at(w / pb.seconds), to = boat.path ? boat.to : null, cuts = p.halts[to] ?? [], stuck = halt !== null, past = stuck ? [...cuts.slice(0, cut), { f: cuts[cut].f, h: halt }] : cuts;
  const q = stuck ? track(bs, p, { ...p.halts, [to]: past }) : p; // 멈춰 있는 동안은 지금 바로 다시 출발한다고 보고 도착 시각을 구한다
  const rows = q.stops.map((s, i) => ({ k: s.k, plan: base.stops[i].arr, arr: s.arr, slip: s.arr - base.stops[i].arr, spill: s.spill, top: bs[s.k] ? Math.round(amount(bs, p, s.k, hours).top ?? 0) : 0, rate: left[s.k] === undefined ? null : cleared(amount(bs, p, s.k, Infinity).top, left[s.k]), ph: (isSpot(s.k) ? hours >= s.fin : left[s.k] !== undefined) ? 'done' : hours >= s.arr ? 'work' : s.k === to ? 'go' : 'wait' }));
  const ph = w >= pb.seconds ? 'home' : stuck ? 'halt' : to ? (to === 'S' ? 'back' : 'move') : night ? 'rest' : !isSpot(boat.at) && left[boat.at] === undefined && w >= pb.wait(left) ? 'report' : 'work';
  const km = to ? (to === 'S' ? way(boat.from, 'S', p.spots).km : p.stops.find(s => s.k === to).km) * (1 - boat.f) : 0, a = bs[boat.at] ? amount(bs, p, boat.at, hours) : { top: 0, in: 0 };
  return { ph, to, at: boat.at ?? null, km, eta: km / SPEED, rows, halt: past.length ? { h: stuck ? halt : past.reduce((x, c) => x + c.h, 0), on: stuck } : null, wait: ph === 'report' ? Math.max(0, gone - hours) : 0, hours, day, night, top: Math.round(a.top), pct: cleared(a.top, a.in) };
}

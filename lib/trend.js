// 부유물 발생 추이, 7일 예측, 조기대응, 녹조 예측, 지금 차단막 추정.
// 실측은 수문 운영 정보와 부유물 수거현황이고, 여기서 계산한 값은 모두 '추정'이다. 식과 가정값은 이 파일에만 둔다.
import { ALGAE, BLOOM, DEBRIS, FLOW, FLOW_UP, RECENT, LAST, THIS, WATER, YEARS } from './history.js';
import { DEF, alertLevel, most, sunTimes } from './sim.js';

const sum = a => a.reduce((s, v) => s + v, 0), mean = a => sum(a) / a.length, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), DAY = 864e5;
/** 부유물이 크게 늘기 시작하는 유입량(㎥/초). 200~1000을 비교해 지난 자료를 가장 잘 맞힌 값 */
export const BIG = 500;
export const over = q => Math.max(0, q - BIG);
/** 가정값: 부유물 1톤이 덮는 넓이(㎡), 차단막마다 걸리는 비율 */
export const AREA = 5, SHARE = { A: 0.6, B: 0.25, C: 0.15 };
/** 한국 날짜 'YYYY-MM-DD' */
export const ymd = d => new Date(+d + 9 * 36e5).toISOString().slice(0, 10);

const line = rows => { const mx = mean(rows.map(r => r[0])), my = mean(rows.map(r => r[1])), k = sum(rows.map(r => (r[0] - mx) * (r[1] - my))) / sum(rows.map(r => (r[0] - mx) ** 2)); return { base: my - k * mx, k }; };
/** 한 해 발생량(톤) = base + k × (500㎥/초를 넘은 유입의 합). check: 한 해씩 빼고 맞혀 본 결정계수, miss: 그때 평균 오차(톤) */
export function fit(debris = DEBRIS, years = YEARS) {
  const rows = debris.filter(([y]) => years[y]).map(([y, t]) => [years[y].over, t]), m = line(rows), my = mean(rows.map(r => r[1]));
  const err = rows.map((r, i) => { const o = line(rows.filter((_, j) => j !== i)); return r[1] - o.base - o.k * r[0]; });
  return { ...m, n: rows.length, check: 1 - sum(err.map(e => e * e)) / sum(rows.map(r => (r[1] - my) ** 2)), miss: mean(err.map(Math.abs)) };
}
/** 유입량 q인 날 하루에 생기는 부유물(톤) */
export const tonDay = (q, m) => Math.max(0, m.base) / 365 + m.k * over(q);
/** 연도별 발생량. 발표된 해는 실측, 그 뒤는 유입량으로 추정. extra: 올해처럼 아직 묶이지 않은 해의 { over, n(지난 날 수) }
 *  @param {any} [extra] */
export function yearly(m, debris = DEBRIS, extra = THIS) {
  const known = Object.fromEntries(debris.map(([y, t, cost]) => [y, { t, cost }])), last = Math.max(...debris.map(r => r[0]));
  return Object.entries({ ...YEARS, ...extra }).map(([y, v]) => [+y, v]).filter(([y]) => known[y] || y > last).sort((a, b) => a[0] - b[0])
    .map(([y, v]) => (known[y] ? { y, t: known[y].t, cost: known[y].cost, real: true } : { y, t: Math.round((m.base * (v.n ? v.n / 365 : 1) + m.k * v.over) / 10) * 10, real: false }));
}

/** 내일의 유입량. l: 오래된 것부터 { q, rain }(20일 넘게), rain: 그날 비(mm). 어제 유입, 이틀 비, 땅이 젖은 정도로 구한다. up: 상류 용담댐의 하루 평균 방류(모르면 null) */
function step(l, rain, up = null) {
  const n = l.length, y = l[n - 1], two = rain + y.rain, wet = cl(sum(Array.from({ length: 18 }, (_, j) => (l[n - 3 - j]?.rain ?? 0) * 0.9 ** j)) / 150);
  const x = [1, y.q, rain, y.rain, rain * two / 100, y.rain * two / 100, y.rain * wet, rain * wet], w = up === null ? FLOW : (x.push(up), FLOW_UP);
  return Math.max(5, sum(x.map((v, i) => v * w[i])));
}
/** 앞으로의 비(mm)로 하루하루 유입량을 이어서 예측한다. 용담댐 방류는 첫날에만 넣는다. 그 뒤 방류는 알 수 없고, 이어진다고 보면 오히려 더 틀린다
 *  @param {number | null} [up] */
export function inflow(past, rains, up = null) { const l = [...past], out = []; for (const rain of rains) { const q = step(l, rain, out.length ? null : up); l.push({ q, rain }); out.push(q); } return out; }

/** 지금 차단막에 쌓인 넓이 추정. 잰 값(measured)이 있으면 그 뒤에 늘어난 만큼 더하고, 없으면 최근 30일에 걸린 양으로 본다. 추정은 한계까지만 늘리고, 직접 잰 값이 한계를 넘으면 그대로 둔다 */
export function barriers(days, m, measured = {}, now = new Date()) {
  const rate = tonDay(mean(days.slice(-1).map(d => d.q)), m);
  return Object.fromEntries(Object.entries(DEF).map(([k, b]) => {
    const from = Math.max(+now - 30 * DAY, measured[k] ? +new Date(measured[k].at) : 0), c = SHARE[k] * AREA;
    const got = sum(days.map(d => { const s = +new Date(`${d.d}T00:00:00+09:00`); return tonDay(d.q, m) * Math.max(0, Math.min(+now, s + DAY) - Math.max(from, s)) / DAY; }));
    return [k, { ...b, a: Math.round(Math.min(most(b), Math.max(measured[k]?.a ?? 0, Math.min(b.lim, (measured[k]?.a ?? 0) + got * c)))), r: Math.round(rate * c / 24 * 10) / 10 }];
  }));
}

// 출동을 막는 기준. 모두 가정값이라 현장 기준으로 바꿔야 한다. 방류는 발전만 할 때의 최대(2016~2025년 자료에서 약 260㎥/초)를 넘으면 수문을 연 것으로 본다
export const LIMIT = { out: 270, rain: 5, wind: 10, gust: 15 };
/** 실제 자료로 만든 지금 상황 */
export function situation(now, m, measured = {}, at = new Date()) {
  const w = now.weather, h = hourOf(at), s = sunTimes(at);
  return { bs: barriers(now.days, m, measured, at), rain: !!w && w.rain >= LIMIT.rain, wind: !!w && (w.wind >= LIMIT.wind || w.gust >= LIMIT.gust), discharging: now.dam.outflow >= LIMIT.out, night: h < s.rise || h > s.set, live: true };
}
const hourOf = d => { const k = new Date(+d + 9 * 36e5); return k.getUTCHours() + k.getUTCMinutes() / 60; };

export const STAGE = ['평상', '준비', '대비'];
/** 상류 이원대교 유량이 두 시간 이어서 이 값(㎥/초)을 넘으면 큰물이 내려온다고 본다. 지난 자료로 확인한 결과는 history.js의 FLOOD_CHECK */
export const FLOOD = 400;
/** 지금 상류에서 큰물이 내려오는지. 4시간 넘게 지난 값으로는 판단하지 않는다 */
export function flooding(now, at = new Date()) {
  const [a, b] = (now.river?.list ?? []).slice(-2);
  return !!b && a.flow >= FLOOD && b.flow >= FLOOD && +new Date(b.at) - +new Date(a.at) <= 36e5 && +at - +new Date(b.at) < 4 * 36e5;
}
/** 7일 예측과 조기대응. plus: 예보에 더해 이틀 동안 올 비(mm)를 가정할 때 */
export function outlook(now, m, bs, plus = 0, at = new Date()) {
  const fc = now.fc.slice(0, 7).map((d, i) => ({ ...d, rain: d.rain + (i < 2 ? plus / 2 : 0) })), qs = inflow(now.days, fc.map(d => d.rain), now.up?.day ?? null);
  const days = fc.map((d, i) => ({ d: d.d, rain: d.rain, temp: d.temp, q: Math.round(qs[i]), ton: tonDay(qs[i], m) })), ton = sum(days.map(d => d.ton)), peak = Math.max(0, ...qs);
  const rains = [now.days.at(-1)?.rain ?? 0, ...fc.map(d => d.rain)], two = Math.max(0, ...fc.map((_, i) => rains[i] + rains[i + 1])), flood = flooding(now, at), stage = flood || two >= 70 || peak >= BIG ? 2 : two >= 30 || peak >= 300 ? 1 : 0;
  const bars = Object.keys(bs).map(k => { let a = bs[k].a, day = null; days.forEach((d, i) => { a = Math.max(a, Math.min(bs[k].lim, a + d.ton * SHARE[k] * AREA)); if (day === null && alertLevel({ ...bs[k], a, r: 0 }) === 2) day = i; }); return { k, now: bs[k].a, then: Math.round(a), pct: Math.round(a / bs[k].lim * 100), day }; });
  return { days, ton: Math.round(ton), peak: Math.round(peak), two: Math.round(two * 10) / 10, stage, flood, bars, first: [...bars].sort((a, b) => (a.day ?? 99) - (b.day ?? 99) || b.pct - a.pct)[0]?.k };
}
/** 조기대응 방안 */
export function actions(o, month) {
  const near = o.bars.filter(b => b.day !== null), day = n => (n === 0 ? '오늘' : n === 1 ? '내일' : `${n}일 뒤`);
  const first = near.length ? near.sort((a, b) => a.day - b.day).map(b => `${b.k} 차단막은 ${day(b.day)} 80%를 넘을 것으로 보여요. 그 전에 비워 주세요.`) : [];
  if (o.flood) return ['상류에서 큰물이 내려오고 있어요. 배와 사람을 안전한 곳에 두고, 차단막 줄이 버티는지 지켜봐 주세요.', ...first, '수거선, 굴삭기, 덤프트럭을 미리 배치하고 쌓아 둘 곳을 비워 주세요.', '물이 줄면 바로 나갈 수 있게 출동 준비를 해 주세요.'];
  if (o.stage === 2) return [...first, '비가 오기 전에 A 석호 차단막부터 비우고, 줄과 부표를 점검해 주세요.', '수거선, 굴삭기, 덤프트럭을 미리 배치하고 쌓아 둘 곳을 비워 주세요.', '비가 그친 다음 날 아침에 바로 나갈 수 있게 출동 준비를 해 주세요.'];
  if (o.stage === 1) return [...first, '차단막 줄과 부표를 점검하고, 장비 부족을 확인해 주세요.', '예보가 이틀 70mm를 넘으면 대비 단계로 올라가요.'];
  return [...first, month >= 4 && month <= 6 ? '큰물이 몰리는 7~9월 전에 차단막을 비우고 장비를 정비해 주세요.' : month >= 7 && month <= 9 ? '큰물이 몰리는 때예요. 예보를 날마다 확인해 주세요.' : '큰물이 드문 때예요. 차단막과 배를 수리하기 좋아요.', '이틀 비 예보가 30mm를 넘으면 준비 단계로 알려 드려요.'];
}

export const RISK = ['낮음', '주의', '높음'];
/** 상수원 구간 조류경보 기준(남조류 세포/mL). 두 번 이어서 넘으면 그 단계다. 물환경보전법 시행령 별표 3 */
const CELLS = [1000, 10_000, 1_000_000];
export const ALGAL = ['기준 미만', '관심', '경계', '대발생'];
/** 녹조 가능성이 이만큼이면 '주의', '높음'. 지난 자료에서 20%로 자르면 기준을 넘은 때의 92%를, 50%로 자르면 79%를 미리 알렸다 */
const CHANCE = [0.2, 0.5];
/** 마지막으로 잰 날부터 2주 뒤, 남조류가 관심 기준(1,000세포/mL)을 넘을 가능성. 잰 남조류와 물 온도, 2주 평균 기온(지난 7일과 예보 7일)으로 구한다.
 *  지점마다 { name, at, cells, chl, temp, stage 지금 단계, p 가능성(0~1. 계산할 수 없으면 null) }. 잰 값이 없으면 null */
export function bloom(now, at = new Date()) {
  const air = [...(now.temps ?? []), ...(now.fc ?? []).map(d => d.temp)], today = ymd(at);
  const sites = (now.algae ?? []).filter(s => s.list.length).map(s => {
    const last = s.list.at(-1), low = Math.min(last.cells, (s.list.at(-2) ?? last).cells), old = (new Date(today) - new Date(last.at)) / DAY;
    const z = BLOOM[0] + BLOOM[1] * Math.log10(last.cells + 1) + BLOOM[2] * last.temp / 10 + BLOOM[3] * (air.length ? mean(air) : 0) / 10;
    return { name: s.name, ...last, stage: CELLS.filter(c => low >= c).length, p: air.length && old <= 28 ? 1 / (1 + Math.exp(-z)) : null };
  });
  if (!sites.length) return null;
  const rank = s => (s.stage || (s.p ?? 0) >= CHANCE[1] ? 2 : (s.p ?? 0) >= CHANCE[0] ? 1 : 0), top = [...sites].sort((a, b) => rank(b) - rank(a) || (b.p ?? 0) - (a.p ?? 0) || b.cells - a.cells)[0];
  const due = ymd(+new Date(`${top.at}T00:00:00+09:00`) + 14 * DAY);
  return { sites, top, level: rank(top), when: due > today ? due : today };
}
/** 가능성을 글로 */
export const chance = p => (p < 0.01 ? '1% 미만' : p > 0.99 ? '99% 이상' : `${Math.round(p * 100)}%`);
export function waterTips(level) {
  if (level === 2) return ['차단막의 부유물을 먼저 걷어 내 물속에서 썩지 않게 해 주세요.', '취수탑 앞 물을 더 자주 재고, 조류 차단막과 물순환 장치를 확인해 주세요.'];
  if (level === 1) return ['쌓인 부유물을 일주일 안에 걷어 내 주세요.', '추소처럼 물이 고이는 곳부터 물 색을 살펴봐 주세요.'];
  return ['녹조가 생길 가능성이 낮아요. 정기 수질 측정을 이어 가 주세요.'];
}
/** 총인 등급. 환경정책기본법의 호수 생활환경 기준(mg/L) */
export const tpGrade = v => ['매우 좋음', '좋음', '약간 좋음', '보통', '약간 나쁨', '나쁨', '매우 나쁨'][[0.01, 0.02, 0.03, 0.05, 0.1, 0.15].filter(c => v > c).length];

/** 연결되지 않았을 때 쓰는 마지막 값
 *  @returns {any} */
export const saved = () => ({ dam: { name: '대청댐', ...LAST, source: '지난 값' }, weather: null, days: RECENT.map(([d, q, out, rain]) => ({ d, q, out, rain })), fc: [], temps: [], debris: DEBRIS, extra: THIS, debrisLive: false, algae: ALGAE, water: WATER, up: null, river: null });

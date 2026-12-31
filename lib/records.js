// 여러 기기가 함께 쓰는 기록과, 기록을 바꾸는 규칙. 화면(lib/api.ts)과 서버(lib/server/store.ts)가 같은 규칙을 쓴다.
// 화면은 바꿀 일(op)을 먼저 자기 기록에 적용해 바로 보여주고, 서버가 같은 일을 적용한 결과를 받아 맞춘다. 같은 일을 두 번 적용해도 결과가 같다.
import { firstGear, readGear } from './gear.js';
import { DAYS } from './photo.js';
import { dispatch, summary } from './report.js';
import { readSituation } from './server/guard.js';
import { DEF, SPOTS, amount, cleared, clockOf, km, most, num as comma, place, plan, playback, port, remain, resume, route, secAt, stall, timeText, track } from './sim.js';

const K = Object.keys(DEF), HOUR = 36e5, num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n, iso = v => typeof v === 'string' && v.length < 40 && Number.isFinite(Date.parse(v));
/** 치운 정도를 무엇으로 알았는지: 사진을 AI가 읽음, 작업한 시간으로 계산, 사람이 고침 */
const WAYS = ['photo', 'time', 'hand'];
const area = (k, v) => K.includes(k) && num(v, 0, most(DEF[k])), obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), list = x => (Array.isArray(x) ? x : []);
const pick = (o, f) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => f(k, v)));

export const BLANK = { measured: {}, run: null, dispatches: [], checks: [], repairs: [], gear: null, notes: [] };

// ── 저장된 값 확인. 모양이 깨진 것은 건너뛰어, 하나가 망가져도 화면이 멈추지 않게 한다
const spotOk = s => K.concat('S').some(a => K.some(b => a + b === s?.leg && km(a, b))) && num(s.f, 0, 1) && num(s.off, 0, 50) && num(s.x, -500, 500) && num(s.z, -500, 500) && (s.via === undefined || (Array.isArray(s.via) && s.via.length <= 300 && s.via.every(p => Array.isArray(p) && p.length === 2 && p.every(v => num(v, -500, 500)))));
const cutOk = c => num(c?.f, 0, 1) && num(c.h, 0, 1e5);
/** 진행 중인 출동. { at, by, ord, spots, sit, clock, fast, from, mark, halts, fins, left, how }. 이상하면 null */
export function readRun(x) {
  const r = obj(x), sit = readSituation(r.sit), spots = pick(r.spots, (k, v) => SPOTS.includes(k) && spotOk(v)), ord = list(r.ord), c = r.clock;
  if (!iso(r.at) || !str(r.by, 30) || !sit || !ord.length || ord.length > 6 || new Set(ord).size !== ord.length || !ord.every(k => K.includes(k) || spots[k])) return null;
  if (c != null && !['now', 'rise', 'set'].every(k => num(c[k], 0, 24))) return null;
  const run = {
    at: r.at, by: r.by, ord, spots: pick(spots, k => ord.includes(k)), sit, clock: c ? { now: c.now, rise: c.rise, set: c.set } : null, fast: r.fast === true || !c, from: num(r.from, 0, 1e9) ? r.from : 0, mark: iso(r.mark) ? r.mark : r.at,
    halts: pick(r.halts, (k, v) => ord.includes(k) && Array.isArray(v) && v.length < 50 && v.every(cutOk)), fins: pick(r.fins, (k, v) => ord.includes(k) && num(v, 0, 1e5)), left: pick(r.left, (k, v) => ord.includes(k) && area(k, v)), how: pick(r.how, (k, v) => ord.includes(k) && WAYS.includes(v)),
  };
  try { playback(viewRun(run).plan); return run; } catch { return null; }
}
/** 화면이 쓰는 모양(Run)으로 바꾼다 */
export function viewRun(r) {
  const bs = r.sit.bs, base = plan(bs, r.ord, r.spots, {}, r.clock);
  return { at: r.at, fast: r.fast, from: r.from, mark: r.mark, plan: track(bs, base, r.halts, r.fins), live: { base, left: r.left, how: r.how ?? {}, sit: r.sit, by: r.by } };
}
const barOk = b => K.includes(b?.k) && [b.lim, b.before, b.after, b.out].every(v => num(v, 0, 1e9)) && typeof b.left === 'string' && ['done', 'work', 'wait', 'over', 'skip'].includes(b.ph) && (b.rate === undefined || num(b.rate, 0, 100)) && (b.how === undefined || WAYS.includes(b.how));
const OK = {
  dispatches: r => iso(r?.at) && str(r.by, 30) && str(r.route, 100) && str(r.best, 100) && str(r.summary, 3000) && ['완료', '중단'].includes(r.result) && [r.km, r.hours, r.got, r.battery].every(v => num(v, 0, 1e6)) && Array.isArray(r.bars) && r.bars.every(barOk) && list(r.spots).every(s => SPOTS.includes(s?.k)),
  checks: c => iso(c?.at) && str(c.by, 30) && Array.isArray(c.bad) && c.bad.every(b => str(b, 30)) && typeof c.memo === 'string',
  repairs: r => str(r?.id, 80) && iso(r.at) && str(r.by, 30) && str(r.part, 30) && typeof r.memo === 'string' && (!r.doneAt || (iso(r.doneAt) && str(r.doneBy, 30))),
  gear: g => str(g?.id, 80) && !!readGear(g).gear && (g.sample === true || (iso(g.at) && str(g.by, 30))),
  notes: n => str(n?.id, 80) && iso(n.at) && str(n.by, 30) && str(n.text, 500) && (!n.readAt || (iso(n.readAt) && str(n.readBy, 30))),
};
const MAX = { dispatches: 50, checks: 50, repairs: 200, notes: 100 }, KEY = { dispatches: 'at', checks: 'at', repairs: 'id', notes: 'id' };
export function tidy(x) {
  const s = obj(x);
  return {
    measured: pick(s.measured, (k, m) => area(k, m?.a) && iso(m.at) && str(m.by, 30)), run: readRun(s.run), gear: Array.isArray(s.gear) ? s.gear.filter(OK.gear).slice(0, 200) : null,
    ...Object.fromEntries(Object.keys(MAX).map(k => [k, list(s[k]).filter(OK[k]).slice(0, MAX[k])])),
  };
}

// ── 기록을 바꾸는 규칙
/** 출동을 끝내거나 멈추고 기록과 보고서를 남긴다. end: 담당자가 '출동 마치기'를 눌러 완료로 남기는 것인지 */
function finish(s, t, note, end = false) {
  const v = viewRun(s.run), rec = dispatch(s.run.sit, v.plan, t, { at: s.run.at, by: s.run.by, note, left: s.run.left, how: v.live.how, end });
  return { ...s, run: null, dispatches: s.dispatches.some(d => d.at === rec.at) ? s.dispatches : [{ ...rec, summary: summary(rec), ai: false }, ...s.dispatches].slice(0, MAX.dispatches) };
}
/** 배가 선착장에 돌아왔으면 출동을 마친다. now: 지금(밀리초) */
export function settle(s, now) {
  if (!s.run) return s;
  const v = viewRun(s.run);
  return secAt(v, now) >= playback(v.plan).seconds - 1e-6 ? finish(s, 1) : s;
}
/** 여러 기기의 기록 합치기. 이 브라우저에만 있던 예전 기록을 서버로 옮길 때 한 번 쓴다 */
function merge(s, more) {
  const m = tidy(more), both = k => { const id = KEY[k], had = new Set(s[k].map(x => x[id])); return [...s[k], ...m[k].filter(x => !had.has(x[id]))].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, MAX[k]); };
  return { measured: { ...m.measured, ...pick(s.measured, (k, v) => !m.measured[k] || Date.parse(v.at) >= Date.parse(m.measured[k].at)) }, run: s.run ?? m.run, gear: s.gear ?? m.gear, ...Object.fromEntries(Object.keys(MAX).map(k => [k, both(k)])) };
}

/** op: { id, type, at 일어난 때(ISO), by 한 사람, … }. 맞지 않는 일이면 기록을 그대로 돌려준다 */
export function apply(s, op) {
  if (!iso(op?.at) || !str(op.by, 30) || !str(op.id, 80)) return s;
  const r = s.run, t = Date.parse(op.at), { by, at } = op;
  /** 진행 중인 바로 그 출동에 대한 일인지 */
  const on = () => (r && op.run === r.at ? { v: viewRun(r), w: secAt(viewRun(r), t) } : null);
  /** 가정한 출동은 바뀐 순간의 화면 시간에 다시 맞춘다 */
  const put = (more, w) => ({ ...s, run: { ...r, ...more, ...((r.fast || more.fast) && { from: w, mark: at }) } });
  switch (op.type) {
    case 'start': { // 승인. 실제 출동은 연습하던 가정 출동을 멈추고 시작한다
      const real = op.sit?.live === true, run = readRun({ at, by, ord: op.ord, spots: op.spots, sit: op.sit, clock: real ? clockOf(new Date(at)) : null });
      if (!run || (r && !(r.fast && real))) return s;
      return { ...(r ? finish(s, on2(r, t), '실제 출동이 시작되어 멈춤') : s), run };
    }
    case 'report': { // 완료 보고. 치운 정도(pct, %)를 받아 남은 넓이를 계산한다. 다 치우지 못했어도 된다. 예전 화면은 남은 넓이(v, ㎡)를 보냈다. 이미 보고한 곳이면 값만 고친다
      const x = on(), k = op.k, by100 = num(op.pct, 0, 100);
      if (!x || !r.ord.includes(k) || !K.includes(k)) return s;
      const v = by100 ? remain(amount(r.sit.bs, x.v.plan, k, Infinity).top, op.pct) : op.v, way = by100 && WAYS.includes(op.how) ? op.how : 'hand';
      if (!area(k, v)) return s;
      const more = { left: { ...r.left, [k]: v }, how: { ...r.how, [k]: way } };
      const next = r.left[k] === undefined ? put({ ...more, ...(!r.fast && { fins: { ...r.fins, [k]: Math.max(0, t - Date.parse(r.at)) / HOUR } }) }, x.w) : { ...s, run: { ...r, ...more } };
      return r.fast ? next : { ...next, measured: { ...s.measured, [k]: { a: Math.round(v), at, by, ...(way === 'photo' && { photo: true }), ...(way === 'time' && { time: true }) } } };
    }
    case 'halt': { const x = on(), p = x && stall(r.sit.bs, x.v.plan, x.w); return !x || p === x.v.plan ? s : put({ halts: p.halts }, x.w); }
    case 'resume': { const x = on(), p = x && resume(r.sit.bs, x.v.plan, x.w); return !x || p === x.v.plan ? s : put({ halts: p.halts }, x.w); }
    case 'hurry': { const x = on(); return !x || r.fast ? s : put({ fast: true, sit: { ...r.sit, live: undefined } }, x.w); }
    case 'stop': { const x = on(); return x ? finish(s, Math.min(0.999999, x.w / playback(x.v.plan).seconds), String(op.note ?? '').slice(0, 100)) : s; }
    case 'end': { // 다 돌지 않았어도 완료 보고를 한 곳(지점이면 들른 곳)이 있으면 여기서 마치고 '완료'로 남긴다
      const x = on(); if (!x) return s;
      const pb = playback(x.v.plan), f = Math.min(0.999999, x.w / pb.seconds), h = pb.at(f).hours;
      return x.v.plan.stops.some(q => r.left[q.k] !== undefined || (r.spots[q.k] && h >= q.fin)) ? finish(s, f, undefined, true) : s;
    }
    case 'summary': return str(op.text, 3000) ? { ...s, dispatches: s.dispatches.map(d => (d.at === op.rec ? { ...d, summary: op.text, ai: true } : d)) } : s;
    case 'measure': { // 늦게 도착한 옛 값이 새 값을 덮지 않게 한다
      const shot = iso(op.shot) ? Date.parse(op.shot) : NaN, when = shot <= t && t - shot <= DAYS * 24 * HOUR ? new Date(shot).toISOString() : at; // 사진으로 잰 값은 찍은 때의 넓이로 본다
      const got = pick(op.list, (k, v) => area(k, v) && !(s.measured[k] && Date.parse(s.measured[k].at) > Date.parse(when)));
      return { ...s, measured: { ...s.measured, ...Object.fromEntries(Object.entries(got).map(([k, a]) => [k, { a, at: when, by, ...(op.photo === true && { photo: true }) }])) } };
    }
    case 'check': { // 이상이 있는 곳은 수리할 곳으로 함께 올린다. 이미 올라가 있으면 다시 올리지 않는다
      const c = { at, by, bad: list(op.bad), memo: String(op.memo ?? '').slice(0, 300) };
      if (!OK.checks(c) || s.checks.some(x => x.at === at)) return s;
      return { ...s, checks: [c, ...s.checks].slice(0, MAX.checks), repairs: [...c.bad.filter(part => !s.repairs.some(x => x.part === part && !x.doneAt)).map((part, i) => ({ id: `${op.id}-${i}`, at, by, part, memo: c.memo })), ...s.repairs].slice(0, MAX.repairs) };
    }
    case 'fix': return str(String(op.work ?? '').trim(), 200) ? { ...s, repairs: s.repairs.map(x => (x.id === op.repair && !x.doneAt ? { ...x, doneAt: at, doneBy: by, work: op.work.trim() } : x)) } : s;
    case 'gear': { // id가 비어 있으면 새 장비
      const g = readGear(obj(op.gear)).gear, old = s.gear ?? firstGear();
      if (!g) return s;
      const next = { ...g, id: g.id || op.id, at, by, sample: false };
      return { ...s, gear: old.some(o => o.id === next.id) ? old.map(o => (o.id === next.id ? next : o)) : [...old, next].slice(0, 200) };
    }
    case 'ungear': return { ...s, gear: (s.gear ?? firstGear()).filter(g => g.id !== op.gid) };
    case 'note': { const n = { id: op.id, at, by, text: String(op.text ?? '').trim(), urgent: op.urgent === true }; return !OK.notes(n) || s.notes.some(x => x.id === n.id) ? s : { ...s, notes: [n, ...s.notes].slice(0, MAX.notes) }; }
    case 'read': return { ...s, notes: s.notes.map(n => (list(op.ids).includes(n.id) && !n.readAt && n.by !== by ? { ...n, readAt: at, readBy: by } : n)) };
    case 'unnote': return { ...s, notes: s.notes.filter(n => !(n.id === op.nid && n.by === by && !n.readAt)) }; // 내가 남기고 아직 아무도 보지 않은 것만 지운다
    case 'import': return merge(s, op.state);
    default: return s;
  }
}
const on2 = (r, t) => { const v = viewRun(r); return Math.min(0.999999, secAt(v, t) / playback(v.plan).seconds); };

/** 현장 작업자가 할 수 있는 일. 승인, 중단, 출동 마치기는 담당자만 한다 */
export const FIELD = ['report', 'halt', 'resume', 'measure', 'note', 'read', 'unnote'];

/** 기록이 a에서 b로 바뀌면서 생긴 일을 알리는 글. 내가 한 일도, 다른 기기에서 한 일도 같은 글로 알린다 */
export function news(a, b) {
  const x = a.run, y = b.run, out = [], add = (kind, text, k) => out.push({ kind, text, k });
  if (y && x?.at !== y.at) {
    const v = viewRun(y), first = v.plan.stops[0];
    add('start', `${y.by}가 ${y.ord.length > 1 ? `${route(v.plan)} 순서로` : `${port(y.ord[0])} 한 곳으로`} 출동을 승인했어요. ${y.clock ? `첫 도착은 ${timeText(y.at, first.arr)} 예정이에요.` : '가정한 상황이라 빠르게 보여 드려요.'}`);
  }
  if (x && y && x.at === y.at) {
    for (const k of y.ord) {
      if (y.left[k] !== undefined && y.left[k] !== x.left[k]) { const p = cleared(amount(y.sit.bs, viewRun(y).plan, k, Infinity).top, y.left[k]); add('report', x.left[k] === undefined ? `${port(k)} 완료 보고를 받았어요. ${p}% 치웠고 약 ${comma(y.left[k])}㎡가 남았어요.` : `${port(k)}의 치운 정도를 ${p}%로 고쳤어요. 약 ${comma(y.left[k])}㎡가 남았어요.`, k); }
      const p = x.halts[k]?.at(-1)?.open, q = y.halts[k]?.at(-1)?.open;
      if (q && !p) add('halt', '수거선이 멈췄다는 신고를 받았어요. 다시 출발하면 눌러 주세요.', k); else if (p && !q) add('resume', '수거선이 다시 출발했어요.', k);
    }
  }
  const r = x && x.at !== y?.at && b.dispatches.find(d => d.at === x.at);
  if (r) {
    const did = r.bars.filter(q => q.ph === 'done'), skip = r.bars.filter(q => q.ph === 'skip'), over = r.bars.filter(q => q.out > 0);
    add('end', [r.early ? '출동을 마치고 완료로 기록했어요.' : r.result === '완료' ? '배가 선착장에 돌아왔어요.' : `출동을 중단했어요.${r.note ? ` 이유는 '${r.note}'이에요.` : ''}`, did.length && `치운 정도는 ${did.map(q => `${q.k} ${q.rate ?? cleared(q.before, q.after)}%`).join(', ')}예요.`, r.spots.some(s => s.done) && `물 위 ${r.spots.filter(s => s.done).map(s => place(s.k)).join(', ')}에 들렀어요.`, skip.length && `이번에 가지 않은 곳은 ${skip.map(q => q.k).join(', ')}예요.`, over.length && `${over.map(q => `${q.k}에서 약 ${comma(q.out)}㎡`).join(', ')}가 넘쳤어요.`, '보고서를 써 두었어요. 출동기록에서 볼 수 있어요.'].filter(Boolean).join(' '));
  }
  return out;
}

/** 예전에 이 브라우저에만 저장하던 모양을 지금 모양으로 바꾼다. get: 이름으로 저장된 값을 읽는 함수 */
export function fromOld(get) {
  const o = obj(get('run')), v = obj(o.run), p = obj(v.plan), cuts = Object.fromEntries(Object.entries(obj(p.halts)).map(([k, h]) => [k, [h].flat()]));
  const run = v.live && { at: v.at, by: v.live.by, ord: p.ord, spots: p.spots, sit: v.live.sit, clock: p.clock, fast: v.fast, from: o.sec, mark: num(o.saved, 1, 1e14) ? new Date(o.saved).toISOString() : undefined, halts: cuts, fins: p.fins, left: v.live.left };
  return tidy({ measured: get('measured'), run: v.fast ? null : run, dispatches: get('dispatches'), checks: get('usv-checks'), repairs: get('usv-repairs'), gear: get('gear'), notes: get('handover') });
}

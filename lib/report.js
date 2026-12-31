// 출동기록 한 건과 보고서. 숫자는 sim.js로 계산한 값만 쓴다. LLM은 '요약' 문장만 대신 쓴다.
import { USV, alertLevel, amount, cleared, field, fmt, leftText, lost, num, place, plans, playback, rank, route, usvAt, usvLog } from './sim.js';
const spotNames = l => l.map(s => place(s.k)).join(', '), seen = (r, done) => (r.spots ?? []).filter(s => s.done === done), full = b => Math.round(b.before / b.lim * 100), names = l => l.map(b => b.k).join(', ');
const way = r => (r.route.includes('→') ? `${r.route} 순서로` : r.route.length > 1 ? `${r.route} 한 곳으로` : `${r.route} 차단막 한 곳으로`);
/** 실제 출동인지. 실제 출동의 보고서에는 연결되지 않은 무인선의 계산값을 적지 않는다 */
export const isReal = r => r.assumed === false;
export const usvText = r => (isReal(r) ? '무인선과 통신이 연결되지 않아 모은 양과 배터리는 기록하지 못했습니다.' : `흩어진 부유물 ${num(r.got)}㎡를 모았습니다. 걸린 시간 ${fmt(r.hours)}, 남은 배터리 ${r.battery}%.`);
/** 차단막 넓이가 어디서 온 값인지 */
export const HOW = { photo: 'AI가 사진으로 추정', time: '작업 시간으로 계산', hand: '현장에서 확인' };
const hows = r => r.bars.filter(b => b.how).map(b => `${b.k} ${HOW[b.how]}`).join(', ');
export const basis = r => `${hows(r) && `치운 정도: ${hows(r)}. `}${isReal(r) ? `${hows(r) ? '' : '치운 곳의 출동 후 넓이는 현장 보고 값이고, '}나머지 넓이는 유입량으로 추정한 값입니다.` : '가정한 상황으로 계산한 값입니다.'}`;
export const when = iso => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** 진행 t(0~1)에서 끝난 출동을 기록으로 만든다. 배가 돌아왔거나 담당자가 '출동 마치기'를 눌렀으면(end) 완료, 아니면 중단. left: 현장이 완료 보고로 보낸 남은 넓이, how: 그 값을 무엇으로 알았는지 */
export function dispatch(sit, p, t, { at, by, note, left, how = {}, end = false }) {
  const u = usvAt(p, t), home = u.ph === 'home', ok = home || end, h = playback(p).at(home ? 1 : t).hours, best = plans(sit.bs, p.ord, p.spots, p.clock).best, all = rank(sit.bs), first = all[0], cut = p.ord.filter(k => sit.bs[k]);
  const spots = p.stops.filter(s => !sit.bs[s.k]).map(s => ({ k: s.k, done: h >= s.fin }));
  const halt = lost(p, h) || undefined; // 수거선이 가는 길에 멈춘 시간
  const bars = [...cut, ...all.filter(k => !cut.includes(k))].map(k => { const b = sit.bs[k], a = left ? field(sit.bs, p, k, h, left) : amount(sit.bs, p, k, h); return { k, lim: b.lim, before: b.a, left: leftText(b), level: alertLevel(b), after: Math.round(a.in), out: Math.round(a.out), ph: cut.includes(k) ? a.ph : 'skip', ...(left?.[k] !== undefined && a.ph === 'done' && { rate: cleared(a.top, left[k]), ...(how[k] && { how: how[k] }) }) }; }); // skip: 담당자가 이번 출동에서 뺀 곳
  return { at, by, route: route(p), km: p.km, best: route(best), first, result: ok ? '완료' : '중단', ...(ok && !home && { early: true }), note: ok ? undefined : note, got: u.got, battery: u.battery, hours: home ? usvLog(p).at(-1).hours : h, halt, checked: !!left || undefined, bars, spots, assumed: !sit.live };
}

/** 규칙으로 쓴 요약. LLM이 없거나 실패해도 항상 이 글이 있다 */
export function summary(r) {
  const did = r.bars.filter(b => b.ph === 'done').map(b => b.k), skip = r.bars.filter(b => b.ph === 'skip'), rest = r.bars.filter(b => b.ph !== 'done' && b.ph !== 'skip').map(b => b.k), over = r.bars.filter(b => b.out > 0), f = r.bars.find(b => b.k === r.first), went = seen(r, true), missed = seen(r, false), rates = r.bars.filter(b => b.ph === 'done' && b.rate !== undefined);
  return [
    r.early ? `${way(r)} 출동해 ${did.length ? `차단막 ${did.length}곳을 치우고 ` : ''}${fmt(r.hours)} 만에 마쳤습니다.` : r.result === '완료' ? `${way(r)} ${r.km}km를 돌${did.length ? `며 차단막 ${did.length}곳을 치웠` : '았'}습니다.` : `${way(r)} 출동했지만 ${fmt(r.hours)} 만에 멈췄습니다.${r.note ? ` 이유는 '${r.note}'입니다.` : ''} ${rest.length ? `${did.length ? `${did.join(', ')}는 치웠고 ` : ''}${rest.join(', ')}는 다 치우지 못했습니다.` : missed.length ? (did.length ? '차단막 작업은 모두 마쳤습니다.' : '') : did.length ? '차단막 작업은 모두 마쳤고, 배가 돌아오는 중이었습니다.' : '배가 돌아오는 중이었습니다.'}`.trim(),
    rates.length && `치운 정도는 ${rates.map(b => `${b.k} ${b.rate}%`).join(', ')}입니다.`,
    r.early && rest.length && `${rest.join(', ')}는 이번에 다 치우지 못했습니다.`,
    went.length && `물 위 ${spotNames(went)}에 들렀습니다.`,
    missed.length && `물 위 ${spotNames(missed)}에는 들르지 못했습니다.`,
    r.halt && `수거선이 가는 길에 ${fmt(r.halt)} 멈췄습니다.`,
    f && `출동할 때 가장 급한 곳은 ${f.k}로, ${full(f)}% 찼고 ${f.left === '가득 참' ? '이미 가득 찬' : f.left === '늘지 않음' ? '더 늘지는 않는' : `${f.left.replace(' 남음', '')} 뒤면 가득 차는`} 상태였습니다.`,
    skip.length && `${names(skip)}는 담당자가 이번 출동에서 뺐습니다.`,
    over.length ? `${over.map(b => `${b.k}에서 약 ${num(b.out)}㎡`).join(', ')}가 넘쳐서 퍼졌습니다.` : '넘친 곳은 없었습니다.',
    !isReal(r) && `무인선은 흩어진 부유물 ${num(r.got)}㎡를 모았습니다.`,
  ].filter(Boolean).join(' ');
}
const MOST = 85; // 치운 정도가 이보다 낮으면 더 치울지 정하게 한다. 가정값
/** 이어서 할 일 */
export function todo(r) {
  const rest = r.bars.filter(b => b.ph !== 'done' && b.ph !== 'skip').map(b => b.k), skip = r.bars.filter(b => b.ph === 'skip'), some = r.bars.filter(b => b.ph === 'done' && b.rate < MOST), blind = r.bars.filter(b => b.how === 'time'), out = r.bars.reduce((s, b) => s + b.out, 0);
  return [
    rest.length && `다 치우지 못한 ${rest.join(', ')} 차단막에 다시 출동해야 합니다.`,
    some.length && `${some.map(b => `${b.k}에 남은 약 ${num(b.after)}㎡`).join(', ')}를 더 치울지 정해야 합니다.`,
    seen(r, false).length && `들르지 못한 ${spotNames(seen(r, false))}에 다시 갈지 정해야 합니다.`,
    skip.length && `이번에 가지 않은 ${names(skip)} 차단막에 언제 갈지 정해야 합니다.`,
    out > 0 && `넘쳐서 퍼진 부유물 약 ${num(out)}㎡를 더 치워야 합니다.`,
    r.halt && '수거선이 멈춘 이유를 확인해 주세요.',
    !isReal(r) && r.got < USV.loose && `무인선이 모으지 못한 흩어진 부유물이 약 ${num(USV.loose - r.got)}㎡ 남아 있습니다.`,
    r.route !== r.best && `추천 길(${r.best})과 다른 길로 출동했습니다. 이유를 확인해 주세요.`,
    !isReal(r) && r.battery < 50 && `무인선 배터리가 ${r.battery}%입니다. 다음 출동 전에 충전해야 합니다.`,
    isReal(r) && blind.length ? `${names(blind)}는 작업 시간으로 계산한 값이라, 사진을 찍어 남은 양을 확인해 주세요.` : !r.checked && '차단막을 다시 촬영해 남은 양을 확인해 주세요.',
  ].filter(Boolean);
}
export const PH = { done: '치움', work: '치우는 중 멈춤', wait: '가지 못함', over: '가지 못함', skip: '가지 않음' };
/** 복사해서 붙여 넣을 글 */
export function reportText(r) {
  return [
    `부유물 수거 출동 보고서${isReal(r) ? '' : ' (가정한 상황)'}`, `출동: ${when(r.at)}`, `담당: ${r.by}`, `결과: ${r.result}`, '',
    '1. 요약', r.summary ?? summary(r), '',
    '2. 차단막', ...r.bars.map(b => `- ${b.k}: ${num(b.before)}㎡(${full(b)}%) → ${num(b.after)}㎡, ${b.rate === undefined ? PH[b.ph] : `${b.rate}% 치움`}${b.out ? `, ${num(b.out)}㎡ 넘침` : ''}`), ...(r.spots ?? []).map(s => `- ${place(s.k)}: ${s.done ? '들름' : '들르지 못함'}`), `* ${basis(r)}`, '',
    `3. ${USV.name}`, `- ${usvText(r)}`, '',
    '4. 이어서 할 일', ...todo(r).map(x => `- ${x}`),
  ].join('\n');
}

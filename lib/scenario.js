// 상황 가정과 방울이의 규칙 답변. AI 없이 알아듣는다. 글로 상황을 넣으면 순위, 알림, 길이 바뀐다.
import { DEF, NAME, alertLevel, clockOf, fmt, gate, left, leftText, most, num, place, plans, rank, score, suggest } from './sim.js';
import { ALGAL, FLOOD, RISK, STAGE, actions, bloom, chance, fit, flooding, outlook, tpGrade, waterTips, yearly } from './trend.js';
const copy = o => JSON.parse(JSON.stringify(o)), K = ['A', 'B', 'C'], LV = ['정상', '주의', '긴급'];
const make = (over = {}, flags = {}) => { const bs = copy(DEF); for (const k in over) Object.assign(bs[k], over[k]); return { bs, rain: false, discharging: false, wind: false, night: false, ...flags }; };
/** 가정해 볼 때의 처음 상황 */
export const start = () => make();
/** 먼저 갈 곳만 도는 길. 출동 준비 창이 처음에 골라 두는 곳과 같다. 실제 상황이면 지금 시각부터 해가 떠 있는 동안만 움직이고, 가정이면 아침에 나간다 */
const roads = sit => { const clock = sit.live ? clockOf(new Date()) : null; return plans(sit.bs, suggest(sit.bs, clock), {}, clock); };
/** '석호', '댐 앞', '추소'라고 불러도 알아듣는다 */
const alias = t => t.replace(/(?:A\s*)?석호리?/g, 'A').replace(/(?:B\s*)?댐\s*앞/g, 'B').replace(/(?:C\s*)?추소리?/g, 'C');

/** 버튼으로 가정해 보는 상황 */
export const PRESETS = [
  { id: 'calm', name: '평소', sit: () => make({ A: { a: 500, r: 0 }, B: { a: 1500, r: 0 }, C: { a: 300, r: 0 } }) },
  { id: 'rain', name: '큰비가 오는 중', sit: () => make({ A: { a: 2600, r: 400 }, B: { a: 3500, r: 400 }, C: { a: 500, r: 120 } }, { rain: true }) },
  { id: 'after', name: '비가 그친 뒤', sit: () => make() },
  { id: 'b', name: 'B가 갑자기 급해짐', sit: () => make({ A: { r: 20 }, B: { r: 1200 } }) },
  { id: 'all', name: '세 곳이 모두 급함', sit: () => make({ B: { a: 14000, r: 1200 }, C: { a: 2400, r: 200 } }) },
  { id: 'gate', name: '방류 시작', sit: () => make({}, { discharging: true }) },
];

const val = s => { // 4,800 / 4800 / 4천800 / 1만 2천
  let m = s.match(/^(\d+(?:\.\d+)?)만(?:(\d+)천)?(\d+)?/); if (m) return m[1] * 1e4 + (m[2] || 0) * 1e3 + +(m[3] || 0);
  m = s.match(/^(\d+(?:\.\d+)?)천(\d+)?/); if (m) return m[1] * 1e3 + +(m[2] || 0);
  return parseFloat(s);
};
const N = '(\\d+(?:\\.\\d+)?(?:만(?:\\d+천)?\\d*|천\\d*)?)', TIMES = { 두: 2, 세: 3, 네: 4, 다섯: 5 };

/** 글에서 상황을 읽어 새 상황을 만든다. changes가 비어 있으면 알아듣지 못한 것 */
export function parse(text, sit) {
  const next = copy(sit), changes = [], add = c => changes.push(c), t = alias(text).replace(/,(?=\d)/g, '').replace(/(\d)\s+(만|천)/g, '$1$2').replace(/(만|천)\s+(\d)/g, '$1$2').toUpperCase();
  if (/처음으로|초기화|리셋|원래대로|기본 상황|지금 상황으로|실제 상황으로/.test(t)) return { next: start(), changes: ['지금 실제 상황으로 돌아왔어요'], reset: true };
  delete next.live; // 글로 바꾼 상황은 가정이다
  const no = '(?:이|가|을|를|은|는|도)?\\s*(?:끝|종료|멈|그치|그쳤|그친|안|없|잦아|약해)';
  if (/방류/.test(t)) { const v = !new RegExp('방류' + no).test(t); if (!/방류량|방류.*(됐|했)(어|나)\?/.test(t)) { next.discharging = v; add(v ? '방류를 시작했어요' : '방류가 끝났어요'); } }
  if (/강풍|바람|태풍/.test(t)) { const v = !new RegExp('(?:강풍|바람|태풍)' + no).test(t); next.wind = v; add(v ? '바람이 강해졌어요' : '바람이 잦아들었어요'); }
  const R = '(?:^|[\\s.,])(?:큰\\s?비|비|폭우|호우|장마|소나기)';
  if (new RegExp(R + '(?:가|도|는)?\\s*(?:많이|세게|계속|더|와|오|온|내|쏟|$|끝|멈|그치|그쳤|그친|안)').test(t)) {
    const v = !new RegExp(R + no).test(t);
    if (v !== next.rain) for (const k of K) next.bs[k].r = Math.round(v ? next.bs[k].r * 2 || 100 : next.bs[k].r / 2);
    next.rain = v; add(v ? '큰비가 와서 쌓이는 속도를 두 배로 봤어요' : '비가 그쳐서 쌓이는 속도를 절반으로 봤어요');
  }
  if (/해가 (지|졌|진)|밤이|밤에|밤 |어두워|야간/.test(t)) { next.night = true; add('해가 졌어요'); }
  if (/아침|해가 (뜨|떴)|날이 밝|낮이/.test(t)) { next.night = false; add('날이 밝았어요'); }

  // 'A 4800 ... B 두 배 ...'처럼 이름이 나온 곳부터 다음 이름까지를 한 묶음으로 읽는다
  const hits = [...t.matchAll(/(^|[^A-Z])([ABC])(?![A-Z])|(모두|전부|세 곳|다 같이)/g)], parts = hits.map((m, i) => ({ ks: m[2] ? [m[2]] : K, s: t.slice(m.index + m[0].length, hits[i + 1]?.index ?? t.length) }));
  for (let i = parts.length - 2; i >= 0; i--) if (/^\s*(랑|와|하고|,|이랑|과)?\s*$/.test(parts[i].s)) parts[i].s = parts[i + 1].s; // 'A랑 B 가득 찼어'
  for (const { ks, s } of parts) for (const k of ks) {
    const b = next.bs[k], a0 = b.a, r0 = b.r; let s2 = s, m;
    if ((m = s2.match(new RegExp('(?:시간당|(?:1|한)?\\s*시간에)\\s*' + N)) || s2.match(new RegExp(N + '\\s*(?:㎡|M2|제곱미터)?\\s*씩')))) { b.r = val(m[1]); s2 = s2.replace(m[0], ' '); }
    else if ((m = s2.match(/(\d+(?:\.\d+)?|두|세|네|다섯)\s*배/))) { b.r = Math.round((b.r || 50) * (TIMES[m[1]] || +m[1])); s2 = s2.replace(m[0], ' '); }
    if ((m = s2.match(/(\d+(?:\.\d+)?)\s*(?:%|퍼센트|프로)/))) b.a = b.lim * m[1] / 100;
    else if ((m = s2.match(new RegExp(N + '\\s*(?:㎡|M2|제곱미터|만큼|까지|이?\\s*쌓)')))) b.a = val(m[1]);
    else if (/거의\s*(다|가득|꽉)?\s*(찼|차)/.test(s2)) b.a = b.lim * 0.9;
    else if (/가득|꽉|다 찼|넘쳤|넘치기|넘칠/.test(s2)) b.a = b.lim;
    else if (/절반|반쯤|반 정도/.test(s2)) b.a = b.lim * 0.5;
    else if (/비었|비워|치웠|깨끗/.test(s2)) { b.a = b.lim * 0.1; b.r = 0; }
    if (/안 늘|멈췄|멈춤|그대로/.test(s2)) b.r = 0;
    else if (b.r === r0 && /급해|빨라|빨리|갑자기/.test(s2)) b.r = Math.max(b.r, Math.ceil(Math.max(b.lim - b.a, b.lim * 0.05) / 6 / 10) * 10);
    b.a = Math.round(Math.min(most(b), Math.max(0, b.a)));
    if (b.a < a0 && !b.r) add(`${k}를 치워서 ${num(b.a)}㎡만 남았어요`);
    else if (b.a !== a0) add(`${k}에 ${num(b.a)}㎡ 쌓였어요 (${Math.round(b.a / b.lim * 100)}%)`);
    if (b.r !== r0 && !(b.a < a0 && !b.r)) add(b.r ? `${k}가 1시간에 ${num(b.r)}㎡씩 늘어요` : `${k}는 더 늘지 않아요`);
  }
  return { next, changes };
}

const path = p => p.ord.join(' → ');
const day = iso => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', hour12: false });
const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
export const SKY = { clear: '맑음', cloud: '구름 많음', overcast: '흐림', fog: '안개', rain: '비', sleet: '진눈깨비', snow: '눈', storm: '천둥번개' };
/** 댐 수문, 날씨, 추이를 요약한 사실 */
function outside(sit, now) {
  const m = fit(now.debris), o = outlook(now, m, sit.bs), w = now.weather, d = now.dam, q = bloom(now), u = now.up, r = now.river?.list.at(-1), f = v => (o.days.length ? v : '예보를 받지 못함');
  return {
    댐: { 이름: d.name, 출처: d.source, 기준시각: day(d.at), 수위: `EL.${d.level}m`, 저수율: `${d.storageRate}%`, 유입_24시간평균: `${d.inflow}㎥/초`, 방류: `${d.outflow}㎥/초` },
    날씨: w ? { 출처: w.source, 기준시각: day(w.at), 하늘: SKY[w.sky], 기온: `${w.temp}℃`, 습도: `${w.humidity}%`, 비: `1시간에 ${w.rain}mm`, 바람: `${w.wind}m/초` } : '받지 못함',
    부유물추이: yearly(m, now.debris, now.extra).map(y => ({ 연도: y.y, 톤: y.t, 자료: y.real ? '실측' : '추정' })),
    앞으로7일: f({ 단계: STAGE[o.stage], 이틀최대비: `${o.two}mm`, 최대유입: `${o.peak}㎥/초`, 예상부유물: `${num(o.ton)}톤`, 조기대응: actions(o, new Date().getMonth() + 1), 자료: '추정' }),
    상류댐: u ? { 이름: u.name, 자료: '실측', 기준시각: day(u.at), 방류: `${u.outflow}㎥/초`, 저수율: `${u.storageRate}%` } : '받지 못함',
    상류하천: r ? { 이름: `금강 ${now.river.name}`, 자료: '실측', 기준시각: day(r.at), 유량: `${r.flow}㎥/초`, 수위: `${r.level}m`, 큰물기준: `${FLOOD}㎥/초`, 큰물이내려오는중: flooding(now) } : '받지 못함',
    녹조: q ? { 단계: RISK[q.level], 예측: q.top.p === null ? '기온이나 새 측정값이 없어 계산하지 못함' : { 자료: '추정', 지점: q.top.name, 때: `${md(q.when)}쯤`, '관심기준(1,000세포/mL)을넘을가능성': chance(q.top.p) }, 실측: q.sites.map(s => ({ 지점: s.name, 잰날: md(s.at), 남조류: `${num(s.cells)}세포/mL`, 클로로필: s.chl === null ? '없음' : `${s.chl}mg/㎥`, 물온도: `${s.temp}℃`, 조류경보기준: ALGAL[s.stage] })), 할일: waterTips(q.level) } : '받지 못함',
    총인: (now.water ?? []).map(x => ({ 지점: x.name, 잰날: md(x.at), 총인: `${x.tp}mg/L`, 등급: tpGrade(x.tp) })),
  };
}
/** 상황을 요약한 사실. LLM에 보낼 때도 이 값만 보낸다. now: 실측 자료
 *  @param {any} [now] */
export function facts(sit, now = null) {
  const p = roads(sit), g = gate(sit);
  return { 급한순서: rank(sit.bs), 차단막: Object.fromEntries(K.map(k => { const b = sit.bs[k], s = score(b); return [k, { 이름: NAME[k], 넓이: b.a, 한계: b.lim, 찬정도: `${Math.round(b.a / b.lim * 100)}%`, 시간당증가: b.r, 상태: LV[alertLevel(b)], 남은시간: leftText(b), 점수: s.sum, 점수이유: { 시간: s.t, 닿을곳: s.p, 넓이: s.m }, 넘치면닿을곳: b.reach }]; })), 추천길: { 순서: path(p.best), km: p.best.km, 모두제때도착: p.ok, 이번에뺀곳: rank(sit.bs).filter(k => !p.best.ord.includes(k)) }, 가장짧은길: { 순서: path(p.short), km: p.short.km, 늦는곳: p.short.late }, 출동가능: g.ok, 보류이유: g.reasons, 확인한항목: ['방류', '큰비', '강풍', '일몰'], 자료: sit.live ? '추정' : '가정', ...(now && outside(sit, now)) };
}
/** 상황이 바뀌었을 때 방울이가 하는 말 */
export function react(sit) {
  const r = rank(sit.bs), hot = r.filter(k => alertLevel(sit.bs[k]) === 2), warn = r.filter(k => alertLevel(sit.bs[k]) === 1), p = roads(sit), g = gate(sit), out = [];
  const L = k => left(sit.bs[k]), say = ks => { // 'A는 5시간 뒤, B는 12시간 뒤 가득 차요'
    const full = ks.filter(k => L(k) === 0), soon = ks.filter(k => L(k) > 0 && L(k) < Infinity), still = ks.filter(k => L(k) === Infinity);
    return [full.length && `${full.join(', ')}는 이미 가득 찼어요`, soon.length && `${soon.map(k => `${k}는 ${fmt(L(k))} 뒤`).join(', ')} 가득 차요`, still.length && `${still.map(k => `${k}는 ${Math.round(sit.bs[k].a / sit.bs[k].lim * 100)}%`).join(', ')} 찼지만 더 늘지는 않아요`].filter(Boolean).join('. ');
  };
  if (!hot.length && !warn.length) return '세 곳 모두 정상이에요. 새 자료가 올 때마다 계속 지켜볼게요.';
  if (hot.length) out.push(`긴급! ${say(hot)}.`); else out.push(`주의가 필요해요. ${say(warn)}.`);
  out.push(p.ok ? (p.best.ord.length > 1 ? `${path(p.best)} 순서로 ${p.best.km}km를 추천해요.` : `${place(p.best.ord[0])}만 ${p.best.km}km 다녀오는 길을 추천해요.`) : `${p.best.ord.length === 3 ? '세 곳을 모두' : '급한 곳에'} 제때 갈 수 있는 길이 없어요. 장비를 더 불러야 해요. 지금은 ${path(p.best)} 순서가 넘치는 양이 가장 적어요.`);
  if (!g.ok) out.push(`다만 ${g.reasons.join(', ')} 때문에 출동은 보류할게요.`);
  return out.join(' ');
}

/** 날씨, 수위, 추이, 수질 질문에 대한 규칙 답변. 아니면 null */
function know(q, sit, now) {
  const w = now.weather, d = now.dam;
  if (/날씨|기온|몇 도|습도|(비|눈|바람).*(와|오|불|내려).*\?/.test(q)) return w ? `${day(w.at)} 대청댐은 ${SKY[w.sky]}, ${w.temp}℃예요. 바람은 ${w.wind}m/초, 비는 1시간에 ${w.rain}mm예요. (${w.source})` : '지금은 날씨 자료를 받지 못했어요.';
  if (/용담|상류|이원|큰물/.test(q)) {
    const u = now.up, r = now.river?.list.at(-1), out = [];
    if (r) out.push(`${day(r.at)} 기준 상류 이원대교에는 1초에 ${r.flow}㎥가 흐르고 있어요. ${flooding(now) ? `큰물 기준(${FLOOD}㎥/초)을 넘어서 대청호에 부유물이 크게 늘 수 있어요.` : `큰물 기준(${FLOOD}㎥/초)보다 적어요.`}`);
    if (u) out.push(`${day(u.at)} 기준 용담댐은 1초에 ${u.outflow}㎥를 내보내고, 저수율은 ${u.storageRate}%예요.`);
    return out.length ? `${out.join(' ')} (한국수자원공사, 실측)` : '지금은 상류 자료를 받지 못했어요.';
  }
  if (/수위|저수율|저수량|유입|방류량/.test(q)) return `${day(d.at)} 기준 수위는 EL.${d.level}m, 저수율은 ${d.storageRate}%예요. 지금 1초에 ${d.outflow}㎥를 내보내고, 최근 24시간 평균으로 1초에 ${d.inflow}㎥가 들어왔어요. (수문 운영 정보, ${d.source})`;
  const m = fit(now.debris), o = outlook(now, m, sit.bs);
  if (/총인|부영양/.test(q)) { const l = now.water ?? [], w = l.find(x => x.name === '추동') ?? l[0]; return w ? `${md(w.at)}에 잰 ${w.name}의 총인은 ${w.tp}mg/L로, 호수 기준에 대 보면 '${tpGrade(w.tp)}'이에요. (실측, 달마다 재는 값)` : '지금은 총인 자료를 받지 못했어요.'; }
  if (/수질|녹조|조류|클로로필/.test(q)) { const b = bloom(now), s = b?.top; return s ? `${md(s.at)}에 잰 남조류는 ${s.name}에서 ${num(s.cells)}세포/mL로, 조류경보 기준으로 '${ALGAL[s.stage]}'이에요. ${s.p === null ? '기온이나 새 측정값이 없어 앞으로는 계산하지 못했어요.' : `${md(b.when)}쯤 관심 기준(1,000세포/mL)을 넘을 가능성은 ${chance(s.p)}${/%$/.test(chance(s.p)) ? '로' : '으로'} 추정해요.`} ${waterTips(b.level)[0]}` : '지금은 조류 자료를 받지 못했어요.'; }
  if (/조기|대비|예측|예보|일주일|이번 주|7일|앞으로/.test(q)) return o.days.length ? `앞으로 7일은 '${STAGE[o.stage]}' 단계예요. 이틀 비는 많아야 ${o.two}mm, 부유물은 약 ${num(o.ton)}톤 들어올 것으로 추정해요. ${actions(o, new Date().getMonth() + 1)[0]}` : '비 예보를 받지 못해 예측하지 못했어요.';
  if (/추이|발생량|몇 톤|해마다|연도별/.test(q)) { const y = yearly(m, now.debris, now.extra), top = y.filter(v => v.real).sort((a, b) => b.t - a.t)[0], last = y.at(-1); return `발표된 해 가운데 ${top.y}년이 ${num(top.t)}톤으로 가장 많았어요. ${last.y}년은 지금까지 약 ${num(last.t)}톤으로 추정해요. 큰물이 온 해에 크게 늘어요.`; }
  return null;
}

/** 추천 질문. 지금 상황에 맞춰 바뀐다 */
export function chips(sit) { const r = rank(sit.bs), g = gate(sit); return [`왜 ${r[0]}가 먼저야?`, g.ok ? '지금 출동해도 돼?' : '왜 출동을 못 해?', '이번 주에 부유물이 늘어?', '수질은 괜찮아?', '오늘 보고서 써 줘']; }

/**
 * 방울이 대화 한 번. 결과: { kind: change|answer|unknown, next, text, action? }
 * action: { type: 'show', target } 지도 이동, { type: 'approval' } 승인 화면 열기
 * @param {any} [now] 실측 자료
 */
export function talk(text, sit, now = null) {
  const q = alias(text.trim()), bs = sit.bs, r = rank(bs), p = roads(sit), g = gate(sit), named = [...new Set([...q.toUpperCase().matchAll(/(?<![A-Z])[ABC](?![A-Z])/g)].map(m => m[0]))], who = named[0];
  const say = (t, action) => ({ kind: 'answer', next: sit, text: t, action });
  if (/무인선/.test(q) && !/승인/.test(q)) return say(`무인선은 출동을 승인하면 출발해요. 물길을 한 바퀴 돌며 흩어진 부유물을 모으고, 밤에는 멈췄다가 선착장으로 돌아와요.${g.ok ? '' : ` 지금은 ${g.reasons.join(', ')} 때문에 기다리고 있어요.`} 지금 상태와 이력은 위쪽 '무인선'을 눌러 보세요.`, { type: 'show', target: 'usv' });
  const isWhy = /왜|이유|어째서/.test(q), about = now && !/쌓|찼|차면|시작|끝났|그쳤|치웠/.test(q) && know(q, sit, now);
  if (about) return say(about);
  if (!isWhy && !/승인|보고서|해도 돼|나가도|가도 돼/.test(q)) {
    const { next, changes, reset } = parse(q, sit);
    if (reset) return { kind: 'change', next, changes, reset, text: '지금 실제 상황으로 돌아왔어요.' };
    if (changes.length) { const top = rank(next.bs)[0]; return { kind: 'change', next, changes, text: `${changes.join('. ')}. ${react(next)}`, action: alertLevel(next.bs[top]) === 2 ? { type: 'show', target: next.discharging && !sit.discharging ? 'dam' : top } : next.discharging && !sit.discharging ? { type: 'show', target: 'dam' } : undefined }; }
  }
  if (/승인/.test(q)) return say(g.ok ? '승인은 담당자만 할 수 있어요. 승인 화면을 열어 드릴게요.' : `${g.reasons.join(', ')} 때문에 지금은 승인할 수 없어요.`, g.ok ? { type: 'approval' } : undefined);
  if (/해도 돼|나가도|가도 돼|출동.*(못|안|왜)|왜.*출동/.test(q)) return say(g.ok ? '방류, 큰비, 강풍, 일몰 항목에서 막는 이유는 없어요. 현장 기준을 확인하고 담당자가 결정해 주세요.' : `${g.reasons.join(', ')} 때문에 출동을 보류해야 해요. 상황이 풀리면 다시 알려 드릴게요.`, g.ok ? { type: 'approval' } : undefined);
  if (/길|경로|짧은|거리/.test(q)) return say(p.short === p.best ? `${path(p.best)}, ${p.best.km}km예요. 가장 짧으면서 늦는 곳도 ${p.ok ? '없어요' : '가장 적어요'}.` : `${path(p.best)}, ${p.best.km}km를 추천해요. 가장 짧은 길은 ${path(p.short)}, ${p.short.km}km지만 ${p.short.late.join(', ')}에 늦어서 약 ${num(p.short.spill)}㎡가 퍼져요.`, { type: 'show', target: null });
  if (isWhy || /먼저|1순위|급한/.test(q)) {
    const k = who ?? r[0], b = bs[k], s = score(b), o = named[1] ?? (r[0] === k ? r[1] : r[0]), c = bs[o], ahead = r.indexOf(k) < r.indexOf(o), [f, z] = ahead ? [k, o] : [o, k];
    const head = r[0] === k ? `${k}가 가장 급해요.` : ahead ? `${k}가 ${o}보다 급해요.` : `${o}가 ${k}보다 급해요.`, note = score(bs[f]).sum < score(bs[z]).sum ? ` 점수는 ${z}가 높지만, 알림 단계가 더 급한 ${f}를 먼저 봐요.` : '';
    return say(`${head} ${k}는 ${leftText(b)}, ${LV[alertLevel(b)]}, ${s.sum}점이에요. ${o}는 ${leftText(c)}, ${LV[alertLevel(c)]}, ${score(c).sum}점이고요. ${k}가 넘치면 ${b.reach === '없음' ? '닿을 만한 시설은 없어요' : b.reach + '에 닿아요'}.${note}`, { type: 'show', target: k });
  }
  if (/보고서|정리해|요약/.test(q)) return say(`[부유물 상황 보고 초안, ${sit.live ? '추정 값' : '가정한 상황'}]\n${r.map((k, i) => `${i + 1}. ${k} 차단막: ${num(bs[k].a)}/${num(bs[k].lim)}㎡, ${leftText(bs[k])}, ${LV[alertLevel(bs[k])]}`).join('\n')}\n추천 길: ${path(p.best)}, ${p.best.km}km\n출동: ${g.ok ? '담당자 승인 대기' : '보류 (' + g.reasons.join(', ') + ')'}`);
  if (/상황|상태|어때|현황|언제|얼마나/.test(q)) return who ? say(`${who} 차단막은 ${num(bs[who].a)}㎡ 쌓였고 ${leftText(bs[who])}, ${LV[alertLevel(bs[who])]}이에요.`, { type: 'show', target: who }) : say(react(sit));
  return { kind: 'unknown', next: sit, text: '아직 답할 수 없는 질문이에요. 상황을 바꾸려면 "A에 4,800㎡ 쌓였어", "방류 시작"처럼 말해 주세요.' };
}

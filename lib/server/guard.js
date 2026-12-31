// 서버가 받은 값과 LLM이 쓴 글을 확인하는 규칙. 여기를 지나지 않은 값은 LLM에 보내지 않는다.
import { DEF, most } from '../sim.js';
const K = ['A', 'B', 'C'], within = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** 요청 본문 읽기. JSON이 아니거나 너무 크면 null. JSON만 받으면 다른 웹사이트가 몰래 부르는 것도 막힌다 */
export async function readJson(req, max = 20000) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null;
  try { const t = await req.text(); return t.length > max ? null : JSON.parse(t); } catch { return null; }
}

/** 화면이 보낸 상황. 쌓인 넓이와 속도만 받고, 한계 넓이와 닿을 곳은 서버가 아는 값을 쓴다. 이상하면 null */
export function readSituation(x) {
  const bs = {}, on = ['rain', 'discharging', 'wind', 'night'];
  for (const k of K) {
    const b = x?.bs?.[k];
    if (!within(b?.a, 0, most(DEF[k])) || !(b.r === null || within(b.r, 0, 1e6))) return null;
    bs[k] = { ...DEF[k], a: b.a, r: b.r };
  }
  if (on.some(f => typeof x[f] !== 'boolean')) return null;
  return { bs, ...Object.fromEntries(on.map(f => [f, x[f]])), ...(x.live === true && { live: true }) };
}

/** 화면이 구역을 펴고 칸을 그려 보낸 사진. JPEG만 받는다 */
export const isPhoto = v => typeof v === 'string' && v.length <= 1_500_000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);

const numbers = s => (s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
/** LLM이 쓴 글의 숫자가 모두 받은 자료에 있는지. '2곳', '1순위'처럼 세는 말과 줄 번호는 봐준다 */
export function onlyKnown(text, source) {
  const known = new Set(numbers(source));
  return numbers(text.replace(/^\s*\d\.\s/gm, '').replace(/(?<![\d.,])[1-6](?=\s*(?:곳|순위|번째|위|가지|단계))/g, '')).every(n => known.has(n));
}

/** 접속한 곳(주소)마다 ms 동안 max번까지만 true. 한 사람이 많이 시도해도 다른 사람은 막히지 않는다 */
export function limiterBy(max, ms, now = Date.now) {
  const box = new Map();
  return who => {
    const t = now(); if (box.size > 2000) for (const [k, v] of box) if (t - v.last >= ms) box.delete(k);
    const x = box.get(who) ?? { free: limiter(max, ms, now), last: t }; x.last = t; box.set(who, x); return x.free();
  };
}
/** ms 동안 max번까지만 true */
export function limiter(max, ms, now = Date.now) {
  let used = [];
  return () => { const t = now(); used = used.filter(x => t - x < ms); if (used.length >= max) return false; used.push(t); return true; };
}

// 화면이 바깥과 만나는 유일한 곳. 화면 코드는 fetch를 직접 쓰지 않고 이 함수들만 부른다.
// .env.local에 NEXT_PUBLIC_USE_SERVER=1 을 넣으면 댐 수문과 날씨는 실측 자료를, 방울이 답변과 보고서 요약은 AI를 쓰고, 기록은 여러 기기가 함께 쓴다(app/api).
// 서버, 키, 인터넷이 없으면 저장해 둔 지난 값과 규칙 답변으로 작동하고, 기록은 이 브라우저에만 저장한다.
import { talk } from './scenario';
import { firstGear } from './gear';
import { BLANK, apply, fromOld, news, settle, tidy } from './records';
import { findStaff } from './staff';
import { saved } from './trend';
import { fits } from './photo';
import type { Care, Frame, Gear, Key, Left, News, Now, Op, Reply, SavedRun, Seen, Situation, Spots, State, User } from './types';

const SERVER = process.env.NEXT_PUBLIC_USE_SERVER === '1';
/** 질문을 바깥 AI로 보내는지. 화면에 안내 글을 보여줄 때 쓴다 */
export const AI_ON = SERVER;
/** 기록을 여러 기기가 함께 쓰는지 */
export const SHARED = SERVER;

/** 서버는 8초 안에 답한다. 서버가 멈춰도 화면이 기다리지 않도록 10초에서 끊는다 */
const post = (path: string, body: unknown) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });

const disk = {
  read: (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  write: (key: string, v: unknown) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* 저장하지 못해도 이번 화면에는 적용된다 */ } },
};

/** 연결되기 전에 보여줄 지난 값 */
export const PAST = saved() as Now;
/** 지금 댐 수문, 날씨, 부유물 자료. 받지 못하면 null을 주고, 화면은 가지고 있던 값을 그대로 쓴다 */
export async function getNow(): Promise<Now | null> {
  if (!SERVER) return null;
  try { const r = await fetch('/api/now', { signal: AbortSignal.timeout(20_000) }); return r.ok ? await r.json() : null; } catch { return null; }
}

/** 켜 두었는지를 이 브라우저에 저장한다. 처음에는 켜져 있다 */
const onOff = (key: string) => ({
  get: () => { try { return localStorage.getItem(key) !== '1'; } catch { return true; } },
  set: (on: boolean) => { try { if (on) localStorage.removeItem(key); else localStorage.setItem(key, '1'); } catch { /* 저장하지 못해도 이번 화면에는 적용된다 */ } },
});
/** 방울이 챗봇을 켜 두었는지, 지도 위 날씨 칸을 펴 두었는지 */
export const chatSetting = onOff('chat-off'), skySetting = onOff('sky-off');

/** 방울이에게 말하기. 상황 바꾸기, 지도 이동, 승인 화면은 항상 규칙으로 처리하고, 질문의 답 문장만 LLM이 쓴다 */
export async function ask(text: string, sit: Situation, now: Now): Promise<Reply> {
  const local = { ...talk(text, sit, now), basic: true } as Reply;
  if (!SERVER || local.kind === 'change' || local.action?.type === 'approval') return local;
  try {
    const r = await post('/api/chat', { question: text, situation: sit });
    if (!r.ok) return local;
    return { ...local, kind: 'answer', text: (await r.json()).text, basic: false };
  } catch { return local; }
}

/** 펴서 칸을 그린 사진을 AI에게 보여주고 칸마다 덮인 비율을 받는다. 서버는 20초 안에 답한다. 담당자가 그만두면 stop으로 끊는다 */
export async function seePhoto(image: string, stop: AbortController): Promise<Seen | { why: string }> {
  const hand = '아래 그림을 보고 칸마다 덮인 정도를 골라 주세요.';
  if (!SERVER) return { why: `AI가 연결되어 있지 않아요. ${hand}` };
  const t = setTimeout(() => stop.abort(), 25_000);
  try {
    const r = await fetch('/api/photo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image }), signal: stop.signal }), b = await r.json();
    return r.ok ? b : { why: `${b.error} ${hand}` };
  } catch { return { why: `AI에 연결하지 못했어요. ${hand}` }; } finally { clearTimeout(t); }
}
/** 차단막마다 마지막으로 맞춘 사진 구역. 같은 자리에서 다시 찍으면 그대로 쓴다. 완료 보고 사진의 구역은 'done-A'처럼 따로 둔다. 이 브라우저에만 남는다 */
export const frames = {
  get: (k: Key | `done-${Key}`): Frame | null => { const f = disk.read(`frame:${k}`) as Frame | null; return f && fits(f.corners) && typeof f.w === 'string' && typeof f.l === 'string' ? f : null; },
  set: (k: Key | `done-${Key}`, f: Frame) => disk.write(`frame:${k}`, f),
};

// ── 로그인한 사람. 탭을 닫으면 사라진다. 서버가 있으면 서버도 따로 확인한다(lib/server/session.ts)
const USER = 'dam-user', heard = new Set<() => void>(), tell = () => heard.forEach(f => f());
let who: { raw: string; user: User | null } = { raw: '', user: null }, told = '';
export const session = {
  /** 로그인하지 않았으면 null */
  get: (): User | null => {
    let raw = ''; try { raw = sessionStorage.getItem(USER) ?? ''; } catch { /* 저장 공간을 막아 둔 브라우저 */ }
    if (raw !== who.raw) { let user: User | null = null; try { const u = JSON.parse(raw); if (typeof u?.name === 'string') user = { name: u.name, role: u.role === 'field' ? 'field' : 'staff' }; } catch { /* 예전 모양이면 다시 로그인한다 */ } who = { raw, user }; }
    return who.user;
  },
  subscribe: (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; },
  /** 로그인이 풀렸을 때 로그인 화면에 보여줄 까닭 */
  why: () => told,
};
/** 휴대폰이 QR로 들어오면 주소 끝(#k=)에 접속 코드가 들어 있다. 이 기기에 적어 두고 주소에서는 지운다 */
export function takeKey(): string | null {
  try {
    const k = new URLSearchParams(location.hash.slice(1)).get('k');
    if (k) { localStorage.setItem('phone-key', k); history.replaceState(history.state, '', location.pathname); }
    return localStorage.getItem('phone-key');
  } catch { return null; }
}
const FAR = () => typeof location !== 'undefined' && location.protocol === 'https:';
/** 인터넷에 배포한 주소로 열었는데 이 기기에 접속 코드가 아직 없는지. 있으면 로그인 화면에 코드 칸을 보여준다 */
export const needsKey = () => SERVER && FAR() && !takeKey();
export const saveKey = (k: string) => { try { if (k.trim()) localStorage.setItem('phone-key', k.trim()); else localStorage.removeItem('phone-key'); } catch { /* 저장 공간을 막아 둔 브라우저 */ } };
/** 성공하면 null, 아니면 화면에 보여줄 까닭 */
export async function login(id: string, pw: string): Promise<string | null> {
  let user: User | null = null;
  if (SERVER) {
    try {
      const r = await post('/api/login', { id, pw, code: takeKey() }), b = await r.json().catch(() => ({}));
      if (r.status === 403 && FAR()) saveKey(''); // 틀린 코드는 지우고 다시 적게 한다
      if (!r.ok) return b.error ?? '로그인하지 못했어요. 잠시 뒤에 다시 해 주세요.';
      user = b.user;
    } catch { return FAR() ? '서버에 연결하지 못했어요. 인터넷을 확인하고 잠시 뒤에 다시 해 주세요.' : '서버에 연결하지 못했어요. 와이파이와 PC의 서버를 확인해 주세요.'; }
  } else { const s = findStaff(id, pw); if (s) user = { name: s.name, role: s.role }; }
  if (!user) return '아이디나 비밀번호가 맞지 않아요.';
  told = ''; try { sessionStorage.setItem(USER, JSON.stringify(user)); } catch { return '브라우저가 저장 공간을 막고 있어 로그인할 수 없어요.'; }
  tell(); return null;
}
/** why가 있으면 로그인이 저절로 풀린 것이라, 적던 글을 지우지 않는다 */
export function logout(why = '') {
  if (SERVER && !why) fetch('/api/login', { method: 'DELETE' }).catch(() => {});
  told = why;
  try { sessionStorage.removeItem(USER); if (!why) Object.keys(sessionStorage).filter(k => k.startsWith('draft:')).forEach(k => sessionStorage.removeItem(k)); } catch { /* 지울 것이 없다 */ }
  tell();
}

/** 휴대폰으로 여는 주소. 와이파이로 쓸 때는 이 PC에서 볼 때만 준다. far: 인터넷에 배포한 주소인지. url이 없으면 why에 까닭이 있다 */
export type Phone = { url: string; host: string; far?: boolean } | { url: null; why: string };
export async function getPhone(): Promise<Phone | null> {
  if (!SERVER) return null;
  if (FAR()) { const k = takeKey(); return { url: location.origin + (k ? `/#k=${encodeURIComponent(k)}` : ''), host: location.host, far: true }; } // 배포했으면 지금 주소에 이 기기가 받은 접속 코드를 붙인다
  try { const r = await fetch('/api/phone', { signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : null; } catch { return null; }
}

// ── 기록. 바꿀 일을 먼저 이 화면에 적용해 바로 보여주고, 서버로 보낸다. 통신이 끊기면 모아 두었다가 이어지면 보낸다
type Link = { /** 서버와 이어져 있는지 */ on: boolean; /** 아직 보내지 못한 일의 수 */ wait: number };
type Ear = (l: News[], before: State, after: State) => void;
let base = BLANK as State, rev = 0, out: Op[] = [], view: State = base, link: Link = { on: true, wait: 0 }, ready = false, busy = false, again = false, met = () => {};
const first = new Promise<void>(r => { met = r; });
const watchers = new Set<() => void>(), ears = new Set<Ear>(), noes = new Set<(why: string) => void>();
const keepBase = () => disk.write('records', { rev, state: base });

function wake() { // 처음 읽을 때 한 번
  if (ready || typeof window === 'undefined') return;
  ready = true;
  const c = disk.read('records') as { rev?: number; state?: unknown } | null, box = disk.read('outbox');
  base = tidy(c?.state) as State; rev = Number(c?.rev) || 0; out = Array.isArray(box) ? box.filter(o => o && typeof o.id === 'string') : [];
  view = out.reduce((s, o) => apply(s, o) as State, base); link = { on: true, wait: out.length };
  addEventListener('storage', e => { if (e.key === 'records' && !SERVER) { base = tidy((disk.read('records') as { state?: unknown } | null)?.state) as State; show(); } }); // 다른 탭에서 바꾼 것
}
/** 화면에 보일 기록을 다시 만들고, 달라진 일을 알린다 */
function show() {
  const was = view;
  view = out.reduce((s, o) => apply(s, o) as State, base);
  if (link.wait !== out.length) link = { ...link, wait: out.length };
  const l = was === view ? [] : news(was, view) as News[], now = view;
  watchers.forEach(f => f()); if (l.length) ears.forEach(f => f(l, was, now));
}
export const records = {
  get: (): State => { wake(); return view; },
  link: (): Link => link,
  /** 서버의 기록을 처음 받을 때까지(받지 못하면 그때까지) 기다린다 */
  first: () => (SERVER ? first : Promise.resolve()),
  subscribe: (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; },
  /** 기록이 바뀌면서 생긴 일(승인, 멈춤, 보고, 끝남)을 듣는다. 다른 기기에서 한 일도 들린다 */
  onNews: (f: Ear) => { ears.add(f); return () => { ears.delete(f); }; },
  /** 서버가 받지 않은 일의 까닭을 듣는다 */
  onRefuse: (f: (why: string) => void) => { noes.add(f); return () => { noes.delete(f); }; },
};

type Sent = { rev: number; state?: unknown; no: { id: string; why: string }[] };
/** 서버와 한 번 맞춘다. extra: 답을 기다려야 하는 일(승인). 연결되지 않으면 null */
async function trade(extra: Op[] = []): Promise<Sent | null> {
  const me = session.get(); if (!me) return null;
  const sent = [...out.filter(o => o.by === me.name).slice(0, 40), ...extra], ids = new Set(sent.map(o => o.id)), asked = rev; // 다른 사람이 적어 둔 것은 그 사람이 로그인했을 때 보낸다
  let got: Sent | null = null;
  try {
    const r = await post('/api/records', { me: me.name, ops: sent, rev });
    if (r.status === 401) { logout((await r.json().catch(() => ({}))).error ?? '로그인이 풀렸어요.'); return null; }
    if (r.ok) got = await r.json();
  } catch { /* 연결되지 않음 */ }
  if (link.on !== !!got) link = { ...link, on: !!got };
  met();
  if (got) {
    if (got.state && (got.rev > rev || rev === asked)) { base = tidy(got.state) as State; rev = got.rev; keepBase(); } // 늦게 도착한 옛 답은 버린다
    if (sent.length) { out = out.filter(o => !ids.has(o.id)); disk.write('outbox', out.length ? out : null); }
  }
  show();
  const no = got?.no.find(n => !extra.some(o => o.id === n.id)); if (no) noes.forEach(f => f(no.why));
  return got;
}
async function sync() {
  if (!SERVER) return;
  if (busy) { again = true; return; }
  busy = true; again = false;
  const got = await trade(); busy = false;
  if (got && (again || out.some(o => o.by === session.get()?.name))) sync();
}

const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; // http 주소로 연 휴대폰에는 randomUUID가 없다
const makeOp = (type: string, more: object = {}): Op => ({ id: uid(), type, at: new Date().toISOString(), by: session.get()?.name ?? '', ...more });
/** 서버 없이 쓸 때: 이 브라우저의 기록에 바로 적용한다 */
function local(next: State) { if (next === base) return; base = next; keepBase(); show(); }
function send(type: string, more: object = {}) {
  wake(); const op = makeOp(type, more);
  if (SERVER) { out = [...out, op]; disk.write('outbox', out); show(); sync(); } else local(settle(apply(base, op), Date.now()) as State);
}

/** 화면이 떠 있는 동안 3초마다 서버와 맞춘다. 끝낼 때 부를 함수를 돌려준다 */
export function startSync(): () => void {
  wake();
  if (session.get()?.role === 'staff' && disk.read('moved') !== 1) { // 이 브라우저에만 있던 예전 기록을 옮긴다. 예전 값은 지우지 않는다
    const old = fromOld(disk.read) as State; disk.write('moved', 1);
    if (old.run || old.gear || old.dispatches.length || old.checks.length || old.repairs.length || old.notes.length || Object.keys(old.measured).length) send('import', { state: old });
  }
  const beat = () => { if (document.hidden) return; if (SERVER) sync(); else local(settle(base, Date.now()) as State); };
  const first = setTimeout(beat, 0), t = setInterval(beat, 3000); document.addEventListener('visibilitychange', beat); addEventListener('online', beat);
  return () => { clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', beat); removeEventListener('online', beat); };
}

/** 담당자가 승인 버튼을 눌렀을 때만 부른다. 서버가 방류, 비, 바람, 일몰을 다시 확인하고, 받지 못하면 출동하지 않는다. why: 승인하지 못한 까닭 */
export async function approve(ord: string[], spots: Spots, sit: Situation): Promise<{ ok: boolean; why?: string }> {
  const op = makeOp('start', { ord, spots, sit });
  if (!SERVER) { const s = apply(base, op) as State; if (s === base) return { ok: false, why: '이미 다른 출동이 진행 중이에요.' }; local(s); return { ok: true }; }
  const got = await trade([op]);
  if (!got) return { ok: false, why: '승인을 보내지 못했어요. 출동하지 않았으니 통신을 확인하고 다시 눌러 주세요.' };
  const no = got.no.find(n => n.id === op.id);
  return no ? { ok: false, why: no.why } : { ok: true };
}
export type RunOp = 'report' | 'halt' | 'resume' | 'end' | 'stop';
/** 진행 중인 출동에 생긴 일. report { k, pct, how } 완료 보고(다시 보내면 고친다), halt 멈춤, resume 다시 출발, end 다 돌지 않았어도 완료로 마치기, stop { note } 중단. run: 그 출동을 승인한 때 */
export const runOp = (run: string, type: RunOp, more: object = {}) => send(type, { run, ...more });
/** 사진으로 잰 차단막 넓이. 추정값은 여기서부터 다시 늘려 계산한다. 사진으로 쟀으면 photo와 찍은 때 shot(ISO)을 함께 남긴다 */
export const saveMeasured = (list: Left, more: { photo?: boolean; shot?: string } = {}) => send('measure', { list, ...more });

/** 가정해 본 출동. 이 화면에서만 보이고 함께 쓰는 기록에는 들어가지 않는다. 끝나면 '가정' 기록만 남긴다
 *  over: 시작할 때 진행 중이던 실제 출동(없으면 빈 글자), copy: 실제 출동을 빠르게 돌려 보는 것인지 */
export type Trial = { over: string; copy: boolean; state: State };
export const trialStore = {
  get: (): Trial | null => { const t = disk.read('trial') as Trial | null, state = tidy(t?.state) as State; return t && state.run ? { over: String(t.over ?? ''), copy: !!t.copy, state } : null; },
  set: (t: Trial | null) => disk.write('trial', t),
};
export function startTrial(ord: string[], spots: Spots, sit: Situation): Trial | null { const state = apply(BLANK, makeOp('start', { ord, spots, sit })) as State; return state.run ? { over: '', copy: false, state } : null; }
/** 실제 출동을 이 화면에서만 빠르게 돌려 본다. 실제 출동은 그대로 이어진다 */
export const copyTrial = (run: SavedRun): Trial => ({ over: run.at, copy: true, state: apply({ ...BLANK, run }, makeOp('hurry', { run: run.at })) as State });
export const stepTrial = (t: Trial, type: RunOp, more: object = {}): Trial => ({ ...t, state: apply(t.state, makeOp(type, { run: t.state.run?.at, ...more })) as State });
export const endTrial = (t: Trial): Trial => ({ ...t, state: settle(t.state, Date.now()) as State });
export const keepTrial = (t: Trial) => { if (!t.copy && t.state.dispatches.length) send('import', { state: { dispatches: t.state.dispatches } }); };

/** 무인선 점검과 수리 이력. 최근 것부터 */
export const careOf = (s: State): Care => ({ checks: s.checks, repairs: s.repairs });
export const addCheck = (bad: string[], memo: string) => send('check', { bad, memo });
export const finishRepair = (id: string, work: string) => send('fix', { repair: id, work });

/** 사람이 쓰는 장비 현황. 한 번도 고치지 않았으면 확인이 필요한 처음 목록을 보여준다 */
const FIRST = firstGear() as Gear[];
export const gearOf = (s: State): Gear[] => s.gear ?? FIRST;
export const saveGear = (gear: Gear) => send('gear', { gear });
export const removeGear = (id: string) => send('ungear', { gid: id });

/** 인수인계 특이사항 */
export const addNote = (text: string, urgent: boolean) => send('note', { text, urgent });
export const readNotes = (ids: string[]) => send('read', { ids });
export const removeNote = (id: string) => send('unnote', { nid: id });

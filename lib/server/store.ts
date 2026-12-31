// 여러 기기가 함께 쓰는 기록을 서버의 파일(DATA_DIR/records.json)에 저장한다. 바꾸는 규칙은 lib/records.js에 있다.
// 배포할 때는 DATA_DIR을 지워지지 않는 저장 공간(볼륨)으로 정한다. 서버를 두 대 이상으로 늘리려면 이 파일만 데이터베이스로 바꾼다.
import 'server-only';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FIELD, apply, settle, tidy } from '../records';
import type { Op, State, User } from '../types';

const dir = () => process.env.DATA_DIR?.trim() || path.join(/* turbopackIgnore: true */ process.cwd(), '.data');
type Saved = { rev: number; done: string[]; state: State };

/** 두 기기가 함께 저장해도 섞이지 않게 한 번에 하나씩 한다 */
const line = globalThis as { damLine?: Promise<unknown> };
function alone<T>(job: () => Promise<T>): Promise<T> { const p = (line.damLine ?? Promise.resolve()).then(job, job); line.damLine = p.catch(() => {}); return p; }

/** 임시 파일에 다 쓴 뒤 이름을 바꿔서, 쓰다가 꺼져도 전에 저장한 것이 남게 한다. 백신이 파일을 잡고 있으면 잠깐 뒤에 다시 한다 */
async function put(name: string, text: string) {
  const to = path.join(/* turbopackIgnore: true */ dir(), name), tmp = `${to}.tmp`;
  await mkdir(dir(), { recursive: true }); await writeFile(tmp, text, 'utf8');
  for (let i = 0; ; i++) try { await rename(tmp, to); return; } catch (e) { if (i > 5) throw e; await new Promise(r => setTimeout(r, 40 * (i + 1))); }
}
async function get(name: string): Promise<string | null> { try { return await readFile(path.join(/* turbopackIgnore: true */ dir(), name), 'utf8'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; } }

async function read(): Promise<Saved> {
  const text = await get('records.json');
  if (text !== null) try { const f = JSON.parse(text); return { rev: Number(f.rev) || 0, done: Array.isArray(f.done) ? f.done : [], state: tidy(f.state) as State }; } catch (e) {
    // 깨진 파일은 한 번만 옮겨 두고 빈 기록으로 바꾼다. 그대로 두면 읽을 때마다 복사본이 쌓인다
    const blank: Saved = { rev: Date.now(), done: [], state: tidy(null) as State };
    await put(`records.broken-${Date.now()}.json`, text); await put('records.json', JSON.stringify(blank));
    console.warn('[기록] 저장 파일을 읽지 못해 따로 옮겨 두고 새로 시작합니다:', (e as Error).message); return blank;
  }
  return { rev: 0, done: [], state: tidy(null) as State };
}

const WHY: Record<string, string> = { start: '이미 다른 출동이 진행 중이에요.', report: '출동이 이미 끝나서 완료 보고를 넣지 못했어요.', stop: '출동이 이미 끝났어요.', end: '출동이 이미 끝났거나, 아직 완료 보고를 한 곳이 없어요.', gear: '장비 값이 맞지 않아 저장하지 못했어요.' };
export type Result = { rev: number; state: State; no: { id: string; why: string }[]; /** 이번에 새로 생긴 출동기록 */ fresh: string[] };
/** 받은 일들을 차례로 적용한다. hold: 지금 실제 출동을 막는 이유(승인이 들어 있을 때만 확인한다). 이름은 로그인한 사람으로, 시각은 지금보다 늦지 않게 고친다 */
export function change(who: User, ops: Op[], hold: string[] = []): Promise<Result> {
  return alone(async () => {
    const f = await read(), now = Date.now(), had = new Set(f.state.dispatches.map(d => d.at)), done = new Set(f.done), no: Result['no'] = [];
    let s = f.state, big = false;
    for (const raw of ops) {
      if (typeof raw?.id !== 'string' || typeof raw.type !== 'string' || done.has(raw.id)) continue;
      const t = Date.parse(raw.at), op: Op = { ...raw, by: who.name, at: new Date(Number.isFinite(t) ? Math.min(t, now) : now).toISOString() }, refuse = (why: string) => { no.push({ id: raw.id, why }); };
      done.add(raw.id);
      if (who.role !== 'staff' && !FIELD.includes(op.type)) { refuse('현장 작업자는 할 수 없는 일이에요. 담당자에게 말해 주세요.'); continue; }
      if (op.type === 'hurry' || op.type === 'summary' || (op.type === 'start' && (op.sit as { live?: boolean })?.live !== true)) { refuse('함께 쓰는 기록에는 실제 출동만 넣을 수 있어요.'); continue; }
      if (op.type === 'start' && hold.length) { refuse(`${hold.join(', ')} 때문에 지금은 승인할 수 없어요.`); continue; }
      const next = apply(s, op) as State;
      if (next === s && WHY[op.type]) refuse(WHY[op.type]);
      if (op.type === 'import') big = true;
      s = next;
    }
    s = settle(s, now) as State;
    const fresh = s.dispatches.filter(d => !had.has(d.at) && !d.ai).map(d => d.at);
    if (s === f.state && done.size === f.done.length) return { rev: f.rev, state: s, no, fresh: [] };
    const rev = s === f.state ? f.rev : Math.max(f.rev + 1, now); // 파일을 지우고 새로 시작해도 전에 쓰던 번호와 겹치지 않는다
    await put('records.json', JSON.stringify({ rev, done: [...done].slice(-500), state: s }));
    return { rev, state: s, no, fresh: big && fresh.length > 1 ? [] : fresh }; // 예전 기록을 한꺼번에 옮길 때는 요약을 다시 쓰지 않는다
  });
}
/** AI가 쓴 요약을 넣는다 */
export const addSummary = (rec: string, text: string) => alone(async () => {
  const f = await read(), at = new Date().toISOString(), s = apply(f.state, { id: `ai-${rec}`, type: 'summary', at, by: 'AI', rec, text }) as State;
  await put('records.json', JSON.stringify({ rev: Math.max(f.rev + 1, Date.now()), done: f.done, state: s }));
});
/** 지금 기록만 읽는다 */
export const records = () => alone(async () => (await read()).state);

/** 로그인 표시에 서명할 때 쓰는 값. 처음 켤 때 한 번 만들어 .data에만 둔다 */
export const secret = () => alone(async () => {
  const old = (await get('secret'))?.trim();
  if (old && old.length >= 32) return old;
  const made = randomBytes(32).toString('hex'); await put('secret', made); return made;
});

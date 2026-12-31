'use client';
// 여러 화면이 함께 쓰는 작은 기능들
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { PAST, getNow, records, startSync } from '@/lib/api';
import { NAME, NOTICE, SLOW, alertLevel, fmt, gate, port, rank, why } from '@/lib/sim';
import { fit, situation } from '@/lib/trend';
import { stamp } from './TripCard';
import type { Key, Measured, Now, Run, Situation, Trip } from '@/lib/types';

const MIN = 60_000, FRESH = 5; // 댐과 날씨 자료를 다시 받는 간격(분)

const useModel = (debris: Now['debris']) => useMemo(() => fit(debris), [debris]);
const useLive = (now: Now, model: ReturnType<typeof fit>, measured: Measured, time: Date) => useMemo(() => situation(now, model, measured, time) as Situation, [now, model, measured, time]);

/** 지금 댐 자료와 함께 쓰는 기록. first: 자료를 처음 받았을 때(실패해도) 한 번 부른다 */
export function useDam(first?: (live: Situation, now: Now) => void) {
  const [now, setNow] = useState<Now>(PAST), [link, setLink] = useState<'wait' | 'ok' | 'off'>('wait'), [time, setTime] = useState(() => new Date()); // time 지금 시각. 1분마다 바뀐다
  const state = useSyncExternalStore(records.subscribe, records.get, records.get), net = useSyncExternalStore(records.subscribe, records.link, records.link);
  const got = useRef(0), hello = useRef(first), met = useRef(false);
  useEffect(() => { hello.current = first; });
  /** 못 받으면 가지고 있던 값을 그대로 쓴다 */
  const load = useCallback(async () => {
    const n = await getNow(), t = new Date();
    if (n) { setNow(n); got.current = +t; }
    setLink(n ? 'ok' : 'off'); setTime(t);
    if (!met.current) { met.current = true; await records.first(); const x = n ?? PAST; hello.current?.(situation(x, fit(x.debris), records.get().measured, t) as Situation, x); }
  }, []);
  useEffect(() => startSync(), []);
  useEffect(() => {
    const start = setTimeout(load, 0), data = setInterval(load, FRESH * MIN), min = setInterval(() => setTime(t => { const n = new Date(); return Math.floor(+n / MIN) === Math.floor(+t / MIN) ? t : n; }), 1000);
    const back = () => { if (!document.hidden) { setTime(new Date()); if (Date.now() - got.current > FRESH * MIN) load(); } };
    document.addEventListener('visibilitychange', back); addEventListener('online', load);
    return () => { clearTimeout(start); clearInterval(data); clearInterval(min); document.removeEventListener('visibilitychange', back); removeEventListener('online', load); };
  }, [load]);
  const model = useModel(now.debris), live = useLive(now, model, state.measured, time);
  return { now, link, time, state, net, model, live, refresh: () => { setLink('wait'); load(); } };
}

/** 적던 글. 다른 칸에 갔다 오거나 새로고침해도 남아 있고, 저장하거나 로그아웃하면 지워진다 */
export function useDraft<T>(key: string, start: T): [T, (v: T) => void, () => void] {
  const id = `draft:${key}`, [v, setV] = useState<T>(() => { try { return JSON.parse(sessionStorage.getItem(id) ?? 'null') ?? start; } catch { return start; } });
  return [v, x => { setV(x); try { sessionStorage.setItem(id, JSON.stringify(x)); } catch { /* 이번 화면에만 남는다 */ } }, () => { setV(start); try { sessionStorage.removeItem(id); } catch { /* 지울 것이 없다 */ } }];
}

// 열려 있는 창의 수만큼 방문 기록을 쌓아 두고, 뒤로 가기를 누르면 맨 위의 창만 닫는다
const layers: (() => void)[] = []; let moving = false, hearing = false, timer: ReturnType<typeof setTimeout>;
const depth = () => Number(history.state?.layer) || 0;
function level() { // 창이 닫혔다 바로 다시 열리는 일이 있어 한 박자 뒤에 맞춘다
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (moving) return;
    const gap = layers.length - depth();
    if (gap > 0) for (let i = depth() + 1; i <= layers.length; i++) history.pushState({ ...history.state, layer: i }, '');
    else if (gap < 0) { moving = true; history.go(gap); }
  }, 0);
}
function onPop() { if (moving) { moving = false; level(); return; } while (layers.length > depth()) layers.pop()!(); level(); }
/** 창이 열려 있는 동안 뒤로 가기를 누르면 앱에서 나가지 않고 그 창만 닫는다 */
export function useBack(open: boolean, close: () => void) {
  const last = useRef(close);
  useEffect(() => { last.current = close; });
  useEffect(() => {
    if (!open) return;
    if (!hearing) { hearing = true; addEventListener('popstate', onPop); }
    const me = () => last.current(); layers.push(me); level();
    return () => { const i = layers.indexOf(me); if (i >= 0) { layers.splice(i, 1); level(); } };
  }, [open]);
}

/** 화면 가운데 뜨는 알림. red 긴급, again 닫은 뒤 다시 알릴 때까지(분). null이면 같은 일로는 다시 띄우지 않는다 */
export type Alert = { id: string; red: boolean; title: string; lines: string[]; again: number | null; go?: 'trend' };
/** 출동 중에 생긴 위험. 방류·큰비·강풍이 시작됨, 다른 곳이 긴급이 됨, 배가 멈춤, 완료 보고가 늦음. sit: 지금 상황 */
export function runAlerts(sit: Situation, run: Run, trip: Trip): Alert[] {
  const l: Alert[] = [], was = run.live!.sit, risk = (gate(sit).reasons as string[]).filter(r => r !== '일몰'), away = trip.ph !== 'home' && !(trip.ph === 'rest' && trip.at === 'S'); // 밤에 쉬는 것은 계획에 들어 있다
  if (risk.length) l.push({ id: `risk-${risk}`, red: true, title: `${risk.join(', ')} 주의: ${away ? '배를 안전한 곳으로 옮겨 주세요' : '배를 내보내지 마세요'}`, lines: ['출동을 승인한 뒤에 상황이 바뀌었어요.', '무전으로 알리고, 계속할지 멈출지 정해 주세요.'], again: 10 });
  const up = (rank(sit.bs) as Key[]).filter(k => alertLevel(sit.bs[k]) === 2 && alertLevel(was.bs[k]) < 2 && !['work', 'done'].includes(trip.rows.find(r => r.k === k)?.ph ?? ''));
  if (up.length) l.push({ id: `up-${up}`, red: true, title: `긴급: ${up.map(k => `${k} ${NAME[k]}`).join(', ')} 차단막에 많이 쌓였어요`, lines: up.map(k => { const r = trip.rows.find(x => x.k === k); return `${k} ${why(sit.bs[k])}. ${r ? `${stamp(run, r.arr)} 도착 예정이에요.` : '이번 길에 없는 곳이에요. 출동을 중단하면 길을 다시 고를 수 있어요.'}`; }), again: 10 });
  const next = trip.rows.find(r => r.ph === 'go');
  if (trip.halt?.on && trip.halt.h >= NOTICE) l.push({ id: `halt-${trip.to}-${run.plan.halts?.[trip.to as Key]?.length}`, red: false, title: `수거선이 ${fmt(trip.halt.h)}째 멈춰 있어요`, lines: ['무전으로 확인하고, 다시 출발하면 눌러 주세요.', ...(next ? [`지금 출발해도 ${port(next.k)} 도착이 예정보다 ${fmt(next.slip)} 늦어요.`] : [])], again: 10 });
  if (trip.wait >= SLOW) l.push({ id: `wait-${trip.at}`, red: false, title: `${port(trip.at)} 완료 보고가 ${fmt(trip.wait)}째 늦어요`, lines: ['현장에 무전으로 확인해 주세요. 보고를 받아야 배가 다음 곳으로 가요.'], again: 10 });
  return l;
}
/** 띄울 알림 하나를 고른다. 화면을 연 뒤 잠깐 기다렸다가 시작하고, paused인 동안에는 띄우지 않는다. reset: 닫아 둔 것을 모두 잊는다 */
export function useAlerts(list: Alert[], paused: boolean) {
  const [on, setOn] = useState(false), [off, setOff] = useState<Record<string, number>>({}), [t, setT] = useState(0);
  useEffect(() => { const x = setTimeout(() => setOn(true), 1500); return () => clearTimeout(x); }, []);
  const wake = Math.min(Infinity, ...list.map(a => off[a.id]).filter(v => v > t));
  useEffect(() => { if (wake === Infinity) return; const x = setTimeout(() => setT(Date.now()), Math.max(0, wake - Date.now()) + 50); return () => clearTimeout(x); }, [wake]);
  return {
    show: on && !paused ? list.find(a => !(off[a.id] > t)) ?? null : null,
    close: (a: Alert) => { const now = Date.now(); setT(now); setOff(o => ({ ...o, [a.id]: a.again === null ? Infinity : now + a.again * MIN })); },
    reset: () => setOff({}),
  };
}

/** 잠깐 뜨는 확인 글 */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => { if (!toast) return; const x = setTimeout(() => setToast(null), toast.bad ? 9000 : 5000); return () => clearTimeout(x); }, [toast]);
  return [toast, useCallback((text: string, bad = false) => setToast({ text, bad }), []), useCallback(() => setToast(null), [])] as const;
}

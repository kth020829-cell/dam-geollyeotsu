'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Help from './Help';
import { useBack } from './hooks';
import { mini } from '@/lib/mini';
import { NAME, alertLevel, amount, cleared, num, pct, plans, reel, route, shipText, usvAt } from '@/lib/sim';
import { PRESETS } from '@/lib/scenario';
import type { Key, Plan, Situation } from '@/lib/types';
import type { Routes } from './Sheet';

type Amt = { in: number; out: number; top?: number; ph: string };
type Seen = { t: number; day: number; night: boolean; amt: Record<Key, Amt> };
const KEYS: Key[] = ['A', 'B', 'C'], LEVEL = ['정상', '주의', '긴급'], CASES = ['after', 'b', 'all'].map(id => PRESETS.find(p => p.id === id)!);
const at = (sit: Situation, plan: Plan, h: number) => Object.fromEntries(KEYS.map(k => [k, amount(sit.bs, plan, k, h)])) as Record<Key, Amt>;

/** 시뮬레이션 모드. 간단한 작은 지도에서 배가 돌며 치우는 모습을 처음부터 끝까지 보여준다. 실제 출동과 기록은 건드리지 않는다 */
export default function Sim({ now, onClose }: { now: Situation; onClose: () => void }) {
  const [real] = useState(now), [pid, setPid] = useState('after'), [sit, setSit] = useState(() => CASES[0].sit() as Situation), [key, setKey] = useState<string | null>(null), [on, setOn] = useState(true), [fast, setFast] = useState(false), [seen, setSeen] = useState<Seen | null>(null);
  const P = useMemo(() => plans(sit.bs) as Routes, [sit]);
  const plan = P.all.find(p => p.key === key) ?? P.best, film = useMemo(() => reel(plan), [plan]);
  const box = useRef<HTMLDivElement>(null), map = useRef<ReturnType<typeof mini> | null>(null), tags = useRef<Partial<Record<string, HTMLElement | null>>>({}), sec = useRef(0), live = useRef({ sit, plan, film, on, fast });
  useEffect(() => { live.current = { sit, plan, film, on, fast }; });
  useBack(true, onClose);

  useEffect(() => {
    const m = mini(box.current!); map.current = m;
    let raf = 0, last = performance.now(), told = 0;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      const { sit, plan, film, on, fast } = live.current, dt = Math.min(0.1, (time - last) / 1000); last = time;
      if (on && sec.current < film.seconds) sec.current = Math.min(film.seconds, sec.current + dt * (fast ? 2.5 : 1));
      const s = film.at(sec.current), amt = at(sit, plan, s.hours), b = s.boat;
      if (time - told > 120) { told = time; setSeen({ t: s.t, day: s.day, night: s.night, amt }); }
      m.render({ bs: sit.bs, amt, hours: s.hours, boat: b.path ? { leg: b.from + b.to, f: b.f } : { at: b.at }, usv: usvAt(plan, s.t).u, loose: 1, drone: null, rain: false, spillway: false, route: plan, pip: null }, time, dt);
      const [W, H] = m.size;
      for (const k of [...KEYS, 'dock', 'intake']) {
        const el = tags.current[k]; if (!el) continue;
        const [x, y] = m.project(k), w = el.offsetWidth, h = el.offsetHeight;
        el.style.visibility = x < -20 || x > W + 20 || y < 0 || y > H + 30 ? 'hidden' : 'visible';
        el.style.transform = `translate(${Math.min(Math.max(x - w / 2, 6), W - w - 6)}px, ${Math.min(Math.max(y - h, 6), H - h - 6)}px)`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); m.dispose(); map.current = null; };
  }, []);

  function again() { sec.current = 0; setSeen(null); setOn(true); }
  /** 상황을 바꾸고 처음부터 다시 보여준다 */
  function choose(id: string) { setPid(id); setSit(id === 'now' ? real : CASES.find(c => c.id === id)!.sit() as Situation); setKey(null); again(); }
  const over = !!seen && seen.t >= 1, amt = seen?.amt ?? at(sit, plan, 0), spill = KEYS.reduce((n, k) => n + amt[k].out, 0);
  const state = (k: Key): [string, string] => { const a = amt[k]; return a.ph === 'work' ? ['치우는 중', 'work'] : a.ph === 'done' ? ['완료', 'ok'] : a.ph === 'over' ? ['넘침', 'lv2'] : [LEVEL[alertLevel(sit.bs[k])], `lv${alertLevel(sit.bs[k])}`]; };
  const word = (k: Key) => { const a = amt[k]; return a.top === undefined ? `${num(a.in)}㎡` : `${cleared(a.top, a.in)}% 치움`; };
  return (
    <section className="simbox" aria-label="시뮬레이션">
      <div ref={box} data-pad="280" className="map" role="group" aria-label="간단한 작은 지도">
        {KEYS.map(k => <button key={k} type="button" className="tag" ref={el => { tags.current[k] = el; }} onClick={() => map.current?.view(map.current.focus === k ? null : k)}><b>{k} {NAME[k]} <i className={`lv ${state(k)[1]}`}>{state(k)[0]}</i></b><small>{word(k)}</small></button>)}
        <span className="tag place" ref={el => { tags.current.dock = el; }}>선착장</span>
        <span className="tag place" ref={el => { tags.current.intake = el; }}>취수탑</span>
        <div className="zoom"><button type="button" aria-label="확대" onClick={() => map.current?.zoom(0.82)}>+</button><button type="button" aria-label="축소" onClick={() => map.current?.zoom(1.22)}>−</button><button type="button" onClick={() => map.current?.view(null)}>전체</button></div>
        <div className="mid"><p className="clock" role="status">{over ? `${seen.day}일 만에 모두 돌았어요` : seen?.night ? `${seen.day}일째, 밤이라 쉬는 중` : `${seen?.day ?? 1}일째, ${shipText(plan, seen?.t ?? 0)}`}</p></div>
      </div>
      <button type="button" className="simout" onClick={onClose}>실제 지도로 돌아가기</button>
      <div className="rank sim">
        <h2><span>시뮬레이션 <Help about="시뮬레이션"><p>알아보기 쉽게 줄여 그린 지도라, 호수 모양과 거리는 실제와 달라요. 실제 출동과 기록은 바뀌지 않아요.</p><p>배는 낮에 하루 한 곳씩 8시간 치우고, 쌓인 것의 90%를 치운다고 가정했어요. 며칠 걸리는 일을 1분 안에 보여줘요.</p></Help></span><span className="src">가정</span></h2>
        <div className="cases" role="group" aria-label="상황 고르기">{[{ id: 'now', name: '지금 상황' }, ...CASES].map(c => <button key={c.id} type="button" aria-pressed={pid === c.id} onClick={() => choose(c.id)}>{c.name}</button>)}</div>
        <label className="way">도는 순서<select value={plan.key} onChange={e => { setKey(e.target.value); again(); }}>{P.few.map(p => <option key={p.key} value={p.key}>{route(p)}{p === P.best ? ' (추천)' : p.late.length ? ` (${p.late.join(', ')} 늦음)` : ''}</option>)}</select></label>
        <ul className="meters">{plan.ord.map(x => { const k = x as Key, a = amt[k], b = sit.bs[k]; return <li key={k}><b>{k} {NAME[k]}</b><span>{word(k)}</span><div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, a.in / b.lim * 100)}%` }} className={a.ph === 'over' || (a.top === undefined && pct(b) >= 80) ? 'hot' : ''} /></div>{a.out > 0 && <small>{num(a.out)}㎡가 넘쳤어요</small>}</li>; })}</ul>
        {over && <p className={spill > 0 ? 'warn' : 'note'}>{spill > 0 ? `이 순서로는 모두 ${num(spill)}㎡가 넘쳐요. 추천 순서와 비교해 보세요.` : '넘친 곳 없이 모두 치웠어요.'}</p>}
        <div className="two">
          <button type="button" className="soft on" onClick={() => (over ? again() : setOn(!on))}>{over ? '다시 보기' : on ? '멈춤' : '이어서 보기'}</button>
          <button type="button" className="soft" aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? '보통 빠르기' : '더 빠르게'}</button>
        </div>
      </div>
    </section>
  );
}

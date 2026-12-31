'use client';
import { useEffect, useRef, useState } from 'react';
import Help from './Help';
import { world } from '@/lib/world';
import { NAME, alertLevel, amount, cleared, field, fmt, leftText, num, onSite, place, playback, secAt, usvAt } from '@/lib/sim';
import type { Focus, Key, Plan, Run, Situation, SkyView, Spot, SpotKey, Spots } from '@/lib/types';

type Amt = { in: number; out: number; top?: number; ph: string; left?: number };
type Props = { /** 지금 보여줄 상황. 실제 출동 중에는 승인한 뒤에 새로 받은 값이 들어온다 */ sit: Situation; route: Plan | null; run: Run | null; /** 지금 하늘. 빠르게 돌려 보는 동안에는 낮밤만 재생에 맞춘다 */ sky: SkyView; focus: Focus; /** 갈 곳을 고르는 중인지. 이때 차단막 이름표를 누르면 넣거나 뺀다 */ choosing: boolean; /** 무인선이 흩어진 부유물을 다 모은 뒤인지 */ swept: boolean; usvTag: string[]; shipTag: string[] | null; /** 담당자가 누른 물 위 지점 */ spots: Spots; onPick: (k: Key | SpotKey | 'usv' | 'ship') => void; /** 고르는 중에 지도를 눌렀을 때. 배가 갈 수 없는 곳이면 null */ onSpot: (s: Spot | null) => void; /** 움직인 화면 시간(초). 매 프레임 부른다 */ onTick: (sec: number) => void; onDone: () => void; /** 시뮬레이션 모드에 가려져 있는지. 배의 시간은 그대로 흐르고 그리기만 쉰다 */ paused: boolean; /** 시뮬레이션 모드를 여는 일. 열 수 없는 때면 null */ onSim: (() => void) | null };
const KEYS: Key[] = ['A', 'B', 'C'], LEVEL = ['정상', '주의', '긴급'];
/** 지도에 적는 곳 이름. near는 가까이 볼 때만 보이는 이름 */
const PLACES = [['dam', '대청댐', false], ['문의대교', '문의대교', false], ['회남대교', '회남대교', false], ['장계대교', '장계대교', false], ['dock', '선착장', true], ['intake', '취수탑', true]] as const;

export default function Map3D(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const tags = useRef<Partial<Record<string, HTMLElement | null>>>({});
  const map = useRef<ReturnType<typeof world> | null>(null);
  const live = useRef(p);
  const [phase, setPhase] = useState<Record<string, string>>({});
  useEffect(() => { live.current = p; });
  useEffect(() => { map.current?.view(p.focus); }, [p.focus]);
  const pad = p.choosing ? 416 : p.run?.live ? 332 : 0;
  useEffect(() => { map.current?.side(pad); }, [pad]); // 출동 준비 창과 출동 현황에 차단막이 가려지지 않게 한다

  useEffect(() => {
    const w = world(box.current!);
    map.current = w;
    // 지도를 옮기려고 끈 것과 지점을 누른 것을 구분한다
    let from = [0, 0];
    w.canvas.addEventListener('pointerdown', (e: PointerEvent) => { from = [e.clientX, e.clientY]; });
    w.canvas.addEventListener('click', (e: MouseEvent) => { if (live.current.choosing && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) live.current.onSpot(w.pick(e.clientX, e.clientY) as Spot | null); });
    let raf = 0, last = performance.now(), now0 = '', done = false, shown = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const { sit, route, run, swept, onTick, onDone } = live.current, spots = (run?.plan.spots ?? live.current.spots) as Spots, dots = Object.keys(spots) as SpotKey[], dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let t = 0, hours = 0, boat: object = { at: 'S' }, trail: number[] | null = null, rest = false, sky = live.current.sky;
      if (!run) now0 = '';
      else {
        if (now0 !== run.at + run.fast) { now0 = run.at + run.fast; done = false; }
        const pb = playback(run.plan), played = secAt(run, Date.now()); // 어느 기기에서 보아도 배가 같은 곳에 있다
        t = played / pb.seconds;
        const s = pb.at(t);
        hours = s.hours; boat = s.boat; rest = s.night;
        if (run.live) trail = run.plan.stops.map(x => (hours >= x.arr ? 1 : s.boat.to === x.k ? s.boat.f ?? 0 : 0));
        if (run.fast) sky = { ...sky, alt: s.night ? -12 : 38, az: s.night ? 250 : 160 };
        onTick(played);
        if (t >= 1 && !done) { done = true; onDone(); }
      }
      if (live.current.paused) return;
      const amt = Object.fromEntries(KEYS.map(k => [k, (run?.live ? (run.fast ? field(run.live.sit.bs, run.plan, k, hours, run.live.left, true) : onSite(sit.bs, run.live.sit.bs, run.plan, k, hours, run.live.left)) : run ? amount(sit.bs, run.plan, k, hours) : { in: sit.bs[k].a, out: 0, ph: 'wait' }) as Amt])) as Record<string, Amt>;
      for (const k of dots) { const s = run?.plan.stops.find(x => x.k === k); amt[k] = { in: 0, out: 0, ph: !s || hours < s.arr ? 'wait' : hours < s.fin ? 'work' : 'done' }; }
      const ph = Object.entries(amt).map(([k, a]) => k + a.ph).join();
      if (ph !== shown) { shown = ph; setPhase(Object.fromEntries(Object.entries(amt).map(([k, a]) => [k, a.ph]))); }
      w.render({ bs: sit.bs, amt, hours, boat, rest, spots: dots.map(k => spots[k]), usv: run ? usvAt(run.plan, t).u : null, loose: swept ? 0 : 1, spillway: sit.discharging, route: run?.plan ?? route, trail, sky }, now, dt);
      const mood = sky.alt < -5 ? 'night' : sky.alt < 5 ? 'dusk' : sky.rain > 0 || sky.cloud > 0.8 || sky.fog > 0 ? 'gray' : 'day', el0 = box.current!;
      if (el0.dataset.mood !== mood) el0.dataset.mood = mood;
      const [W, H] = w.size, close = w.far < 110, put: { el: HTMLElement; x: number; y: number; w: number; h: number; bar: boolean }[] = [];
      for (const k of [...KEYS, ...dots, ...PLACES.map(x => x[0]), 'usv', 'ship']) {
        const el = tags.current[k];
        if (!el) continue;
        const spot = spots[k as SpotKey], [x, y] = w.project(spot ? [spot.x, spot.z] : k), hw = el.offsetWidth / 2, hh = k === 'usv' || k === 'dam' ? -12 : el.offsetHeight; // 무인선과 댐 이름표는 배와 차단막을 가리지 않게 아래에 둔다
        const hide = x < -20 || x > W + 20 || y < 0 || y > H + 30 || (!close && !!el.dataset.near);
        el.style.visibility = hide ? 'hidden' : 'visible';
        put.push({ el, x: Math.min(Math.max(x - hw, 6), W - hw * 2 - 6), y: Math.min(Math.max(y - hh, 6), H - el.offsetHeight - 6), w: hw * 2, h: el.offsetHeight, bar: k in sit.bs && !hide });
        const st = el.querySelector('small');
        if (st && k in sit.bs) {
          const a = amt[k], b = sit.bs[k as Key];
          const txt = !run ? `${num(b.a)}㎡, ${leftText(b)}` : run.live && a.ph === 'done' ? `${cleared(a.top, a.in)}% 치움, ${num(a.in)}㎡ 남음` : run.live && a.ph === 'work' ? (run.fast ? `${cleared(a.top, a.in)}% 치움` : '완료 보고 전') : a.ph === 'work' ? '배와 굴삭기 작업' : a.ph === 'done' ? (a.out ? `수거함, ${num(a.out)}㎡ 퍼짐` : '90% 수거') : a.ph === 'over' ? `넘침 ${num(a.out)}㎡` : a.left === Infinity ? '여유 있음' : `${fmt(a.left ?? null)} 남음`;
          if (st.textContent !== txt) st.textContent = txt;
        }
      }
      // 석호와 추소는 가까워서 멀리서 보면 이름표가 겹친다. 위쪽 이름표를 더 올린다
      const bars = put.filter(q => q.bar).sort((a, b) => b.y - a.y);
      bars.forEach((q, i) => { for (const r of bars.slice(0, i)) if (q.x < r.x + r.w + 4 && r.x < q.x + q.w + 4 && q.y + q.h + 4 > r.y && q.y < r.y + r.h) q.y = Math.max(6, r.y - q.h - 4); });
      for (const q of put) q.el.style.transform = `translate(${q.x}px, ${q.y}px)`;
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); w.dispose(); map.current = null; };
  }, []);

  return (
    <div ref={box} data-pad="250" className="map" role="group" aria-label="대청호와 차단막 3D 지도">
      {PLACES.map(([k, name, near]) => <span key={k} className="tag place" data-near={near || undefined} ref={el => { tags.current[k] = el; }}>{name}</span>)}
      {KEYS.map(k => {
        const ph = p.run ? phase[k] : 'wait', lv = ph === 'over' ? 2 : alertLevel(p.sit.bs[k]);
        const [name, cls] = ph === 'done' ? ['완료', 'ok'] : ph === 'work' ? [p.run?.live ? '작업 중' : '수거 중', 'work'] : ph === 'over' ? ['넘침', 'lv2'] : [LEVEL[lv], `lv${lv}`];
        const ord = (p.run?.plan ?? (p.choosing ? p.route : null))?.ord, off = !!ord && !ord.includes(k); // 이번에 가지 않는 곳
        return <button key={k} type="button" className={`tag${off ? ' off' : ''}`} aria-pressed={p.choosing ? !off : undefined} ref={el => { tags.current[k] = el; }} onClick={() => p.onPick(k)}><b>{k} {NAME[k]} <i className={`lv ${cls}`}>{name}</i>{off && <> <i className="lv">안 감</i></>}</b><small /></button>;
      })}
      {(Object.keys(p.run?.plan.spots ?? p.spots) as SpotKey[]).map(k => {
        const ph = p.run ? phase[k] : 'wait', [name, cls] = ph === 'done' ? ['들름', 'ok'] : ph === 'work' ? ['작업 중', 'work'] : ['들를 곳', ''];
        return <button key={k} type="button" className="tag spot" aria-label={p.choosing ? `${place(k)} 빼기` : undefined} ref={el => { tags.current[k] = el; }} onClick={() => p.onPick(k)}>{place(k)} <i className={`lv ${cls}`}>{name}</i>{p.choosing && ' ✕'}</button>;
      })}
      <button type="button" className="tag boat" ref={el => { tags.current.usv = el; }} onClick={() => p.onPick('usv')}>무인선 <i className={`lv ${p.usvTag[1]}`}>{p.usvTag[0]}</i></button>
      {p.shipTag && <button type="button" className="tag boat ship" ref={el => { tags.current.ship = el; }} onClick={() => p.onPick('ship')}>수거선 <i className={`lv ${p.shipTag[1]}`}>{p.shipTag[0]}</i></button>}
      <div className="zoom">{p.onSim && <button type="button" className="simgo" onClick={p.onSim}>시뮬레이션</button>}<button type="button" aria-label="확대" onClick={() => map.current?.zoom(0.82)}>+</button><button type="button" aria-label="축소" onClick={() => map.current?.zoom(1.22)}>−</button><button type="button" onClick={() => map.current?.view(null)}>전체</button><Help about="지도 움직이는 법"><p><b>마우스</b> 끌면 옮기고, 휠을 굴리면 확대하고, 오른쪽 버튼으로 끌면 돌아가요.</p><p><b>휴대폰</b> 한 손가락으로 옮기고, 두 손가락으로 확대하거나 돌려요.</p><p>&lsquo;전체&rsquo;를 누르면 처음 모습으로 돌아와요.</p></Help></div>
      <small className="credit">지도 © OpenStreetMap 기여자</small>
    </div>
  );
}

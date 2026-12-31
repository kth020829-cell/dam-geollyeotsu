'use client';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Map3D from './Map3D';
import SkyBox, { seenAt, skyView } from './SkyBox';
import Bangul, { type Msg } from './Bangul';
import Trend from './Trend';
import Usv, { usvLabel } from './Usv';
import Dispatches from './Dispatches';
import CarePanel from './CarePanel';
import GearPanel from './GearPanel';
import Help from './Help';
import Sheet, { type Routes } from './Sheet';
import TripCard, { shipLabel, stamp } from './TripCard';
import Handover, { HandoverPopup, unread } from './Handover';
import { runAlerts, useAlerts, useDam, useToast, type Alert } from './hooks';
import { addCheck, addNote, approve, ask, careOf, chatSetting, copyTrial, endTrial, finishRepair, gearOf, keepTrial, logout, readNotes, records, removeGear, removeNote, runOp, saveGear, saveMeasured, startTrial, stepTrial, trialStore, type RunOp, type Trial } from '@/lib/api';
import { lacking } from '@/lib/gear';
import { BLANK, news, viewRun } from '@/lib/records';
import { NAME, SPOTS, alertLevel, clockOf, field, fmt, gate, isSpot, leftText, num, pct, plans, playback, rank, route, shipText, skipped, suggest, trip as tripAt, usvAt, usvLog, why } from '@/lib/sim';
import { PRESETS, react } from '@/lib/scenario';
import { flooding, outlook } from '@/lib/trend';
import type { Focus, Gear, Key, News, Run, Situation, Spot, SpotKey, Spots, State, Trip } from '@/lib/types';
import logo from '@/public/logo.png';

const Sim = dynamic(() => import('./Sim'), { ssr: false });
const LEVEL = ['정상', '주의', '긴급'], KEYS: Key[] = ['A', 'B', 'C'];
/** 긴급인데 아직 출동하지 않았을 때 다시 알리는 간격(분) */
const REMIND = 1;
const TABS = [['chat', '방울이'], ['trend', '추이'], ['usv', '무인선'], ['gear', '장비'], ['log', '출동기록'], ['care', '점검·수리'], ['note', '인수인계']] as const;
export default function Console({ user }: { user: string }) {
  const id = useRef(1), [msgs, setMsgs] = useState<Msg[]>([]);
  const add = useCallback((who: Msg['who'], text: string, tag?: string) => setMsgs(m => [...m, { id: id.current++, who, text, tag }]), []);
  const { now, link, time, state, net, model, live, refresh } = useDam((s, n) => add('bangul', `지금 대청댐 수위는 EL.${n.dam.level}m예요. ${react(s)}`));
  const [hypo, setHypo] = useState<Situation | null>(null); // 담당자가 가정해 본 상황. 없으면 실제 상황
  const [past, setPast] = useState<(Situation | null)[]>([]);
  const [focus, setFocus] = useState<Focus>(null);
  const [picks, setPicks] = useState<Key[] | null>(null); // 담당자가 이번 출동에서 가기로 고른 곳. 아직 고르지 않았으면 급한 곳을 먼저 골라 둔다
  const [spots, setSpots] = useState<Spots>({}); // 담당자가 지도에서 누른 물 위 지점
  const [aim, setAim] = useState(false); // 휴대폰에서 창을 접고 지점을 찍는 중
  const [miss, setMiss] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false), [fail, setFail] = useState(''), [sending, setSending] = useState(false); // fail 승인하지 못한 까닭
  const [tried, setTried] = useState<Trial | null>(trialStore.get); // 이 화면에서만 가정해 본 출동
  const [peek, setPeek] = useState<Run | null>(null); // 승인 전에 지도에서 미리 보는 길
  const [sec, setSec] = useState(0); // 지도가 움직인 화면 시간(초)
  const shown = useRef(0), drawn = useRef(0); // drawn 마지막으로 화면을 고친 때
  const [last, setLast] = useState<Run | null>(null); // 방금 끝난 출동
  const [fresh, setFresh] = useState(false); // 아직 보지 않은 새 보고서
  const [later, setLater] = useState(false); // 특이사항 창을 '나중에 보기'로 닫았는지
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('chat');
  const [chatOn, setChatOn] = useState(chatSetting.get);
  const [thinking, setThinking] = useState(false); // AI 답을 기다리는 중
  const [simOn, setSimOn] = useState(false); // 작은 지도로 보는 시뮬레이션 모드
  const [toast, tellToast, hideToast] = useToast();
  const side = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), scene = useRef(0), armed = useRef(0); // scene 상황이 바뀐 횟수, armed 가정한 출동을 멈춰도 되는지 물은 때

  const trial = tried && tried.over === (state.run?.at ?? '') ? tried : null; // 가정하는 사이에 실제 출동이 시작되거나 끝나면 실제를 보여준다
  const saved = trial ? trial.state.run : state.run, run = useMemo(() => (saved ? viewRun(saved) as Run : null), [saved]), real = !!run && !trial, busy = real || !!trial?.copy; // real 실제 시각에 맞춰 움직이는 출동 중, busy 실제 출동이 있어 상황을 가정해 볼 수 없음
  const sit = trial && run ? run.live!.sit : real ? live : hypo ?? live;
  const care = careOf(state), gear = gearOf(state), notes = state.notes, logs = state.dispatches;

  /** 챗봇을 꺼 두면 방울이는 말하지 않는다. 지도, 알림, 출동은 그대로 작동한다 */
  const say: typeof add = (...m) => { if (chatOn) add(...m); };
  function toggleChat(on: boolean) { setChatOn(on); chatSetting.set(on); if (on) add('bangul', `다시 왔어요. ${react(sit)}`); }

  const day = useMemo(() => (sit.live ? clockOf(time) : null), [sit.live, time]); // 실제 상황이면 지금부터 해가 떠 있는 동안만 움직인다
  const stops = useMemo(() => picks ?? suggest(sit.bs, day) as Key[], [picks, sit.bs, day]);
  const order = rank(sit.bs) as Key[], P = useMemo(() => plans(sit.bs, stops, spots, day) as Routes, [sit.bs, stops, spots, day]), dots = Object.keys(spots) as SpotKey[];
  const plan = P.all.find(p => p.key === picked) ?? P.best, safe = gate(sit), top = alertLevel(sit.bs[order[0]]);
  const left = skipped(sit.bs, plan) as { k: Key; out: number }[], lack = lacking(gear) as Gear[];
  const sky = useMemo(() => skyView(sit, now, time), [sit, now, time]), ahead = useMemo(() => outlook(now, model, live.bs).stage as number, [now, model, live.bs]);

  const show = run ?? peek, prog = show ? Math.min(1, sec / playback(show.plan).seconds) : 0, tick = show?.fast ? playback(show.plan).at(prog) : null;
  const on = run ?? last, at = run ? prog : 1, boat = on ? usvAt(on.plan, at) : null, trip = run?.live ? tripAt(run.live.sit.bs, run.live.base, run.plan, sec, run.live.left, run.fast ? 0 : (+time - +new Date(run.at)) / 36e5) as Trip : null;
  const logAll = useMemo(() => (on ? usvLog(on.plan) : []), [on]), label = usvLabel(peek ? usvAt(peek.plan, prog) : boat, safe.reasons);
  /** 지도가 매 프레임 알려주는 화면 시간. 화면은 0.2초만큼 나아갔거나 바뀐 지 1초가 지났을 때 고친다 */
  function onTick(s: number) { const t = performance.now(); if (s !== shown.current && (Math.abs(s - shown.current) >= 0.2 || t - drawn.current >= 1000)) { shown.current = s; drawn.current = t; setSec(s); } }

  const mine = unread(notes, user), broken = care.repairs.filter(r => !r.doneAt).map(r => r.part), reading = mine.length > 0 && !later;
  // 긴급인 곳이 있는데 출동하지 않고 있으면 1분마다 다시 알린다. 나갈 수 없는 때에는 크게 한 번만 알리고, 나갈 수 있게 되면 다시 알린다
  const hot = order.filter(k => alertLevel(sit.bs[k]) === 2), warns = run && trip ? runAlerts(sit, run, trip) : [];
  const alerts: Alert[] = run ? warns : hot.length ? [{ id: `hot-${hot}-${safe.ok ? 'go' : safe.reasons}`, red: true, title: `긴급: ${hot.map(k => `${k} ${NAME[k]}`).join(', ')} 차단막에 많이 쌓였어요`, lines: [...hot.map(k => `${k} ${why(sit.bs[k])}.`), safe.ok ? '지금 바로 치워 주세요.' : `${safe.reasons.join(', ')} 때문에 지금은 못 나가요. 나갈 수 있게 되면 다시 알려 드릴게요.`], again: safe.ok ? REMIND : null }] : [];
  // 상류에서 큰물이 내려오면 하루에 한 번 알린다. 가정해 보는 동안에는 알리지 않는다
  const flood = !hypo && flooding(now, time), wave = now.river?.list.at(-1);
  if (flood && wave) alerts.push({ id: `flood-${new Date(+new Date(wave.at) + 9 * 36e5).toISOString().slice(0, 10)}`, red: false, title: '상류에서 큰물이 내려오고 있어요', lines: [`금강 ${now.river!.name}에 1초에 ${num(Math.round(wave.flow))}㎥가 흘러요. (${seenAt(wave.at, time)} 실측)`, '배와 사람을 안전한 곳에 두고, 부유물이 크게 늘 때를 준비해 주세요.'], again: null, go: 'trend' });
  const alarm = useAlerts(alerts, sheet || !!peek || reading || link === 'wait'), alert = alarm.show;

  function open(t: typeof tab) { setTab(t); if (t === 'log') setFresh(false); }
  const look3D = () => { setSimOn(false); stage.current?.scrollIntoView({ behavior: 'smooth' }); };
  function putTrial(t: Trial | null) { setTried(t); trialStore.set(t); }

  /** 출동에 생긴 일을 알린다. 내가 한 일도, 휴대폰이나 다른 PC에서 한 일도 똑같이 들린다 */
  function hear(l: News[], before: State, after: State, mock = false) {
    for (const n of l) {
      say('bangul', n.text);
      if (n.kind === 'start') { scene.current++; if (!mock) { setHypo(null); setPast([]); } shut(); setFocus(null); setLast(null); }
      if (n.kind === 'end') { scene.current++; setLast(after.dispatches[0]?.result === '완료' && !after.dispatches[0].early && before.run ? viewRun(before.run) as Run : null); setFresh(tab !== 'log'); setFocus(f => (f === 'usv' || f === 'ship' ? null : f)); }
    }
    if (l.length) tellToast(l.at(-1)!.text);
  }
  const ear = useRef(hear);
  useEffect(() => { ear.current = hear; });
  useEffect(() => { const a = records.onNews((l, x, y) => ear.current(l, x, y)), b = records.onRefuse(w => tellToast(w, true)); return () => { a(); b(); }; }, [tellToast]);

  /** 갈 곳에 넣거나 뺀다. 길은 고른 곳만으로 다시 비교한다. 적어도 한 곳은 남긴다 */
  function toggle(k: Key) { if (stops.length + dots.length === 1 && stops[0] === k) return; setPicks(stops.includes(k) ? stops.filter(x => x !== k) : [...stops, k]); setPicked(null); }
  /** 지도에서 누른 물 위 지점을 갈 곳에 넣는다. 배가 갈 수 없는 곳이면 s가 null */
  function spot(s: Spot | null) {
    const k = SPOTS.find(x => !spots[x as SpotKey]);
    if (s && k) { setSpots({ ...spots, [k]: s }); setPicked(null); }
    setMiss(!s ? '거기로는 배가 갈 수 없어요. 땅이나 차단막에 막히지 않은 물 위를 눌러 주세요.' : k ? '' : `지점은 ${SPOTS.length}곳까지 넣을 수 있어요. 하나를 빼고 다시 눌러 주세요.`);
    if (s) setAim(false);
  }
  function unspot(k: SpotKey) { if (!stops.length && dots.length === 1) return; setSpots(Object.fromEntries(Object.entries(spots).filter(([x]) => x !== k))); setPicked(null); setMiss(''); }
  /** 출동 준비 창을 닫으면 고른 것도 처음으로 돌린다 */
  function shut() { setSheet(false); setPeek(null); setPicks(null); setSpots({}); setAim(false); setMiss(''); setPicked(null); setFail(''); }

  /** 승인하기 전에 고른 길을 지도에서 미리 본다. 기록도 남기지 않고 상황도 바꾸지 않는다 */
  function look(on: boolean) { setFocus(null); setPeek(on ? { plan, at: new Date().toISOString(), fast: true } : null); if (on) stage.current?.scrollIntoView(); }

  /** 상황이 바뀔 때 한 곳에서 처리한다. next가 없으면 지금 실제 상황으로 돌아간다. 가정한 출동을 하고 있었으면 멈추고 기록을 남긴다 */
  function change(next: Situation | null, target?: Focus) {
    const to = next ?? live;
    const bad = next ? gate(to).reasons : [], did = !!run && Object.keys(run.live?.left ?? {}).length > 0;
    if (trial) finish(!bad.length && did ? stepTrial(trial, 'end') : stepTrial(trial, 'stop', { note: bad.length ? `${bad.join(', ')} 때문에 멈춤` : '상황이 바뀌어 멈춤' }));
    const newly = KEYS.filter(k => alertLevel(to.bs[k]) === 2 && alertLevel(sit.bs[k]) < 2);
    scene.current++; setPast(p => [...p.slice(-19), trial && run ? run.live!.sit : hypo]); setHypo(next); shut(); setLast(null); alarm.reset(); setFocus(target ?? newly[0] ?? null);
  }
  const BUSY = '지금은 실제 출동 중이라 상황을 가정해 볼 수 없어요. 출동이 끝나거나 중단하면 다시 해 볼 수 있어요.';
  /** 가정한 출동이 움직이는 동안에는 한 번 더 눌러야 다른 상황으로 바뀐다 */
  function hold() { if (!trial || Date.now() - armed.current < 6000) return false; armed.current = Date.now(); tellToast('가정한 출동이 진행 중이에요. 한 번 더 누르면 멈추고 바꿔요.'); return true; }
  async function send(text: string) {
    if (thinking) return;
    say('me', text); setThinking(true);
    const was = scene.current, r = await ask(text, sit, now);
    setThinking(false);
    if (r.kind === 'change' && busy) { say('bangul', BUSY); return; }
    if (r.kind !== 'change' && scene.current !== was) { say('bangul', '답을 쓰는 사이에 상황이 바뀌었어요. 다시 물어봐 주세요.'); return; }
    say('bangul', r.reset ? `${r.text} ${react(live)}` : r.text, r.kind !== 'answer' ? undefined : r.basic ? '기본 답변' : 'AI 답변');
    if (r.kind === 'change') change(r.reset ? null : r.next, r.action?.type === 'show' ? r.action.target : undefined);
    else if (r.action?.type === 'show') setFocus(r.action.target);
    else if (r.action?.type === 'approval') openSheet();
  }
  function preset(pid: string) { if (hold()) return; const p = PRESETS.find(x => x.id === pid)!, next = p.sit() as Situation; say('me', `가정: ${p.name}`); say('bangul', react(next)); change(next, next.discharging ? 'dam' : undefined); }
  /** 만든 사진으로 잰 넓이는 저장하지 않고 가정으로만 본다 */
  function tryArea(k: Key, a: number) { const next: Situation = { ...sit, live: undefined, bs: { ...sit.bs, [k]: { ...sit.bs[k], a } } }; say('me', `가정: ${k} ${NAME[k]}에 ${num(a)}㎡`); say('bangul', react(next)); change(next, k); look3D(); }
  function reality() { say('bangul', `지금 실제 상황으로 돌아왔어요. ${react(live)}`); change(null); }
  function undo() { if (!past.length || hold()) return; const b = past.at(-1) ?? null; change(b); setPast(p => p.slice(0, -2)); setFocus(null); say('bangul', `바로 전 상황으로 되돌렸어요. ${react(b ?? live)}`); }

  async function go() {
    if (sending) return;
    if (!sit.live) { const t = startTrial(plan.ord, spots, sit); if (!t) { setFail('이 길로는 출동할 수 없어요. 갈 곳을 다시 골라 주세요.'); return; } putTrial(t); hear(news(BLANK, t.state) as News[], BLANK as State, t.state, true); stage.current?.scrollIntoView(); return; }
    setSending(true); setFail('');
    const r = await approve(plan.ord, spots, sit); // 실제 출동은 승인한 순간의 시각으로 다시 계산한다
    setSending(false);
    if (r.ok) stage.current?.scrollIntoView(); else { setFail(r.why!); say('bangul', r.why!); }
  }
  /** 출동에 생긴 일을 기록한다. 가정한 출동이면 이 화면에만 */
  function act(type: RunOp, more: object = {}) { if (trial) { const t = stepTrial(trial, type, more); if (t.state.run) { hear(news(trial.state, t.state) as News[], trial.state, t.state, true); putTrial(t); } else finish(t); } else if (state.run) runOp(state.run.at, type, more); }
  /** 가정한 출동이 끝났을 때. 다녀온 곳은 치운 만큼 줄고, 가지 않은 곳은 그동안 더 쌓인 상황으로 이어진다 */
  function finish(t: Trial) {
    if (!trial || !run || t.state.run) return;
    putTrial(null);
    if (t.copy) { scene.current++; setFocus(null); tellToast('빠르게 보기를 마치고 실제 출동으로 돌아왔어요.'); return; }
    hear(news(trial.state, t.state) as News[], trial.state, t.state, true); keepTrial(t);
    const was = run.live!, rec = t.state.dispatches[0], done = rec?.result === '완료', end = rec?.early ? rec.hours : playback(run.plan).at(1).hours;
    const bs = Object.fromEntries(Object.entries(was.sit.bs).map(([k, b]) => [k, { ...b, a: Math.round(field(was.sit.bs, run.plan, k, end, was.left).in), r: was.left[k as Key] !== undefined ? 0 : b.r }])) as Situation['bs'];
    if (done) setPast(x => [...x.slice(-19), was.sit]);
    setHypo(done ? { ...was.sit, bs } : was.sit);
  }
  function done() { if (peek) look(false); else if (trial) finish(endTrial(trial)); } // 실제 출동은 서버가 마치고 알려 준다
  function hurry() { if (!state.run) return; scene.current++; putTrial(copyTrial(state.run)); tellToast('이 화면에서만 빠르게 돌려 봐요. 실제 출동은 그대로 이어져요.'); }
  /** 길을 비교할 때는 지도 전체를 보여준다 */
  function openSheet() { if (run) { const t = '지금 출동 중이에요. 수거가 끝나면 다시 승인할 수 있어요.'; say('bangul', t); tellToast(t); return; } setSimOn(false); setFocus(null); setPeek(null); setFail(''); setSheet(true); }
  function follow(k: 'ship' | 'usv') { setFocus(f => (f === k ? null : k)); look3D(); }

  const dam = now.dam;
  return (
    <div className="app">
      <header className="top">
        <h1><Image src={logo} alt="댐에 걸렸水" unoptimized loading="eager" /></h1>
        <dl><div><dt>댐</dt><dd>{dam.name}</dd></div><div><dt>수위</dt><dd>EL.{dam.level.toFixed(2)}m</dd></div><div><dt>저수율</dt><dd>{dam.storageRate}%</dd></div><div><dt>유입(하루 평균)</dt><dd>{dam.inflow}㎥/초</dd></div><div><dt>방류</dt><dd>{dam.outflow}㎥/초</dd></div><div><dt>{seenAt(dam.at, time)} 기준</dt><dd><span className="src">{dam.source}</span></dd></div></dl>
        <div className="who"><span>{user}</span><button type="button" onClick={() => logout()}>로그아웃</button></div>
      </header>
      {!net.on && <p className="offline" role="status">서버와 연결이 끊겼어요. 적은 기록은 여기에 모아 두었다가 이어지면 보내요.{net.wait > 0 && ` 보낼 기록 ${net.wait}건.`}</p>}
      <main>
        <div className={`stage${simOn ? ' simming' : ''}`} ref={stage}>
          <Map3D sit={sit} sky={sky} route={top > 0 || sheet ? plan : null} choosing={sheet && !peek} spots={spots} onSpot={spot} run={show} focus={focus} swept={!!last} usvTag={label} shipTag={trip ? shipLabel(trip) : peek ? ['미리보기', ''] : null} onPick={k => { if (k === 'usv') open('usv'); else if (isSpot(k)) { if (sheet && !peek) unspot(k as SpotKey); return; } else if (k !== 'ship' && sheet && !peek) { toggle(k as Key); return; } setFocus(f => (f === k ? null : k as Focus)); }} onTick={onTick} onDone={done} paused={simOn} onSim={sheet || peek ? null : () => { setSimOn(true); stage.current?.scrollIntoView(); }} />
          {simOn && <Sim now={sit} onClose={() => setSimOn(false)} />}
          <SkyBox now={now} time={time} link={link} onRefresh={refresh} />
          {trip && run ? <TripCard trip={trip} run={run} mode={real ? 'real' : trial!.copy ? 'copy' : 'trial'} warns={warns.map(w => `${w.title}.`)} following={focus === 'ship'} onFollow={() => follow('ship')} onAct={act} onFast={hurry} onBack={() => { putTrial(null); setFocus(null); }} />
          : <section className="rank" aria-label="급한 순서">
            <h2><span>지금 급한 순서 <Help about="급한 순서"><p>80% 넘게 찼거나 12시간 안에 가득 차면 긴급, 50% 넘게 찼거나 48시간 안에 가득 차면 주의예요.</p><p>같은 단계끼리는 가득 찰 때까지 남은 시간, 넘치면 닿는 곳(취수탑 등), 쌓인 넓이로 점수를 매겨요.</p></Help></span><span className="src">{sit.live ? '추정' : '가정'}</span></h2>
            <ol>{order.map((k, i) => { const b = sit.bs[k], lv = alertLevel(b); return <li key={k}><button type="button" aria-pressed={focus === k} onClick={() => setFocus(focus === k ? null : k)}><span className="no">{i + 1}</span><span><b>{k} {NAME[k]}</b><small>{pct(b)}% 참, {leftText(b)}</small></span><i className={`lv lv${lv}`}>{LEVEL[lv]}</i></button></li>; })}</ol>
            <button type="button" className="main-btn" disabled={!!peek} onClick={openSheet}>길 보고 출동 준비</button>
            {!safe.ok && <p className="hold">{safe.reasons.join(', ')} 때문에 출동 보류{hot.length > 0 && '. 나갈 수 있게 되면 알려 드려요'}</p>}
          </section>}
          <div className="mid">
            {!sit.live && !trial?.copy && <p className="hypo"><span>가정한 상황이에요</span>{!run && <button type="button" onClick={reality}>지금 상황으로</button>}</p>}
            {tick && show && <p className="clock">{peek ? '미리보기' : '빠르게 보기'} {show.plan.clock ? stamp(show, tick.hours) : `${tick.day}일째, ${tick.night ? '밤이라 쉬는 중' : `출동 후 ${fmt(tick.hours)}`}`}</p>}
          </div>
          {alert && <div className={`alarm${alert.red ? '' : ' halt'}`} role="alert"><div><b>{alert.title}</b>{alert.lines.map(x => <p key={x}>{x}</p>)}</div><button type="button" onClick={alert.go ? () => { alarm.close(alert); open('trend'); side.current?.scrollIntoView({ behavior: 'smooth' }); } : run ? () => { setFocus('ship'); look3D(); } : openSheet}>{alert.go ? '추이 보기' : run ? '위치 보기' : safe.ok ? '바로 치우기' : '상황 보기'}</button><button type="button" className="ghost" onClick={() => alarm.close(alert)}>{alert.again === null ? '확인했어요' : `${alert.again}분 뒤 다시 알림`}</button></div>}
          {sheet && <Sheet sit={sit} routes={P} plan={plan} stops={stops} early={picks === null} spots={spots} skipped={left} safe={safe} blind={!!sit.live && !now.weather} lack={lack} broken={broken} peek={!!peek} fail={fail} sending={sending} onPeek={look} aim={aim} miss={miss} onToggle={toggle} onRemove={unspot} onAim={on => { setAim(on); setMiss(''); if (on) stage.current?.scrollIntoView(); }} onPick={setPicked} onClose={shut} onGo={go} />}
        </div>
        <aside className="side" ref={side}>
          <div className="tabs" role="group" aria-label="오른쪽 창 고르기">
            {TABS.map(([k, name]) => { const dot = k === 'trend' ? ahead > 0 : k === 'log' ? fresh : k === 'gear' ? lack.length > 0 : k === 'care' ? broken.length > 0 : k === 'note' && mine.length > 0; return <button key={k} type="button" aria-pressed={tab === k} onClick={() => open(k)}>{name}{dot && <span className="dot" role="img" aria-label="확인할 것이 있어요" />}</button>; })}
          </div>
          {tab === 'chat' && <Bangul sit={sit} busy={busy} msgs={msgs} level={top} on={chatOn} thinking={thinking} canUndo={past.length > 0 && !busy} onToggle={toggleChat} onSend={send} onPreset={preset} onUndo={undo} />}
          {tab === 'trend' && <Trend now={now} sit={sit} model={model} measured={state.measured} time={time} onMeasure={(l, more) => { saveMeasured(l, more); tellToast(hypo ? '넓이를 저장했어요. 지금 상황으로 돌아가면 보여요.' : '넓이를 저장했어요. 지도와 급한 순서에 넣었어요.'); }} onTry={run ? null : tryArea} />}
          {tab === 'usv' && <Usv state={boat} ship={on ? (run ? shipText(run.plan, prog) : '선착장에 도착') : ''} hold={safe.reasons} log={logAll.filter(e => e.t <= at)} stamp={on?.plan.clock ? h => stamp(on, h) : null} broken={broken} onOpen={open} following={focus === 'usv'} onFollow={() => follow('usv')} />}
          {tab === 'gear' && <GearPanel list={gear} onSave={saveGear} onRemove={removeGear} />}
          {tab === 'log' && <Dispatches list={logs} going={run && trip && !trial?.copy ? { at: run.at, route: route(run.plan), by: run.live!.by, assumed: !!trial, did: trip.rows.filter(r => r.ph === 'done').length, all: trip.rows.length } : null} onShow={() => { setFocus('ship'); look3D(); }} />}
          {tab === 'care' && <CarePanel care={care} onCheck={addCheck} onFinish={finishRepair} />}
          {tab === 'note' && <Handover notes={notes} user={user} onAdd={addNote} onRead={readNotes} onRemove={removeNote} />}
          {reading && <HandoverPopup notes={mine} onRead={readNotes} onClose={() => setLater(true)} />}
        </aside>
      </main>
      {toast && <p className={`toast${toast.bad ? ' bad' : ''}`} role="status" onClick={hideToast}>{toast.text}</p>}
    </div>
  );
}

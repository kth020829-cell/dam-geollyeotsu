'use client';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import Handover, { HandoverPopup, unread } from './Handover';
import { seenAt } from './SkyBox';
import { Measure } from './Trend';
import Done, { type Did } from './Done';
import { asking, rowText, sentOf, shipLabel, shipLine, stamp } from './TripCard';
import { runAlerts, useDam, useToast } from './hooks';
import { addNote, logout, readNotes, records, removeNote, runOp, saveMeasured } from '@/lib/api';
import { viewRun } from '@/lib/records';
import { SKY } from '@/lib/scenario';
import { NAME, NOTICE, alertLevel, fmt, gate, isSpot, num, pct, port, rank, secAt, trip as tripAt } from '@/lib/sim';
import type { Key, Run, Trip } from '@/lib/types';
import logo from '@/public/logo.png';

const LEVEL = ['정상', '주의', '긴급'], ROW = { wait: ['예정', ''], go: ['가는 중', 'work'], work: ['작업 중', 'work'], done: ['완료', 'ok'] };

/** 현장 작업자가 휴대폰으로 보는 화면. 지금 할 일과 보고 버튼만 크게 보여준다. 승인과 중단은 담당자만 한다 */
export default function Field({ user }: { user: string }) {
  const { now, link, time, state, net, live, refresh } = useDam(), [toast, tell, hide] = useToast();
  const [ms, setMs] = useState(() => Date.now()), [fix, setFix] = useState<Key | null>(null), [later, setLater] = useState(false);
  useEffect(() => { const t = setInterval(() => setMs(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { const a = records.onNews(l => tell(l.at(-1)!.text)), b = records.onRefuse(w => tell(w, true)); return () => { a(); b(); }; }, [tell]);

  const run = useMemo(() => (state.run ? viewRun(state.run) as Run : null), [state.run]), left = run?.live?.left ?? {};
  const trip = run?.live ? tripAt(run.live.sit.bs, run.live.base, run.plan, secAt(run, ms), left, (ms - +new Date(run.at)) / 36e5) as Trip : null;
  const warns = run && trip ? runAlerts(live, run, trip) : [], stop = gate(live).reasons as string[], ask = trip && run ? asking(trip, run) : null, w = now.weather;
  const mine = unread(state.notes, user), at = state.run?.at ?? '', next = trip?.rows.find(r => r.ph === 'go');
  function report(k: Key, did: Did) { runOp(at, 'report', { k, ...did }); setFix(null); }

  return (
    <div className="site">
      <header className="top"><h1><Image src={logo} alt="댐에 걸렸水" unoptimized loading="eager" /></h1><div className="who"><span>{user}</span><button type="button" onClick={() => logout()}>로그아웃</button></div></header>
      {!net.on && <p className="offline" role="status">통신이 끊겼어요. 보고는 이 휴대폰에 모아 두었다가 이어지면 보내요.{net.wait > 0 && ` 보낼 보고 ${net.wait}건.`}</p>}
      <main>
        {warns.map(a => <div key={a.id} className={`card tell${a.red ? ' red' : ''}`} role="alert"><b>{a.title}</b>{a.lines.map(x => <p key={x}>{x}</p>)}</div>)}

        {trip && run ? <section className="card job" aria-label="지금 할 일">
          <h2>지금 할 일 <i className={`lv ${shipLabel(trip)[1]}`}>{shipLabel(trip)[0]}</i></h2>
          <p className="now">{shipLine(trip)}</p>
          {next && !trip.halt?.on && <p>{stamp(run, next.arr)} 도착 예정이에요.{next.slip >= NOTICE && ` 예정보다 ${fmt(next.slip)} 늦어요.`}</p>}
          {trip.ph === 'move' && <button type="button" className="do" onClick={() => runOp(at, 'halt')}>배가 멈췄어요</button>}
          {trip.ph === 'halt' && <button type="button" className="do go" onClick={() => runOp(at, 'resume')}>다시 출발했어요</button>}
          {ask && <Done key={ask} k={ask} top={trip.top} auto={trip.pct} trial={false} onReport={report} />}
        </section> : <section className="card job" aria-label="지금 할 일">
          <h2>지금 할 일</h2>
          <p className="now">지금은 출동이 없어요</p>
          <p>{stop.length ? `${stop.join(', ')} 때문에 배가 나갈 수 없어요.` : '담당자가 출동을 승인하면 여기에 바로 나와요.'}</p>
        </section>}

        {trip && run && <section className="card" aria-label="갈 곳">
          <h2>갈 곳</h2>
          <ol className="stops">{trip.rows.map((r, i) => <li key={r.k}>
            <span className="no">{i + 1}</span><span><b>{isSpot(r.k) ? port(r.k) : `${r.k} ${NAME[r.k as Key]}`}</b><small>{rowText(r, run)}</small></span>
            {r.ph === 'done' && !isSpot(r.k) ? <button type="button" className="soft" aria-label={`${port(r.k)} 치운 정도 고치기`} onClick={() => setFix(fix === r.k ? null : r.k as Key)}>고치기</button> : <i className={`lv ${ROW[r.ph][1]}`}>{ROW[r.ph][0]}</i>}
            {fix === r.k && <Done k={fix} top={r.top} auto={0} sent={sentOf(trip, run, fix)} trial={false} onClose={() => setFix(null)} onReport={report} />}
          </li>)}</ol>
        </section>}

        <section className="card" aria-label="차단막">
          <h2>차단막 <span className="src">추정</span></h2>
          <ul className="stops">{(rank(live.bs) as Key[]).map(k => { const b = live.bs[k], lv = alertLevel(b); return <li key={k}><span className="no">{k}</span><span><b>{NAME[k]}</b><small>{num(b.a)}㎡, {pct(b)}% 참</small></span><i className={`lv lv${lv}`}>{LEVEL[lv]}</i></li>; })}</ul>
          <Measure sit={live} measured={state.measured} time={time} onMeasure={(l, more) => { saveMeasured(l, more); tell('사진으로 잰 넓이를 보냈어요.'); }} onTry={null} />
        </section>

        <section className="card" aria-label="댐과 날씨">
          <h2>댐과 날씨</h2>
          <dl className="facts">{w && <div><dt>날씨</dt><dd>{SKY[w.sky]}, {w.temp}℃</dd></div>}{w && <div><dt>바람</dt><dd>{w.wind}m/초</dd></div>}<div><dt>방류</dt><dd>{now.dam.outflow}㎥/초</dd></div><div><dt>수위</dt><dd>EL.{now.dam.level.toFixed(2)}m</dd></div></dl>
          <p className="fine">{link === 'off' ? '새 자료를 받지 못해 전에 받은 값이에요. ' : ''}{!w && '날씨를 받지 못했어요. 현장에서 직접 확인해 주세요. '}댐 {seenAt(now.dam.at, time)} 기준{w && `, 날씨 ${seenAt(w.at, time)} 기준`}</p>
          <button type="button" className="soft" disabled={link === 'wait'} onClick={refresh}>{link === 'wait' ? '받는 중' : '새로 받기'}</button>
        </section>

        <section className="card"><Handover notes={state.notes} user={user} onAdd={(t, u) => { addNote(t, u); tell('특이사항을 남겼어요.'); }} onRead={readNotes} onRemove={removeNote} /></section>
      </main>
      {mine.length > 0 && !later && <HandoverPopup notes={mine} onRead={readNotes} onClose={() => setLater(true)} />}
      {toast && <p className={`toast${toast.bad ? ' bad' : ''}`} role="status" onClick={hide}>{toast.text}</p>}
    </div>
  );
}

'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import Done, { type Did } from './Done';
import Help from './Help';
import Modal from './Modal';
import { NOTICE, fmt, isSpot, num, port, timeText } from '@/lib/sim';
import type { RunOp } from '@/lib/api';
import type { Key, Run, Trip } from '@/lib/types';

const SHIP: Record<Trip['ph'], [string, string]> = { move: ['이동 중', 'work'], halt: ['멈춤', 'lv1'], work: ['작업 중', 'work'], report: ['보고 기다림', 'lv1'], rest: ['아침 기다림', ''], back: ['돌아오는 중', 'work'], home: ['도착', 'ok'] };
const ROW = { wait: ['예정', ''], go: ['가는 중', 'work'], work: ['작업 중', 'work'], done: ['완료', 'ok'] };
/** 수거선 상태 이름과 색 */
export const shipLabel = (t: Trip) => SHIP[t.ph];
/** 출동 후 h시간을 적는 법. 실제 출동은 실제 시각으로, 가정한 출동은 지난 시간으로 */
export const stamp = (run: Run, h: number) => (run.plan.clock ? timeText(run.at, h) : h < 24 ? `출동 후 ${fmt(h)}` : `${Math.floor(h / 24) + 1}일째`);
const far = (t: Trip) => `${port(t.to)}까지 ${t.km.toFixed(1)}km`;
/** 수거선이 지금 하는 일 한 줄 */
export const shipLine = (t: Trip) => ({
  move: `${far(t)}, ${fmt(t.eta)} 뒤 도착`, back: `${far(t)}, ${fmt(t.eta)} 뒤 도착`,
  halt: `${far(t)} 남은 곳에서 ${fmt(t.halt?.h ?? 0)}째 멈춰 있어요`,
  work: isSpot(t.at) ? `${port(t.at)}에 머물러요` : `${port(t.at)}에서 치우고 있어요`,
  report: `${port(t.at)}의 완료 보고를 기다려요`, rest: t.at === 'S' ? '선착장에서 해가 뜨기를 기다려요' : `${port(t.at)} 앞에서 밤을 보내요`, home: '선착장에 돌아왔어요',
})[t.ph];
/** 지금 완료 보고를 할 차단막. 배가 닿은 뒤에는 다 치우기 전에도 보고할 수 있다 */
export const asking = (t: Trip, run: Run): Key | null => { const k = t.at as Key; return t.at && t.at !== 'S' && !isSpot(t.at) && run.live!.left[k] === undefined && ['work', 'rest', 'report'].includes(t.ph) ? k : null; };
/** 갈 곳 한 줄의 작은 글 */
export const rowText = (r: Trip['rows'][number], run: Run) => (r.ph === 'done' ? (isSpot(r.k) ? '들렀어요' : `${r.rate}% 치움, 약 ${num(run.live!.left[r.k as Key]!)}㎡ 남음`) : `${stamp(run, r.arr)} 도착${r.ph === 'work' ? '' : ' 예정'}${r.slip >= NOTICE ? `, ${fmt(r.slip)} 늦음` : ''}`);
/** 이미 보낸 완료 보고. 고칠 때 처음 값으로 쓴다 */
export const sentOf = (t: Trip, run: Run, k: Key): Did => ({ pct: t.rows.find(r => r.k === k)?.rate ?? 0, how: run.live!.how[k] ?? 'hand' });

type Props = { trip: Trip; run: Run; /** real 실제 출동, trial 가정한 출동, copy 실제 출동을 빠르게 돌려 보는 것 */ mode: 'real' | 'trial' | 'copy'; /** 닫은 알림도 여기에는 남는다 */ warns: string[]; following: boolean; onFollow: () => void; onAct: (type: RunOp, more?: object) => void; onFast: () => void; onBack: () => void };

/** 출동 현황. 배의 위치와 도착 예정은 계획으로 계산하고, 치웠는지는 현장의 완료 보고로 안다 */
export default function TripCard({ trip: t, run, mode, warns, following, onFollow, onAct, onFast, onBack }: Props) {
  const [fix, setFix] = useState<Key | null>(null), [ask, setAsk] = useState<'stop' | 'end' | null>(null), next = t.rows.find(r => r.ph === 'go'), k = asking(t, run);
  const did = t.rows.filter(r => r.ph === 'done'), rest = t.rows.filter(r => r.ph !== 'done').map(r => port(r.k)), report = (x: Key, d: Did) => { onAct('report', { k: x, ...d }); setFix(null); };
  const act = (type: 'stop' | 'end') => { setAsk(null); onAct(type, type === 'stop' ? { note: '담당자가 중단' } : undefined); };
  return (
    <section className="rank trip" aria-label="출동 현황">
      <h2><span>출동 현황 <Help about="출동 현황"><p>{mode === 'real' ? '배에 GPS 단말이 없어서, 배의 위치와 도착 시각은 계획과 지금 시각으로 계산해요.' : mode === 'copy' ? '실제 출동을 이 화면에서만 빠르게 돌려 보고 있어요. 여기서 누른 것은 기록에 남지 않고, 실제 출동은 그대로 이어져요.' : '가정해 본 출동이라 실제보다 빠르게 움직여요.'}</p><p>완료로 남기려면 치운 곳의 완료 보고를 보내 주세요. 모두 보고하고 배가 돌아오면 저절로 완료가 되고, 그 전에도 &lsquo;출동 마치기&rsquo;를 누르면 완료로 남아요. &lsquo;출동 중단&rsquo;을 누르면 중단으로 남아요.</p></Help></span><span className="src">{mode === 'real' ? '계획 위치' : mode === 'copy' ? '빠르게 보기' : '가정한 출동'}</span></h2>
      <p className="ship"><i className={`lv ${SHIP[t.ph][1]}`}>{SHIP[t.ph][0]}</i> {shipLine(t)}</p>
      {warns.map(w => <p key={w} className="warn">{w}</p>)}
      {next && next.slip >= NOTICE && !t.halt?.on && <p className="warn">{port(next.k)} 도착이 예정보다 {fmt(next.slip)} 늦어요.{next.spill > 0 && ' 도착하기 전에 넘쳐요.'}</p>}
      <ol>{t.rows.map((r, i) => (
        <li key={r.k}><span className="no">{i + 1}</span><span><b>{port(r.k)}</b><small>{rowText(r, run)}</small></span>
          {r.ph === 'done' && !isSpot(r.k) ? <button type="button" className="soft" aria-label={`${port(r.k)} 치운 정도 고치기`} aria-expanded={fix === r.k} onClick={() => setFix(fix === r.k ? null : r.k as Key)}>고치기</button> : <i className={`lv ${ROW[r.ph][1]}`}>{ROW[r.ph][0]}</i>}
          {fix === r.k && <Done k={fix} top={r.top} auto={0} sent={sentOf(t, run, fix)} trial={mode !== 'real'} onClose={() => setFix(null)} onReport={report} />}</li>
      ))}</ol>
      {k && <Done key={k} k={k} top={t.top} auto={t.pct} trial={mode !== 'real'} onReport={report} />}
      {mode !== 'copy' && did.length > 0 && <button type="button" className={rest.length ? 'soft end' : 'main-btn'} onClick={() => setAsk('end')}>{rest.length ? '여기까지 하고 출동 마치기' : '출동 마치기'}</button>}
      {t.ph === 'halt' && <button type="button" className="soft on end" onClick={() => onAct('resume')}>다시 출발했어요</button>}
      <div className="two">
        <button type="button" className="soft" aria-pressed={following} onClick={onFollow}>{following ? '전체 지도' : '배 따라가기'}</button>
        {mode === 'copy' ? <button type="button" className="soft on" onClick={onBack}>실제로 돌아가기</button> : <button type="button" className="soft" aria-haspopup="dialog" onClick={() => setAsk('stop')}>출동 중단</button>}
      </div>
      <details className="more"><summary>더 보기</summary><div className="two">
        <button type="button" className="soft" disabled={t.ph !== 'move'} onClick={() => onAct('halt')}>멈춤 신고</button>
        {mode === 'real' && <button type="button" className="soft" onClick={onFast}>빠르게 보기</button>}
      </div>{t.ph !== 'move' && <small className="foot">멈춤 신고는 배가 가는 중일 때 할 수 있어요.</small>}</details>
      {ask && createPortal(<Modal label={ask === 'stop' ? '출동 중단 확인' : '출동 마치기 확인'} className="sure-box" onClose={() => setAsk(null)}>
        {ask === 'stop' ? <>
          <h2>정말로 멈추시겠습니까?</h2>
          <p>출동을 끝내고 기록에 &lsquo;중단&rsquo;으로 남겨요. 되돌릴 수 없어요.</p>
          {did.length > 0 ? <p className="note">완료 보고를 한 곳이 있어요. &lsquo;완료로 마치기&rsquo;를 누르면 중단이 아니라 완료로 남아요.</p> : k && <p className="note">일부만 치웠어도 {port(k)}의 완료 보고를 먼저 보내면 완료로 남길 수 있어요.</p>}
          <div className="acts"><button type="button" className="soft" onClick={() => act('stop')}>출동 중단</button>{did.length > 0 && <button type="button" className="soft" onClick={() => act('end')}>완료로 마치기</button>}<button type="button" className="main-btn" onClick={() => setAsk(null)}>계속 출동</button></div>
        </> : <>
          <h2>출동을 마칠까요?</h2>
          <p>{did.filter(r => !isSpot(r.k)).map(r => `${r.k} ${r.rate}%`).join(', ') || did.map(r => port(r.k)).join(', ')}{did.some(r => !isSpot(r.k)) ? '를 치운 것으로' : '에 들른 것으로'} 기록하고, &lsquo;완료&rsquo;로 남겨 보고서를 만들어요.</p>
          {rest.length > 0 && <p className="note">{rest.join(', ')}는 이번에 다 치우지 못한 곳으로 남아요.</p>}
          <div className="acts"><button type="button" className="soft" onClick={() => setAsk(null)}>계속 출동</button><button type="button" className="main-btn" onClick={() => act('end')}>출동 마치기</button></div>
        </>}
      </Modal>, document.body)}
    </section>
  );
}

'use client';
import Help from './Help';
import { USV, fmt } from '@/lib/sim';

export type UsvState = { u: number; ph: string; got: number; battery: number; hours: number; day: number };
type Log = { t: number; hours: number; day: number; text: string };
type Props = { state: UsvState | null; ship: string; hold: string[]; log: Log[]; /** 출동 후 h시간을 적는 법 */ stamp: ((h: number) => string) | null; broken: string[]; onOpen: (tab: 'log' | 'care') => void; following: boolean; onFollow: () => void };

const PH: Record<string, [string, string]> = { go: ['이동 중', 'work'], work: ['수거 중', 'work'], rest: ['밤이라 멈춤', ''], back: ['복귀 중', 'work'], home: ['도착, 충전 중', 'ok'] };
const STEPS = ['출발', '수거', '복귀', '도착'], STEP: Record<string, number> = { go: 0, work: 1, back: 2, home: 3 };
/** 무인선 상태 이름과 색 */
export const usvLabel = (s: UsvState | null, hold: string[]) => (s ? PH[s.ph] : hold.length ? ['출동 보류', 'lv1'] : ['대기 중', '']);

export default function Usv({ state, ship, hold, log, stamp, broken, onOpen, following, onFollow }: Props) {
  const [name, cls] = usvLabel(state, hold), step = !state ? -1 : STEP[state.ph] ?? (state.got > 0 ? (state.got < USV.loose ? 1 : 2) : 0);
  return (
    <section className="panel usv" aria-label="무인선 상태">
      <header><h2>{USV.name} <Help about="무인선"><p>출동을 승인하면 수거선과 함께 출발해요. 수거선이 차단막을 치우는 동안 물길을 한 바퀴 돌며 흩어진 부유물을 모아요. 밤에는 멈추고, 다 모으면 선착장으로 돌아와 충전해요.</p><p>아직 무인선과 통신이 연결되지 않아서, 배터리 100%로 출발한다고 보고 계산한 값이에요.</p></Help></h2><i className={`lv ${cls}`}>{name}</i><span className="src">계산값</span></header>
      <p className="lead">{state ? `수거선: ${ship}` : hold.length ? `${hold.join(', ')} 때문에 선착장에서 기다리고 있어요.` : '선착장에 있어요. 출동을 승인하면 바로 출발해요.'}</p>
      {broken.length > 0 && <p className="warn">점검에서 이상이 나온 곳이 있어요: {broken.join(', ')}</p>}
      <ol className="steps">{STEPS.map((s, i) => <li key={s} className={i < step || step === 3 ? 'past' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}>{s}</li>)}</ol>
      <dl className="stats">
        <div><dt>배터리</dt><dd>{state?.battery ?? 100}%</dd></div>
        <div><dt>모은 부유물</dt><dd>{state?.got ?? 0}㎡<small> / {USV.loose}㎡</small></dd></div>
        <div><dt>출동 후</dt><dd>{state ? fmt(state.ph === 'home' ? log.at(-1)!.hours : state.hours) : '-'}</dd></div>
      </dl>
      <button type="button" className="follow" aria-pressed={following} onClick={onFollow}>{following ? '전체 지도로 돌아가기' : '지도에서 무인선 따라가기'}</button>

      <h3>이번 출동 진행</h3>
      {log.length ? <ol className="events">{[...log].reverse().map(e => <li key={e.t}><time>{stamp ? stamp(e.hours) : <>{e.day}일째<br />{e.hours ? fmt(e.hours) : '출발'}</>}</time><span>{e.text}</span></li>)}</ol> : <p className="none">아직 출동하지 않았어요.</p>}

      <div className="links"><button type="button" className="soft" onClick={() => onOpen('log')}>지난 출동기록</button><button type="button" className="soft" onClick={() => onOpen('care')}>점검·수리 이력</button></div>
    </section>
  );
}

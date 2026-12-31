'use client';
import { useEffect, useRef } from 'react';
import Help from './Help';
import { useBack } from './hooks';
import { usable } from '@/lib/gear';
import { NAME, SPEED, STOP, alertLevel, leftText, num, place, playback, rank, route, timeText } from '@/lib/sim';
import type { Gear, Key, Plan, Situation, SpotKey, Spots } from '@/lib/types';

const LEVEL = ['정상', '주의', '긴급'];
export type Routes = { all: Plan[]; few: Plan[]; best: Plan; short: Plan; ok: boolean };
type Props = {
  sit: Situation; routes: Routes; plan: Plan; stops: Key[]; /** 급한 곳을 먼저 골라 둔 그대로인지 */ early: boolean; spots: Spots; skipped: { k: Key; out: number }[]; safe: { ok: boolean }; /** 날씨를 받지 못해 비와 바람을 확인하지 못했는지 */ blind: boolean; lack: Gear[]; broken: string[];
  /** 고른 길을 지도에서 미리 보는 중인지 */ peek: boolean; /** 휴대폰에서 창을 접고 지도를 누르는 중인지 */ aim: boolean; /** 지점을 넣지 못한 이유 */ miss: string; /** 승인하지 못한 까닭 */ fail: string; sending: boolean;
  onToggle: (k: Key) => void; onRemove: (k: SpotKey) => void; onAim: (on: boolean) => void; onPeek: (on: boolean) => void; onPick: (key: string) => void; onClose: () => void; onGo: () => void;
};

/** 출동 준비. 갈 차단막과 물 위 지점을 고르고, 그 곳들을 도는 길을 비교해 승인한다 */
export default function Sheet({ sit, routes: P, plan, stops, early, spots, skipped, safe, blind, lack, broken, peek, aim, miss, fail, sending, onToggle, onRemove, onAim, onPeek, onPick, onClose, onGo }: Props) {
  const head = useRef<HTMLHeadingElement>(null), back = peek ? () => onPeek(false) : aim ? () => onAim(false) : onClose, esc = useRef(back), small = peek || aim;
  useBack(true, onClose); useBack(small, back);
  useEffect(() => { esc.current = back; });
  useEffect(() => { if (!small) head.current?.focus({ preventScroll: true }); }, [small]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) esc.current(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const at = new Date().toISOString(), when = (h: number) => timeText(at, h), dots = Object.keys(spots) as SpotKey[], one = stops.length + dots.length === 1;
  if (peek) return (
    <div className="sheet aim peek" role="dialog" aria-label="미리보기">
      <p>미리보기예요. 배가 실제로 나간 것이 아니에요.</p>
      <button type="button" className="soft" onClick={() => onPeek(false)}>그만 보기</button>
    </div>
  );
  if (aim) return (
    <div className="sheet aim" role="dialog" aria-label="물 위 지점 찍기">
      <p role="status">{miss || '지도에서 들를 물 위를 눌러 주세요.'}</p>
      <button type="button" className="soft" onClick={() => onAim(false)}>취소</button>
    </div>
  );
  return (
    <div className="sheet" role="dialog" aria-label="출동 준비">
      <h2 ref={head} tabIndex={-1}>어디로 갈까요?</h2>
      <p>{early && stops.length < 3 ? `급한 ${stops.join(', ')}만 먼저 골라 두었어요. ` : ''}{one ? '다른 곳을 누르면 더 넣어요. 적어도 한 곳은 골라야 해요.' : '차단막을 누르면 빼거나 다시 넣어요.'}<span className="wide"> 지도에서 물 위를 누르면 그 지점도 들러요.</span></p>
      <div className="pick" role="group" aria-label="갈 차단막 고르기">{(rank(sit.bs) as Key[]).map(k => { const on = stops.includes(k), lv = alertLevel(sit.bs[k]); return <button key={k} type="button" aria-pressed={on} onClick={() => onToggle(k)}><span><b>{k}</b> <i className={`lv lv${lv}`}>{LEVEL[lv]}</i></span><small className="name">{NAME[k]}</small><small>{on ? '✓ 갈 곳' : '이번엔 안 감'}</small></button>; })}</div>
      <div className="spots">{dots.map(k => <button key={k} type="button" aria-label={`${place(k)} 빼기`} onClick={() => onRemove(k)}>{place(k)} ✕</button>)}<button type="button" className="narrow" onClick={() => onAim(true)}>+ 물 위 지점 찍기</button></div>
      {miss && <p className="note" role="status">{miss}</p>}
      {skipped.length > 0 && <p className={skipped.some(s => s.out) ? 'warn' : 'note'}>{skipped.map(s => (s.out ? `${s.k}는 배가 돌아오기 전에 가득 차서 약 ${num(s.out)}㎡가 넘쳐요.` : `${s.k}는 ${leftText(sit.bs[s.k])}, 돌아올 때까지 넘치지 않아요.`)).join(' ')}</p>}
      <h3>{!P.ok ? '제때 갈 수 있는 길이 없어요' : plan.ord.length > 1 ? '늦지 않는 길 중 가장 짧은 길' : `${place(plan.ord[0])}만 다녀오는 길`} <Help about="길 계산"><p>고른 곳을 도는 모든 순서를 비교해, 가득 차기 전에 닿는 길 중 가장 짧은 길을 추천해요.</p><p>배는 1시간에 {SPEED}km를 가고, 차단막 한 곳을 8시간 치운다고 봐요. {plan.clock ? '해가 떠 있는 동안만 움직여요.' : '낮에 하루 한 곳씩 치워요.'} 물 위 지점에는 {STOP}시간씩 머물러요.</p></Help></h3>
      {!P.ok ? <p>장비를 더 불러야 해요. 넘치는 양이 가장 적은 길을 추천해요.</p> : P.all.length > P.few.length && <p>길 {P.all.length}개 중 나은 {P.few.length}개만 보여요.</p>}
      <div className="routes">{P.few.map(p => <button key={p.key} type="button" aria-pressed={p === plan} onClick={() => onPick(p.key)}><b>{route(p)}</b><span>{p.km}km</span><small className={p === P.best ? 'good' : p.late.length ? 'bad' : ''}>{p === P.best ? '추천' : p.late.length ? `${p.late.join(', ')} 늦음` : '가능'}</small></button>)}</div>
      <div className="look"><p>{plan.clock ? <><b>{when(plan.stops[0].go)}</b> 출발, <b>{when(playback(plan).at(1).hours)}</b> 도착 예정이에요. </> : <><b>{playback(plan).at(1).day}일</b> 걸려요. </>}{plan.late.length ? `${plan.late.join(', ')}는 도착하기 전에 약 ${num(plan.spill)}㎡가 넘쳐요.` : '가는 곳은 넘치지 않아요.'}</p><button type="button" className="soft" onClick={() => onPeek(true)}>미리보기</button></div>
      <ul className="safety">{([['방류', sit.discharging, false], ['큰비', sit.rain, blind], ['강풍', sit.wind, blind], ['일몰', sit.night, false]] as const).map(([n, bad, unsure]) => <li key={n} className={bad ? 'bad' : unsure ? '' : 'good'}>{n} {bad ? '해당' : unsure ? '모름' : '없음'}</li>)}</ul>
      {blind && <p className="warn">날씨 자료를 받지 못해 비와 바람을 확인하지 못했어요. 현장에서 직접 확인해 주세요.</p>}
      {sit.night && <p className="note">해가 진 뒤에는 승인할 수 없어요.{sit.live ? ' 해가 뜨면 승인할 수 있어요.' : ''}</p>}
      {lack.length > 0 && <p className="warn">장비가 부족해요: {lack.map(g => `${g.name} ${usable(g)}${g.unit}(최소 ${g.need}${g.unit})`).join(', ')}. 출동 전에 확인해 주세요.</p>}
      {broken.length > 0 && <p className="warn">무인선 점검에서 이상이 나온 곳이 있어요: {broken.join(', ')}. 출동 전에 확인해 주세요.</p>}
      <div className="row">{fail && <p className="warn" role="alert">{fail}</p>}<button type="button" className="ghost" onClick={onClose}>닫기</button><button type="button" className="main-btn" disabled={!safe.ok || sending} onClick={onGo}>{sending ? '승인하는 중' : safe.ok ? '출동 승인' : '승인 잠김'}</button></div>
    </div>
  );
}

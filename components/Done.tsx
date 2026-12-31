'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import Photo from './Photo';
import { HOW } from '@/lib/report';
import { num, port, remain } from '@/lib/sim';
import type { How, Key } from '@/lib/types';

/** 완료 보고로 보내는 값. pct 치운 정도(%), how 그 값을 무엇으로 알았는지 */
export type Did = { pct: number; how: How };
type Props = {
  k: Key; /** 치우기 전 넓이(㎡) */ top: number; /** 작업한 시간으로 계산한 치운 정도. 일하는 동안 저절로 올라간다 */ auto: number; /** 이미 보낸 값. 있으면 고치는 것이다 */ sent?: Did;
  /** 가정한 출동이라 만든 사진으로도 해 볼 수 있는지 */ trial: boolean; onClose?: () => void; onReport: (k: Key, did: Did) => void;
};

/** 현장의 완료 보고. 치운 정도는 저절로 채워지고, 사진을 올리면 AI가 읽은 값으로 바뀐다. 다 치우지 못했어도 보낼 수 있다 */
export default function Done({ k, top, auto, sent, trial, onClose, onReport }: Props) {
  const [own, setOwn] = useState<Did | null>(sent ?? null), [photo, setPhoto] = useState(false), did: Did = own ?? { pct: auto, how: 'time' }, name = port(k);
  return <>
    <form className="done" onSubmit={e => { e.preventDefault(); onReport(k, did); }}>
      <b>{name} {sent ? '보고 고치기' : '완료 보고'}</b>
      <p className="rate"><b>{did.pct}%</b> 치움 <span className="src">{HOW[did.how]}</span></p>
      <input type="range" min={0} max={100} value={did.pct} aria-label={`${name} 치운 정도`} aria-valuetext={`${did.pct}%`} onChange={e => setOwn({ pct: +e.target.value, how: 'hand' })} />
      <p>남은 부유물 약 {num(remain(top, did.pct))}㎡.{!sent && ' 다 치우지 못했어도 보고할 수 있어요.'}</p>
      <button type="button" className="soft wide-btn" onClick={() => setPhoto(true)}>사진 찍어 AI로 재기</button>
      <div className={onClose ? 'pair' : undefined}>{onClose && <button type="button" className="soft" onClick={onClose}>취소</button>}<button type="submit" className="main-btn">{sent ? '고쳐서 저장' : '완료 보고'}</button></div>
    </form>
    {photo && createPortal(<Photo done={{ k, trial, onUse: d => { setOwn(d); setPhoto(false); } }} onClose={() => setPhoto(false)} />, document.body)}
  </>;
}

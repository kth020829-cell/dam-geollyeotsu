'use client';
import { useEffect, useRef, useState } from 'react';
import { useDraft } from './hooks';
import { AI_ON } from '@/lib/api';
import { PRESETS, chips } from '@/lib/scenario';
import type { Situation } from '@/lib/types';

/** tag: 답을 누가 썼는지(AI 답변, 기본 답변) */
export type Msg = { id: number; who: 'me' | 'bangul'; text: string; tag?: string };
type Props = { sit: Situation; /** 실제 출동 중이라 상황을 가정해 볼 수 없는지 */ busy: boolean; msgs: Msg[]; level: number; on: boolean; thinking: boolean; canUndo: boolean; onToggle: (on: boolean) => void; onSend: (t: string) => void; onPreset: (id: string) => void; onUndo: () => void };

const PIC = '/mascot/bangul.png';
/** 공식 그림 파일(public/mascot/bangul.png)이 있으면 보여주고, 없으면 자리만 잡는다. 파일은 바꾸지 않고, 동그라미 안에 오른쪽 방울이 얼굴이 오도록 위치만 맞춘다 */
export function Face({ level = 0 }: { level?: number }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { const i = new Image(); i.onload = () => setOk(true); i.src = PIC; }, []);
  // eslint-disable-next-line @next/next/no-img-element -- 공식 파일을 변형 없이 그대로 쓴다
  return <span className={`face lv${level}`}>{ok ? <img src={PIC} alt="방울이" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z" fill="currentColor" /></svg>}</span>;
}

export default function Bangul({ sit, busy, msgs, level, on, thinking, canUndo, onToggle, onSend, onPreset, onUndo }: Props) {
  const [text, setText, clear] = useDraft('chat', '');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const l = end.current; if (l) l.scrollTop = l.scrollHeight; }, [msgs, thinking, on]);
  return (
    <section className="chat" aria-label="방울이와 대화">
      <header><Face level={level} /><div><h2>방울이</h2><p>{on ? '상황을 말하거나 물어보세요' : '챗봇을 꺼 두었어요'}</p></div>
        <button type="button" role="switch" aria-checked={on} aria-label="방울이 챗봇" className="switch" onClick={() => onToggle(!on)}><i aria-hidden="true" />{on ? '켜짐' : '꺼짐'}</button></header>
      <div className="presets" role="group" aria-label="상황 가정해 보기"><span>가정해 보기</span>{PRESETS.map(p => <button key={p.id} type="button" disabled={busy} onClick={() => onPreset(p.id)}>{p.name}</button>)}</div>
      {on
        ? <div className="log" ref={end} aria-live="polite">{!msgs.length && <div className="msg bangul wait"><p>지금 댐 자료를 확인하고 있어요…</p></div>}{msgs.map(m => <div key={m.id} className={`msg ${m.who}`}><p>{m.text}</p>{m.tag && <small>{m.tag}</small>}</div>)}{thinking && <div className="msg bangul wait"><p>답을 쓰고 있어요…</p></div>}</div>
        // eslint-disable-next-line @next/next/no-img-element -- 공식 파일을 변형 없이 그대로 쓴다
        : <div className="log off"><img src={PIC} alt="" /><b>방울이가 쉬고 있어요</b><p>대화와 AI 답변만 꺼져요. 지도, 긴급 알림, 상황 버튼은 그대로 쓸 수 있어요.</p></div>}
      <div className="chips">{canUndo && <button type="button" className="undo" onClick={onUndo}>되돌리기</button>}{on && chips(sit).map(c => <button key={c} type="button" disabled={thinking} onClick={() => onSend(c)}>{c}</button>)}</div>
      {on && <form onSubmit={e => { e.preventDefault(); if (text.trim() && !thinking) { onSend(text.trim()); clear(); } }}>
        <input value={text} maxLength={500} onChange={e => setText(e.target.value)} aria-label="방울이에게 말하기" placeholder="예: 석호에 4,800㎡ 쌓이면?" /><button type="submit" disabled={thinking}>보내기</button>
        {AI_ON && <small>질문은 외부 AI로 보내요. 개인정보는 적지 마세요.</small>}
      </form>}
    </section>
  );
}

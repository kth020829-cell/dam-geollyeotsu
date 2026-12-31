'use client';
import { useState } from 'react';
import { short } from './Dispatches';
import { useDraft } from './hooks';
import { USV } from '@/lib/sim';
import type { Care } from '@/lib/types';

const PARTS = ['배터리', '추진기', '수거 장치', '카메라', '통신'];
type Props = { care: Care; onCheck: (bad: string[], memo: string) => void; onFinish: (id: string, work: string) => void };

export default function CarePanel({ care, onCheck, onFinish }: Props) {
  const [form, setForm] = useDraft('care', false), [bad, setBad, noBad] = useDraft<string[]>('care-bad', []), [memo, setMemo, noMemo] = useDraft('care-memo', ''), [work, setWork] = useDraft<Record<string, string>>('care-work', {}), [ask, setAsk] = useState(''); // ask 어떻게 고쳤는지 아직 적지 않은 수리
  const open = care.repairs.filter(r => !r.doneAt), last = care.checks[0];
  const history = [
    ...care.checks.map(c => ({ at: c.at, by: c.by, kind: '점검', cls: '', title: c.bad.length ? `이상: ${c.bad.join(', ')}` : '이상 없음', text: c.memo })),
    ...care.repairs.filter(r => r.doneAt).map(r => ({ at: r.doneAt!, by: r.doneBy!, kind: '수리', cls: 'ok', title: `${r.part} 수리 완료`, text: r.work ?? '' })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  function save(e: React.FormEvent) { e.preventDefault(); onCheck(PARTS.filter(p => bad.includes(p)), memo.trim()); setForm(false); noBad(); noMemo(); }
  return (
    <section className="panel" aria-label="무인선 점검과 수리">
      <header><h2>{USV.name} 점검·수리</h2><i className={`lv ${open.length ? 'lv1' : last ? 'ok' : ''}`}>{open.length ? `수리할 곳 ${open.length}` : last ? '이상 없음' : '점검 전'}</i></header>
      <p className="lead">{last ? `마지막 점검 ${short(last.at)}, ${last.by}` : '아직 점검 기록이 없어요. 점검하고 기록해 주세요.'}</p>
      <ul className="parts">{PARTS.map(p => { const no = open.some(r => r.part === p); return <li key={p}>{p}<i className={`lv ${no ? 'lv1' : ''}`}>{no ? '이상' : last ? '정상' : '확인 전'}</i></li>; })}</ul>

      {!form ? <button type="button" className="main-btn" onClick={() => setForm(true)}>점검 기록하기</button> : <form className="box" onSubmit={save}>
        <fieldset><legend>이상이 있는 곳만 눌러 주세요</legend>{PARTS.map(p => <label key={p}><input type="checkbox" checked={bad.includes(p)} onChange={e => setBad(e.target.checked ? [...bad, p] : bad.filter(x => x !== p))} />{p}</label>)}</fieldset>
        <label htmlFor="care-memo">메모</label>
        <textarea id="care-memo" rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 카메라 렌즈에 김이 서림" />
        <div className="acts"><button type="button" className="soft" onClick={() => setForm(false)}>취소</button><button type="submit" className="main-btn">{bad.length ? `이상 ${bad.length}곳으로 저장` : '이상 없음으로 저장'}</button></div>
      </form>}

      {open.length > 0 && <><h3>수리할 곳</h3><ul className="cards">{open.map(r => <li key={r.id}>
        <div className="line"><b>{r.part}</b><i className="lv lv1">수리 필요</i></div>
        <p>{short(r.at)} 점검, {r.by}{r.memo ? `. ${r.memo}` : ''}</p>
        <form className="fix" onSubmit={e => { e.preventDefault(); const t = (work[r.id] ?? '').trim(); if (!t) { setAsk(r.id); return; } onFinish(r.id, t); setAsk(''); setWork(Object.fromEntries(Object.entries(work).filter(([k]) => k !== r.id))); }}><input aria-label={`${r.part}를 어떻게 고쳤나요`} maxLength={200} value={work[r.id] ?? ''} aria-invalid={ask === r.id} onChange={e => { setWork({ ...work, [r.id]: e.target.value }); setAsk(''); }} placeholder="어떻게 고쳤나요?" /><button type="submit" className="soft">수리 완료</button></form>{ask === r.id && <p className="problem" role="alert">어떻게 고쳤는지 짧게 적어 주세요.</p>}
      </li>)}</ul></>}

      <h3>점검·수리 이력</h3>
      {!history.length && <p className="none">아직 기록이 없어요.</p>}
      <ul className="cards">{history.map(h => <li key={h.kind + h.at + h.title}>
        <div className="line"><i className={`lv ${h.cls}`}>{h.kind}</i><b>{h.title}</b></div>
        <p>{short(h.at)}, {h.by}{h.text ? `. ${h.text}` : ''}</p>
      </li>)}</ul>
    </section>
  );
}

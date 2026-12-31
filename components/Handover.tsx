'use client';
import Modal from './Modal';
import Sure from './Sure';
import { useDraft } from './hooks';
import { short } from './Dispatches';
import type { Note } from '@/lib/types';

/** 다른 사람이 남겼고 아직 아무도 확인하지 않은 특이사항. 중요한 것부터 */
export const unread = (notes: Note[], user: string) => notes.filter(n => !n.readAt && n.by !== user).sort((a, b) => +b.urgent - +a.urgent);

type Props = { notes: Note[]; user: string; onAdd: (text: string, urgent: boolean) => void; onRead: (ids: string[]) => void; onRemove: (id: string) => void };
export default function Handover({ notes, user, onAdd, onRead, onRemove }: Props) {
  const [text, setText, clear] = useDraft('note', ''), [urgent, setUrgent, calm] = useDraft('note-urgent', false); // 다른 칸에 갔다 와도 남는다
  function save(e: React.FormEvent) { e.preventDefault(); if (!text.trim()) return; onAdd(text.trim(), urgent); clear(); calm(); }
  return (
    <section className="panel" aria-label="인수인계 특이사항">
      <header><h2>인수인계</h2></header>
      <form className="box" onSubmit={save}>
        <label htmlFor="note-text">다음 담당자에게 전할 특이사항</label>
        <textarea id="note-text" rows={4} maxLength={500} value={text} onChange={e => setText(e.target.value)} placeholder="예: B 차단막 오른쪽 줄이 느슨해요. 내일 아침에 확인해 주세요." />
        <label className="check"><input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />중요한 내용이에요</label>
        <button type="submit" className="main-btn" disabled={!text.trim()}>특이사항 남기기</button>
        <small>다음 담당자가 로그인하면 바로 창으로 떠요.</small>
      </form>
      <h3>남긴 특이사항</h3>
      {!notes.length && <p className="none">아직 남긴 특이사항이 없어요.</p>}
      <ul className="cards">{notes.map(n => <li key={n.id}>
        <div className="line"><b>{n.by}</b>{n.urgent && <i className="lv lv1">중요</i>}<i className={`lv ${n.readAt ? 'ok' : ''}`}>{n.readAt ? '확인함' : '확인 전'}</i></div>
        <p className="body">{n.text}</p>
        <p>{short(n.at)} 남김{n.readAt ? `, ${short(n.readAt)} ${n.readBy} 확인` : ''}</p>
        {!n.readAt && (n.by === user ? <Sure name="지우기" ask="정말 지우기" onSure={() => onRemove(n.id)} /> : <button type="button" className="soft" onClick={() => onRead([n.id])}>확인했어요</button>)}
      </li>)}</ul>
    </section>
  );
}

/** 로그인하자마자 보여주는 특이사항 */
export function HandoverPopup({ notes, onRead, onClose }: { notes: Note[]; onRead: (ids: string[]) => void; onClose: () => void }) {
  return (
    <Modal label="인수인계 특이사항" className="notes" onClose={onClose}>
      <h2>인수인계 특이사항 {notes.length}건</h2>
      <ul className="cards">{notes.map(n => <li key={n.id}><div className="line"><b>{n.by}</b>{n.urgent && <i className="lv lv1">중요</i>}<time>{short(n.at)}</time></div><p className="body">{n.text}</p></li>)}</ul>
      <div className="acts"><button type="button" className="soft" onClick={onClose}>나중에 보기</button><button type="button" className="main-btn" onClick={() => onRead(notes.map(n => n.id))}>모두 확인했어요</button></div>
    </Modal>
  );
}

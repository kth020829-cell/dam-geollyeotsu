'use client';
import { useState } from 'react';
import Help from './Help';
import Modal from './Modal';
import { PH, basis, isReal, reportText, todo, usvText, when } from '@/lib/report';
import { USV, num, place } from '@/lib/sim';
import type { Dispatch } from '@/lib/types';

/** 목록에 쓰는 짧은 날짜 */
export const short = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** 지금 진행 중인 출동. did 완료 보고를 했거나 들른 곳 수 */
export type Going = { at: string; route: string; by: string; assumed: boolean; did: number; all: number };

export default function Dispatches({ list, going, onShow }: { list: Dispatch[]; going: Going | null; onShow: () => void }) {
  const [open, setOpen] = useState<Dispatch | null>(null);
  return (
    <section className="panel" aria-label="출동기록">
      <header><h2>출동기록 <Help about="출동기록"><p><b>완료로 남는 때</b> 치운 곳의 완료 보고를 모두 보내고 배가 돌아왔을 때, 또는 한 곳이라도 보고한 뒤 &lsquo;출동 마치기&rsquo;를 눌렀을 때예요. 100% 치우지 못했어도 돼요.</p><p><b>중단으로 남는 때</b> &lsquo;출동 중단&rsquo;을 눌렀을 때예요.</p><p>&lsquo;빠르게 보기&rsquo;, &lsquo;미리보기&rsquo;, &lsquo;시뮬레이션&rsquo;은 기록에 남지 않아요.</p></Help></h2></header>
      <p className="lead">출동이 끝나면 보고서가 자동으로 만들어져요.</p>
      {!list.length && !going && <p className="none">아직 출동기록이 없어요.</p>}
      <ul className="cards">{going && <li><div className="line"><b>{short(going.at)}</b><i className="lv work">진행 중</i><span className="src">{going.assumed ? '가정' : '실제'}</span></div><p>{going.route}, {going.by}</p><p>{going.all}곳 중 {going.did}곳 보고함. {going.did ? '지금 마치면 완료로 남아요.' : '치운 만큼 완료 보고를 보내 주세요.'}</p><button type="button" className="soft" onClick={onShow}>출동 현황 보기</button></li>}{list.map(r => {
        const out = r.bars.reduce((s, b) => s + b.out, 0), did = r.bars.filter(b => b.ph === 'done'), all = r.bars.filter(b => b.ph !== 'skip').length, rates = did.filter(b => b.rate !== undefined);
        return <li key={r.at}>
          <div className="line"><b>{short(r.at)}</b><i className={`lv ${r.result === '완료' ? 'ok' : 'lv1'}`}>{r.result}</i><span className="src">{isReal(r) ? '실제' : '가정'}</span></div>
          <p>{r.route}, {r.km}km, {r.by}</p>
          <p>{all > 0 && `차단막 ${all}곳 중 ${did.length}곳 치움`}{rates.length > 0 && ` (${rates.map(b => `${b.k} ${b.rate}%`).join(', ')})`}{r.spots?.some(s => s.done) ? `${all ? ', ' : ''}물 위 지점 ${r.spots.filter(s => s.done).length}곳 들름` : ''}{out > 0 ? `, ${num(out)}㎡ 넘침` : ', 넘친 곳 없음'}{r.note ? `. ${r.note}` : ''}</p>
          <button type="button" className="soft" onClick={() => setOpen(r)}>보고서</button>
        </li>;
      })}</ul>
      {open && <Report r={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Report({ r, onClose }: { r: Dispatch; onClose: () => void }) {
  const [told, setTold] = useState('');
  /** 브라우저가 클립보드를 막으면 글상자를 잠깐 만들어 예전 방식으로 복사한다 */
  async function copy(e: React.MouseEvent<HTMLButtonElement>) {
    const text = reportText(r), at = e.currentTarget.parentElement!;
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch {
      const box = document.createElement('textarea');
      box.value = text; box.style.cssText = 'position:absolute;opacity:0;width:1px;height:1px'; at.append(box); box.select();
      ok = document.execCommand('copy'); box.remove();
    }
    setTold(ok ? '복사했어요.' : '복사하지 못했어요. 글을 직접 선택해 주세요.');
  }
  return (
    <Modal label="출동 보고서" className="report" onClose={onClose}>
      <h2>부유물 수거 출동 보고서</h2>
      <p className="by">{r.ai ? 'AI가 요약을 썼어요' : '정해진 규칙으로 자동 작성'} <span className="src">{isReal(r) ? '실제 출동' : '가정한 상황'}</span></p>
      <dl><div><dt>출동</dt><dd>{when(r.at)}</dd></div><div><dt>담당</dt><dd>{r.by}</dd></div><div><dt>길</dt><dd>{r.route}, {r.km}km</dd></div><div><dt>결과</dt><dd>{r.result}</dd></div></dl>
      <h3>요약</h3><p>{r.summary}</p>
      <h3>차단막</h3>
      <table><thead><tr><th scope="col">곳</th><th scope="col">출동 전</th><th scope="col">출동 후</th><th scope="col">넘침</th><th scope="col">결과</th></tr></thead>
        <tbody>{r.bars.map(b => <tr key={b.k}><th scope="row">{b.k}</th><td>{num(b.before)}㎡<small> {Math.round(b.before / b.lim * 100)}%</small></td><td>{num(b.after)}㎡</td><td>{b.out ? `${num(b.out)}㎡` : '없음'}</td><td>{b.rate === undefined ? PH[b.ph] : `${b.rate}% 치움`}</td></tr>)}</tbody></table>
      <p className="fine">{basis(r)}</p>
      {!!r.spots?.length && <><h3>물 위 지점</h3><p>{r.spots.map(s => `${place(s.k)} ${s.done ? '들름' : '들르지 못함'}`).join(', ')}</p></>}
      <h3>{USV.name}</h3><p>{usvText(r)}</p>
      <h3>이어서 할 일</h3><ul>{todo(r).map(x => <li key={x as string}>{x}</li>)}</ul>
      <div className="acts"><span role="status">{told}</span><button type="button" className="soft" onClick={copy}>복사</button><button type="button" className="soft" onClick={() => window.print()}>인쇄</button><button type="button" className="main-btn" onClick={onClose}>닫기</button></div>
    </Modal>
  );
}

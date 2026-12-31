'use client';
import { useState } from 'react';
import Sure from './Sure';
import { useDraft } from './hooks';
import { short } from './Dispatches';
import { GROUPS, lacking, readGear, usable } from '@/lib/gear';
import type { Gear } from '@/lib/types';

type Props = { list: Gear[]; onSave: (g: Gear) => void; onRemove: (id: string) => void };

/** 사람이 직접 쓰는 장비 현황. 숫자는 담당자가 고친다 */
export default function GearPanel({ list, onSave, onRemove }: Props) {
  const [edit, setEdit] = useDraft<string | null>('gear', null); // 고치는 중인 장비 id, 새로 넣을 때는 'new'
  const lack = lacking(list) as Gear[], close = () => setEdit(null);
  const save = (g: Gear) => { onSave(g); close(); };
  return (
    <section className="panel gear" aria-label="장비현황">
      <header><h2>장비현황</h2><i className={`lv ${lack.length ? 'lv1' : 'ok'}`}>{lack.length ? `부족 ${lack.length}종` : '부족 없음'}</i></header>
      <p className="lead">쓸 수 있는 수 / 가진 수예요. 달라지면 수정해 주세요.</p>
      {list.some(g => g.sample) && <p className="warn">{list.filter(g => g.sample).length}종은 아직 실제 수량을 확인하지 않았어요. 수정에서 저장하면 확인한 것으로 바뀌어요.</p>}
      {edit === 'new' ? <Form item={null} names={list.map(x => x.name)} onSave={save} onClose={close} /> : <button type="button" className="main-btn" onClick={() => setEdit('new')}>장비 추가하기</button>}
      {GROUPS.map(group => {
        const items = list.filter(g => g.group === group);
        return items.length > 0 && <div key={group}><h3>{group}</h3><ul className="cards">{items.map(g => {
          const more = [g.bad > 0 && `고장·수리 중 ${g.bad}`, lack.includes(g) && `최소 ${g.need}${g.unit} 필요`, g.memo, g.sample ? '수량 확인 전' : `${short(g.at!)} ${g.by} 수정`].filter(Boolean);
          return <li key={g.id}>
            <div className="line"><b>{g.name}</b>{lack.includes(g) && <i className="lv lv1">부족</i>}<span className="count"><b>{usable(g)}</b> / {g.total}{g.unit}</span>
              <button type="button" className="soft" aria-label={`${g.name} 수정`} aria-expanded={edit === g.id} onClick={() => setEdit(edit === g.id ? null : g.id)}>수정</button></div>
            {more.length > 0 && <p>{more.join(', ')}</p>}
            {edit === g.id && <Form item={g} names={list.filter(x => x !== g).map(x => x.name)} onSave={save} onClose={close} onRemove={() => { onRemove(g.id); close(); }} />}
          </li>;
        })}</ul></div>;
      })}
    </section>
  );
}

function Form({ item, names, onSave, onClose, onRemove }: { item: Gear | null; /** 다른 장비 이름. 같은 이름을 두 번 넣지 않게 한다 */ names: string[]; onSave: (g: Gear) => void; onClose: () => void; onRemove?: () => void }) {
  const [v, setV, clear] = useDraft(`gear-${item?.id ?? 'new'}`, { group: item?.group ?? GROUPS[0], name: item?.name ?? '', unit: item?.unit ?? '개', total: String(item?.total ?? 1), bad: String(item?.bad ?? 0), need: String(item?.need ?? 0), memo: item?.memo ?? '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setV({ ...v, [k]: e.target.value }); setError(''); };
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = readGear({ ...v, id: item?.id ?? '' }) as { gear?: Gear; error?: string };
    if (r.gear && names.includes(r.gear.name)) setError('같은 이름의 장비가 이미 있어요. 그 장비의 수량을 고쳐 주세요.'); else if (r.gear) { clear(); onSave(r.gear); } else setError(r.error!);
  }
  return (
    <form className="box" onSubmit={submit} noValidate>
      <div className="fields name"><label>이름<input value={v.name} maxLength={30} onChange={set('name')} placeholder="예: 장대 갈퀴" /></label><label>단위<input value={v.unit} maxLength={5} onChange={set('unit')} /></label></div>
      {!item && <div className="fields"><label>종류<select value={v.group} onChange={set('group')}>{GROUPS.map(g => <option key={g}>{g}</option>)}</select></label></div>}
      <div className="fields three">{([['total', '가진 수'], ['bad', '고장·수리 중'], ['need', '최소 필요']] as const).map(([k, name]) => <label key={k}>{name}<input type="number" inputMode="numeric" min={0} max={9999} value={v[k]} onChange={set(k)} /></label>)}</div>
      <div className="fields"><label>메모<input value={v.memo} maxLength={100} onChange={set('memo')} placeholder="예: 1대 정비 중, 2번 창고" /></label></div>
      <p className="problem" role="alert">{error}</p>
      <div className="acts">{onRemove && <Sure name="지우기" ask="정말 지우기" className="soft drop" onSure={() => { clear(); onRemove(); }} />}<button type="button" className="soft" onClick={() => { clear(); onClose(); }}>취소</button><button type="submit" className="main-btn">저장</button></div>
    </form>
  );
}

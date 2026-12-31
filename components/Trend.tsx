'use client';
import { useMemo, useState } from 'react';
import { seenAt } from './SkyBox';
import Help from './Help';
import Photo from './Photo';
import { NAME, num } from '@/lib/sim';
import { BLOOM_CHECK as CK, FLOOD_CHECK as FC } from '@/lib/history';
import { ALGAL, AREA, FLOOD, RISK, SHARE, STAGE, actions, bloom, chance, outlook, tpGrade, waterTips, yearly } from '@/lib/trend';
import type { Key, Measured, Now, Situation } from '@/lib/types';

type Fit = { base: number; k: number; n: number; check: number; miss: number };
type Year = { y: number; t: number; cost?: number; real: boolean };
type Out = { days: { d: string; rain: number; temp: number; q: number; ton: number }[]; ton: number; peak: number; two: number; stage: number; flood: boolean; bars: { k: Key; now: number; then: number; pct: number; day: number | null }[] };
type Site = { name: string; at: string; cells: number; chl: number | null; temp: number; stage: number; p: number | null };
type Bloom = { sites: Site[]; top: Site; level: number; when: string };
type Props = { now: Now; sit: Situation; model: Fit; measured: Measured; time: Date; onMeasure: (list: Partial<Record<Key, number>>, more?: { photo: boolean; shot: string }) => void; onTry: ((k: Key, a: number) => void) | null };
const LV = ['ok', 'lv1', 'lv2'], WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const wk = (d: string) => WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()], md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`, ton = (v: number) => (v >= 10 ? num(v) : v.toFixed(1));

/** 부유물 추이와 7일 예측, 조기대응, 녹조 예측. 숫자는 모두 lib/trend.js가 계산한다 */
export default function Trend({ now, sit, model, measured, time, onMeasure, onTry }: Props) {
  const [plus, setPlus] = useState(0), o = useMemo(() => outlook(now, model, sit.bs, plus) as Out, [now, model, sit.bs, plus]);
  const years = useMemo(() => yearly(model, now.debris, now.extra) as Year[], [model, now]), today = time.toDateString(), q = useMemo(() => bloom(now, new Date(today)) as Bloom | null, [now, today]);
  const wave = now.river?.list.at(-1), month = +new Date(+time + 9 * 36e5).toISOString().slice(5, 7), have = o.days.length > 0;
  return (
    <section className="panel trend" aria-label="부유물 추이와 예측">
      <header><h2>앞으로 7일 <Help about="7일 예측"><p>어제 유입량, 비 예보, 용담댐 방류로 날마다 들어올 물을 예측하고, 하루 유입이 500㎥/초를 넘은 만큼 부유물이 늘어난다고 계산해요.</p><p>자료: 한국수자원공사 수문 운영 정보({seenAt(now.dam.at, time)}), {now.weather?.source === '기상청' ? '기상청, ' : ''}Open-Meteo 비 예보.</p></Help></h2><i className={`lv ${LV[o.stage]}`}>{STAGE[o.stage]} 단계</i><span className="src">{plus ? '가정' : '추정'}</span></header>
      {have ? <>
        <dl className="stats"><div><dt>들어올 부유물</dt><dd>{num(o.ton)}<small>톤</small></dd></div><div><dt>이틀 최대 비</dt><dd>{o.two}<small>mm</small></dd></div><div><dt>최대 유입</dt><dd>{num(o.peak)}<small>㎥/초</small></dd></div></dl>
        <Bars label="날마다 들어올 부유물(톤)" list={o.days.map(d => ({ id: d.d, name: wk(d.d), v: d.ton, show: ton(d.ton), est: true, tip: `${md(d.d)} (${wk(d.d)}): ${ton(d.ton)}톤, 비 ${d.rain.toFixed(1)}mm, 유입 ${num(d.q)}㎥/초` }))} />
        <label className="slide">이틀 동안 비가 더 온다면 <b>{plus ? `+${plus}mm` : '예보 그대로'}</b><input type="range" min={0} max={300} step={10} value={plus} onChange={e => setPlus(+e.target.value)} aria-valuetext={plus ? `${plus}mm 더` : '예보 그대로'} /></label>
      </> : <p className="note">비 예보를 받지 못해 예측할 수 없어요. 자료를 받으면 자동으로 나와요.</p>}
      {(wave || now.up) && <>
        <h3>상류에서 내려오는 물 <Help about="상류에서 내려오는 물"><p>이원대교 유량이 두 시간 이어서 {FLOOD}㎥/초를 넘으면 큰물 알림을 띄워요. {FC.from}~{FC.to}년 기록에 대 보면 알림 {FC.alerts}번 가운데 {FC.right}번은 그날이나 다음 날 큰물이 왔고, 큰물 {FC.floods}번 가운데 {FC.hit}번을 알렸어요.</p><p>{wave && <>이원대교는 {seenAt(wave.at, time)}, </>}{now.up && <>용담댐은 {seenAt(now.up.at, time)} </>}값이에요.</p></Help> <span className="src">{seenAt((wave ?? now.up!).at, time)} 실측</span></h3>
        <dl className="stats">{wave && <><div><dt>{now.river!.name} 유량</dt><dd>{num(Math.round(wave.flow))}<small>㎥/초</small></dd></div><div><dt>{now.river!.name} 수위</dt><dd>{wave.level.toFixed(2)}<small>m</small></dd></div></>}{now.up && <div><dt>{now.up.name} 방류</dt><dd>{now.up.outflow}<small>㎥/초</small></dd></div>}</dl>
        {o.flood && <p className="note">이원대교가 큰물 기준({FLOOD}㎥/초)을 넘었어요. 오늘이나 내일 부유물이 크게 늘 수 있어요.</p>}
      </>}

      {have && <><h3>조기대응 방안</h3><ul className="todo">{(actions(o, month) as string[]).map(x => <li key={x}>{x}</li>)}</ul>
        <h3>차단막 7일 뒤 예상 <Help about="차단막 7일 뒤 예상"><p>부유물 1톤이 {AREA}㎡를 덮고, 들어온 부유물이 차단막에 {(['A', 'B', 'C'] as Key[]).map(k => `${k} ${SHARE[k] * 100}%`).join(', ')}씩 걸린다고 가정했어요. 사진으로 재면 그 값부터 다시 계산해서 더 정확해져요.</p></Help></h3>
        <ul className="meters">{o.bars.map(b => { const lim = sit.bs[b.k].lim, p0 = Math.round(b.now / lim * 100); return <li key={b.k}><b>{b.k} {NAME[b.k]}</b><span>{p0}% → {b.pct}%</span><div className="meter" aria-hidden="true"><i style={{ width: `${b.pct}%` }} className={b.pct >= 80 ? 'hot' : 'more'} /><i style={{ width: `${p0}%` }} /></div>{b.day !== null && <small>{b.day === 0 ? '이미 80%를 넘었어요' : `${md(o.days[b.day].d)}에 80%를 넘어요`}</small>}</li>; })}</ul></>}
      <Measure sit={sit} measured={measured} time={time} onMeasure={onMeasure} onTry={onTry} />

      <header className="next"><h2>녹조 예측 <Help about="녹조 예측"><p>마지막으로 잰 남조류, 물 온도, 2주 평균 기온으로 계산해요. {CK.from}~{CK.to}년에 세 지점에서 잰 {num(CK.n)}번으로 만들었고, 한 해씩 빼고 맞혀 보면 2주 뒤 기준을 넘은 때의 {CK.hit}%를 맞혔어요. 넘는다고 한 때는 {CK.right}%가 맞았어요.</p><p>조류경보는 두 번 이어서 기준을 넘어야 하고, 공식 발령은 금강유역환경청이 해요.</p><p>자료: 국립환경과학원 조류경보와 수질 DB, 대전 상수도 원수 검사.</p></Help></h2>{q && <i className={`lv ${LV[q.level]}`}>{RISK[q.level]}</i>}<span className="src">추정</span></header>
      {q ? <>
        <p className="lead">{q.top.p === null ? '기온이나 새 측정값이 없어 앞으로의 가능성은 계산하지 못했어요.' : <>{md(q.when)}쯤 남조류가 관심 기준(1,000세포/mL)을 넘을 가능성은 <b>{chance(q.top.p)}</b>{/%$/.test(chance(q.top.p)) ? '예요' : '이에요'}. {q.sites.length > 1 && `가장 높은 ${q.top.name} 기준이에요.`}</>}</p>
        <ul className="meters">{q.sites.map(s => <li key={s.name}><b>{s.name}</b><span>{s.p === null ? '-' : chance(s.p)}</span><div className="meter" aria-hidden="true"><i style={{ width: `${(s.p ?? 0) * 100}%` }} className={(s.p ?? 0) >= 0.5 ? 'hot' : ''} /></div><small>{md(s.at)} 실측: 남조류 {num(s.cells)}세포{s.stage > 0 && `(${ALGAL[s.stage]})`}{s.chl !== null && <>, 클로로필 {s.chl}mg/㎥</>}, 물 {s.temp}℃</small></li>)}</ul>
        <div className="legend"><span><i />{q.top.name}에서 잰 남조류(세포/mL, 실측) <Help about="남조류 값"><p>녹조를 만드는 남조류가 물 1mL에 몇 개 있는지 잰 값이에요. 일주일에 한 번쯤 재고, 1,000세포를 두 번 넘으면 관심 단계예요.</p><p>0은 빠진 값이 아니에요. 재 봤지만 남조류가 나오지 않은 날이고, 물이 찬 겨울과 봄에 자주 있어요.</p></Help></span></div>
        <Bars label={`${q.top.name}에서 최근에 잰 남조류`} list={(now.algae.find(s => s.name === q.top.name)?.list ?? []).map(v => ({ id: v.at, name: md(v.at), v: v.cells, show: v.cells >= 10_000 ? `${(v.cells / 10_000).toFixed(1)}만` : num(v.cells), est: false, tip: `${md(v.at)}: 남조류 ${num(v.cells)}세포/mL${v.cells === 0 ? '(재 봤지만 나오지 않음)' : ''}${v.chl === null ? '' : `, 클로로필 ${v.chl}mg/㎥`}, 물 ${v.temp}℃` }))} />
        <ul className="todo">{(waterTips(q.level) as string[]).map(x => <li key={x}>{x}</li>)}</ul>
      </> : <p className="note">조류 자료를 받지 못했어요. 자료를 받으면 자동으로 나와요.</p>}
      {now.water.length > 0 && <details><summary>달마다 재는 총인 보기</summary><table><thead><tr><th scope="col">지점</th><th scope="col">잰 날</th><th scope="col">총인(mg/L)</th><th scope="col">호수 기준</th></tr></thead><tbody>{now.water.map(w => <tr key={w.name}><th scope="row">{w.name}</th><td>{md(w.at)}</td><td>{w.tp.toFixed(3)}</td><td>{tpGrade(w.tp)}</td></tr>)}</tbody></table><p>위에서부터 상류, 아래로 갈수록 댐에 가까워요. 총인이 많으면 녹조가 자라기 쉬워요.</p></details>}

      <header className="next"><h2>해마다 나온 부유물 <Help about="해마다 나온 부유물"><p>2023년까지는 발표된 값이고, 그 뒤는 유입량으로 추정했어요.</p><p>한 해 부유물(톤) = {num(model.base)} + {model.k.toFixed(2)} × (하루 유입량이 500㎥/초를 넘은 만큼의 합). {model.n}년 자료로 만들었고, 한 해씩 빼고 맞혀 보면 평균 {num(model.miss)}톤 틀려요.</p><p>자료: 다목적댐 부유물 수거현황({now.debrisLive ? '지금 받은 값' : '저장해 둔 값'}).</p></Help></h2></header>
      <p className="lead">대청댐, 단위는 천 톤.</p>
      <p className="legend"><span><i />실측</span><span><i className="est" />추정</span></p>
      <Bars label="해마다 나온 부유물(천 톤)" list={years.map(y => ({ id: String(y.y), name: `'${String(y.y).slice(2)}`, v: y.t, show: (y.t / 1000).toFixed(1), est: !y.real, tip: `${y.y}년: ${num(y.t)}톤${y.cost ? `, 처리비 약 ${(y.cost / 100).toFixed(1)}억원` : ''} (${y.real ? '실측' : y.y === +String(time.getFullYear()) ? '지금까지 추정' : '추정'})` }))} />
      <details><summary>표로 보기</summary><table><thead><tr><th scope="col">연도</th><th scope="col">발생량</th><th scope="col">처리비</th><th scope="col">자료</th></tr></thead><tbody>{years.map(y => <tr key={y.y}><th scope="row">{y.y}</th><td>{num(y.t)}톤</td><td>{y.cost ? `${(y.cost / 100).toFixed(1)}억원` : '-'}</td><td>{y.real ? '실측' : '추정'}</td></tr>)}</tbody></table></details>
    </section>
  );
}

type Bar = { id: string; name: string; v: number; show: string; est: boolean; tip: string };
/** 막대그래프. 막대를 가리키거나 누르면 자세한 값이 아래에 나온다 */
function Bars({ label, list }: { label: string; list: Bar[] }) {
  const [on, setOn] = useState<string | null>(null), max = Math.max(1, ...list.map(b => b.v)), hit = list.find(b => b.id === on);
  return (
    <figure className="bars" aria-label={label} onMouseLeave={() => setOn(null)}>
      <div>{list.map(b => <button key={b.id} type="button" aria-label={b.tip} className={on === b.id ? 'on' : ''} onMouseEnter={() => setOn(b.id)} onFocus={() => setOn(b.id)} onClick={() => setOn(b.id)}><small>{b.show}</small><i className={b.est ? 'est' : ''} style={{ height: `${Math.max(2, b.v / max * 100)}%` }} /><span>{b.name}</span></button>)}</div>
      <figcaption aria-live="polite">{hit?.tip ?? '막대를 누르면 자세한 값이 나와요.'}</figcaption>
    </figure>
  );
}

/** 사진으로 쌓인 넓이 재기. 넓이는 사람이 적지 않고, AI가 사진에서 읽은 비율로 앱이 계산한다 */
export function Measure({ sit, measured, time, onMeasure, onTry }: Pick<Props, 'sit' | 'measured' | 'time' | 'onMeasure' | 'onTry'>) {
  const [open, setOpen] = useState(false), last = (Object.keys(sit.bs) as Key[]).filter(k => measured[k]);
  return (
    <div className="measure">
      <button type="button" className="soft wide-btn" onClick={() => setOpen(true)}>사진으로 쌓인 넓이 재기</button>
      {last.length > 0 && <p className="fine">마지막으로 잰 값: {last.map(k => { const m = measured[k]!; return `${k} ${num(m.a)}㎡ (${seenAt(m.at, time)} ${m.by}${m.photo ? ', 사진으로 추정' : m.time ? ', 작업 시간으로 계산' : ''})`; }).join(', ')}</p>}
      {open && <Photo area={{ sit, measured, time, onSave: (k, a, shot) => { onMeasure({ [k]: a }, { photo: true, shot }); setOpen(false); }, onTry: onTry && ((k, a) => { setOpen(false); onTry(k, a); }) }} onClose={() => setOpen(false)} />}
    </div>
  );
}

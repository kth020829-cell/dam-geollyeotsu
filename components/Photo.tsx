'use client';
import { useEffect, useRef, useState } from 'react';
import Help from './Help';
import Modal from './Modal';
import { seenAt } from './SkyBox';
import { AI_ON, frames, seePhoto } from '@/lib/api';
import { CELLS, COLS, CORNERS, DAYS, ROWS, SAMPLE, areaOf, cellId, fits, flatten, meters, onto, share } from '@/lib/photo';
import { NAME, most, num } from '@/lib/sim';
import type { Did } from './Done';
import type { Frame, Key, Measured, Seen, Situation } from '@/lib/types';

type Corners = Frame['corners'];
/** base 크기를 줄인 원본, shot 찍은 때(밀리초), sample 만든 사진인지 */
type Pic = { base: HTMLCanvasElement; shot: number; sample: boolean };
type Props = { onClose: () => void;
  /** 쌓인 넓이 재기 */ area?: { sit: Situation; measured: Measured; time: Date; onSave: (k: Key, a: number, shot: string) => void; /** 만든 사진의 넓이로 상황을 가정해 본다. 출동이 진행 중이거나 현장 화면이면 없음 */ onTry: ((k: Key, a: number) => void) | null };
  /** 완료 보고: 치운 정도 재기. trial이면 만든 사진으로도 해 볼 수 있다 */ done?: { k: Key; trial: boolean; onUse: (did: Did) => void } };
const SIZE = 2400, SHOW = 1280, CELL = 160, SPOT = ['가까운 왼쪽', '가까운 오른쪽', '먼 오른쪽', '먼 왼쪽'], MOVE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const fresh = () => Object.fromEntries((CELLS as string[]).map(id => [id, 0])), clip = (v: number) => Math.min(1, Math.max(0, v));
const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** 사진을 줄여서 옮겨 그린다. 새로 그리면 사진에 숨어 있는 찍은 위치 정보도 함께 빠진다 */
async function shrink(src: string): Promise<HTMLCanvasElement | null> {
  const img = new Image(); img.src = src;
  try { await img.decode(); } catch { return null; }
  const s = Math.min(1, SIZE / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
/** 사진 위에 나눌 칸을 그린다 */
function paint(cv: HTMLCanvasElement, base: HTMLCanvasElement, c: Corners) {
  const g = cv.getContext('2d'), s = Math.min(1, SHOW / Math.max(base.width, base.height)); if (!g) return;
  const W = cv.width = Math.round(base.width * s), H = cv.height = Math.round(base.height * s), line = (a: number[], b: number[]) => { g.beginPath(); g.moveTo(a[0] * W, a[1] * H); g.lineTo(b[0] * W, b[1] * H); g.stroke(); };
  g.drawImage(base, 0, 0, W, H); g.lineWidth = Math.max(1.5, W / 600); g.strokeStyle = 'rgba(255,255,255,.9)';
  if (!fits(c)) { c.forEach((p, i) => line(p, c[(i + 1) % 4])); return; }
  const at = onto(c as unknown as Parameters<typeof onto>[0]);
  for (let i = 0; i <= COLS; i++) line(at(i / COLS, 0), at(i / COLS, 1));
  for (let j = 0; j <= ROWS; j++) line(at(0, j / ROWS), at(1, j / ROWS));
}
/** 구역만 위에서 본 모습으로 펴고 칸과 이름을 그린다. 이 그림을 AI에게 보내고, 확인할 때도 그대로 보여준다 */
function press(base: HTMLCanvasElement, c: Corners): string {
  const W = CELL * COLS, H = CELL * ROWS, cv = document.createElement('canvas'), g = cv.getContext('2d')!, d = g.createImageData(W, H);
  d.data.set(flatten(base.getContext('2d')!.getImageData(0, 0, base.width, base.height).data, base.width, base.height, c, W, H)); cv.width = W; cv.height = H; g.putImageData(d, 0, 0);
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i <= COLS; i++) { g.beginPath(); g.moveTo(i * CELL, 0); g.lineTo(i * CELL, H); g.stroke(); } for (let j = 0; j <= ROWS; j++) { g.beginPath(); g.moveTo(0, j * CELL); g.lineTo(W, j * CELL); g.stroke(); }
  g.font = 'bold 20px sans-serif'; g.textBaseline = 'top'; g.lineWidth = 3; g.strokeStyle = '#000'; g.fillStyle = '#fff';
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const x = i * CELL + 7, y = (ROWS - 1 - j) * CELL + 7; g.strokeText(cellId(i, j), x, y); g.fillText(cellId(i, j), x, y); }
  return cv.toDataURL('image/jpeg', 0.88);
}

/** 사진으로 재기: 사진 고르기 → 네 귀퉁이 맞추기 → AI가 칸마다 읽기 → 사람이 확인하고 저장. 쌓인 넓이(area)나 치운 정도(done)를 잰다 */
export default function Photo({ area: A, done: D, onClose }: Props) {
  const [k, setK] = useState<Key | null>(D?.k ?? null), slot = D ? `done-${D.k}` as const : k, [pic, setPic] = useState<Pic | null>(null), [corners, setCorners] = useState<Corners>(CORNERS as Corners), [w, setW] = useState(''), [l, setL] = useState('');
  const [step, setStep] = useState<'frame' | 'wait' | 'check'>('frame'), [bad, setBad] = useState(''), [cells, setCells] = useState<Record<string, number>>(fresh), [view, setView] = useState<Seen['view'] | null>(null); // view가 null이면 AI가 읽지 못해 사람이 채운다
  const [flat, setFlat] = useState(''), [seen, setSeen] = useState(false); // seen 사람이 칸을 손댔는지
  const cv = useRef<HTMLCanvasElement>(null), stop = useRef<AbortController | null>(null), head = useRef<HTMLHeadingElement>(null), alive = useRef(true);
  useEffect(() => { if (pic && cv.current) paint(cv.current, pic.base, corners); }, [pic, corners, step]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current?.abort(); }; }, []);
  useEffect(() => { if (step === 'check') head.current?.focus(); }, [step]);

  function place(f: Frame | null) { setCorners((f?.corners ?? CORNERS) as Corners); setW(f?.w ?? ''); setL(f?.l ?? ''); }
  function choose(x: Key) { const f = frames.get(x); setK(x); if (pic && !pic.sample && step === 'frame' && f) place(f); }
  async function open(src: string, shot: number, sample: boolean) {
    const base = await shrink(src); if (!sample) URL.revokeObjectURL(src);
    if (!alive.current) return;
    if (!base) { setBad('사진을 열 수 없어요. JPG나 PNG 사진을 골라 주세요.'); return; }
    if (Math.max(base.width, base.height) < 400) { setBad('사진이 너무 작아요. 가로가 400픽셀보다 큰 사진을 골라 주세요.'); return; }
    setBad(''); setStep('frame'); setPic({ base, shot, sample }); place(sample ? { corners: SAMPLE.corners as Corners, w: String(SAMPLE.w), l: String(SAMPLE.l) } : slot && frames.get(slot));
  }
  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const now = Date.now(); open(URL.createObjectURL(f), f.lastModified <= now && now - f.lastModified < DAYS * 864e5 ? f.lastModified : now, false);
  }

  const W = meters(w), L = meters(l), old = k && A?.measured[k], shape = fits(corners), time = A?.time ?? new Date(), ready = !!D || (!!W && !!L);
  /** 사진을 보내기 전에 확인할 것 */
  const halt = !pic ? '' : !shape ? '네 점이 서로 엇갈리거나 너무 모여 있어요. 네모가 되게 옮겨 주세요.' : !D && ((w && W === null) || (l && L === null)) ? '가로와 세로는 1부터 2,000까지 숫자로 적어 주세요.'
    : pic.sample ? '' : pic.shot > +time + 120_000 ? '찍은 때가 지금보다 늦어요.' : +time - pic.shot > DAYS * 864e5 ? `${DAYS}일보다 오래된 사진은 쓸 수 없어요.` : old && +new Date(old.at) > pic.shot ? `${seenAt(old.at, time)}에 잰 값이 더 새로워요. 찍은 때를 확인해 주세요.` : '';
  async function read() {
    if (!k || !slot || !pic || !ready || halt) return;
    if (!pic.sample) frames.set(slot, { corners, w, l });
    const c = stop.current = new AbortController(), view = press(pic.base, corners); setFlat(view); setStep('wait'); setBad(''); setSeen(false); setCells(fresh()); setView(null);
    const r = await seePhoto(view, c);
    if (stop.current !== c || !alive.current) return; // 그만두었거나 창을 닫았다
    if ('why' in r) setBad(r.why); else { setCells(r.cells); setView(r.view); }
    setStep('check');
  }
  function quit() { stop.current?.abort(); stop.current = null; setStep('frame'); }

  const pct = share(cells), area = W && L ? areaOf(cells, W, L) : 0, dim = view === null || view === '안 보임', top = k && A ? most(A.sit.bs[k]) : Infinity;
  const wrong = area > top, done = k !== null && !(dim && !seen) && !wrong && !halt; // AI가 읽지 못했으면 사람이 칸을 고른 뒤에만 쓴다
  function drag(i: number, e: React.PointerEvent<HTMLButtonElement>) {
    const r = cv.current?.getBoundingClientRect(); if (!r || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    move(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  const move = (i: number, x: number, y: number) => setCorners(c => c.map((p, n) => (n === i ? [clip(x), clip(y)] : p)) as Corners);

  return (
    <Modal label={D ? '사진으로 치운 정도 재기' : '사진으로 넓이 재기'} className="photo" onClose={onClose}>
      <h2>{D ? `${k} ${NAME[D.k]}, 얼마나 치웠나요?` : '사진으로 넓이 재기'}</h2>
      {D && !pic && <p className="lead">치운 뒤의 물 위를 찍어 주세요. AI가 남은 부유물을 보고 치운 정도를 재요.</p>}
      {A && <fieldset className="pick" disabled={step === 'wait'}><legend>어느 차단막인가요?</legend>{(Object.keys(A.sit.bs) as Key[]).map(x => <button key={x} type="button" aria-pressed={k === x} onClick={() => choose(x)}><b>{x}</b><small className="name">{NAME[x]}</small></button>)}</fieldset>}

      {k && step !== 'wait' && <div className="files">
        <label className="soft file"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} />{pic ? '다른 사진 고르기' : '사진 고르기'}</label>
        <label className="soft file cam"><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={pick} />지금 찍기</label>
        {!pic?.sample && (A?.onTry || D?.trial) && <button type="button" className="soft" onClick={() => open(SAMPLE.src, Date.now(), true)}>만든 사진으로 해 보기</button>}
      </div>}
      {!pic && <p className="fine">{AI_ON && '사진은 외부 AI로 보내요. '}사람 얼굴이나 공개하면 안 되는 시설이 나온 사진은 허락 없이 올리지 마세요.</p>}
      {!pic && bad && <p className="problem" role="alert">{bad}</p>}

      {pic && <>
        {step !== 'check' && <div className="frame">
          <canvas ref={cv} role="img" aria-label={pic.sample ? '만든 사진과 나눈 칸' : '올린 사진과 나눈 칸'} />
          {step === 'frame' && corners.map((p, i) => <button key={i} type="button" className="grip" style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} aria-label={`${SPOT[i]} 귀퉁이. 끌거나 화살표 키로 옮겨요`} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => drag(i, e)} onKeyDown={e => { const d = MOVE[e.key]; if (d) { e.preventDefault(); move(i, p[0] + d[0] * 0.005, p[1] + d[1] * 0.005); } }} />)}
          {pic.sample && <span className="src">만든 사진</span>}
        </div>}

        {step === 'frame' && <>
          <p className="note">{D ? '주황 점 네 개를 치우기 전에 부유물이 모여 있던 자리에 맞춰 주세요. 아래 두 점이 카메라에 가까운 쪽이에요.' : '주황 점 네 개를 재려는 물 위 구역의 네 귀퉁이에 맞춰 주세요. 아래 두 점이 카메라에 가까운 쪽이에요. 구역 밖의 부유물은 넓이에 들어가지 않아요.'}</p>
          {!D && <div className="fields three">
            <label>구역 가로(m)<input inputMode="decimal" value={w} placeholder="예: 60" aria-invalid={!!w && W === null} onChange={e => setW(e.target.value)} /></label>
            <label>구역 세로(m)<input inputMode="decimal" value={l} placeholder="예: 120" aria-invalid={!!l && L === null} onChange={e => setL(e.target.value)} /></label>
            {!pic.sample && <label>찍은 때<input type="datetime-local" value={local(pic.shot)} onChange={e => { const t = Date.parse(e.target.value); if (Number.isFinite(t)) setPic({ ...pic, shot: t }); }} /></label>}
          </div>}
          <p className="problem" role="alert">{bad || halt}</p>
          <div className="acts"><button type="button" className="soft" onClick={onClose}>닫기</button><button type="button" className="main-btn" disabled={!k || !ready || !!halt} onClick={read}>AI로 재기</button></div>
        </>}

        {step === 'wait' && <div className="look"><p role="status">AI가 칸마다 보고 있어요. 몇 초 걸려요.</p><button type="button" className="soft" onClick={quit}>그만두기</button></div>}

        {step === 'check' && k && <>
          <h3 ref={head} tabIndex={-1}>확인해 주세요 {view && <span className="src">AI 추정</span>}</h3>
          {bad && <p className="warn" role="alert">{bad}</p>}
          {view === '안 보임' && <p className="warn">물 위가 잘 보이지 않아 믿기 어려워요. 다른 사진으로 다시 해 주세요.</p>}
          <div className="check">
            <div className="cells" role="group" aria-label="위에서 본 모습으로 편 구역" style={{ backgroundImage: `url(${flat})` }}>{Array.from({ length: ROWS * COLS }, (_, n) => { const id = cellId(n % COLS, ROWS - 1 - Math.floor(n / COLS)), v = cells[id]; return <label key={id}><span aria-hidden="true">{v}%</span><select aria-label={`${id} 칸이 덮인 비율`} value={v} onChange={e => { setCells({ ...cells, [id]: +e.target.value }); setSeen(true); }}>{[...new Set([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, v])].sort((a, b) => a - b).map(o => <option key={o} value={o}>{o}%</option>)}</select></label>; })}</div>
            <div>
              <div className="sum">{D ? <>아직 {pct}% 덮여 있어요 → <b>{100 - pct}% 치움</b></> : <>{pct}% 덮임 × 구역 {num(W! * L!)}㎡ = <b>약 {num(area)}㎡</b></>} <Help about="사진 읽는 법"><p>사진을 위에서 본 모습으로 펴고 30칸으로 나눴어요. AI는 칸마다 몇 % 덮였는지만 답하고, {D ? '치운 정도는' : '넓이는'} 앱이 계산해요.</p><p>맨 아래가 카메라에 가까운 쪽이에요. 햇빛이 반사된 곳과 어두운 곳은 틀리기 쉬워요.</p></Help></div>
              {pic.sample && view && <p className="fine">만든 사진이라 정답을 알아요. 실제로 그린 넓이는 {SAMPLE.pct}%예요.</p>}
              <p className="note">숫자가 틀린 칸은 눌러서 고쳐 주세요.</p>
              <p className="problem" role="alert">{wrong ? `${k}에 쌓일 수 있는 ${num(top)}㎡보다 커요. 구역의 가로와 세로를 확인해 주세요.` : halt}</p>
              {pic.sample && A && <p className="fine">만든 사진이라 기록에는 저장하지 않아요.{A.onTry && ' 이만큼 쌓였다고 가정해서 지도와 급한 순서를 볼 수 있어요.'}</p>}
            </div>
          </div>
          <div className="acts"><button type="button" className="soft" onClick={() => { setStep('frame'); setBad(''); }}>귀퉁이 다시 맞추기</button>{D ? <button type="button" className="main-btn" disabled={!done} onClick={() => D.onUse({ pct: 100 - pct, how: dim ? 'hand' : 'photo' })}>{100 - pct}% 치움으로 넣기</button> : pic.sample ? A?.onTry && <button type="button" className="main-btn" disabled={!done} onClick={() => A.onTry!(k, area)}>가정해 보기</button> : <button type="button" className="main-btn" disabled={!done} onClick={() => A!.onSave(k, area, new Date(pic.shot).toISOString())}>{k} {NAME[k]}에 저장</button>}</div>
        </>}
      </>}
    </Modal>
  );
}

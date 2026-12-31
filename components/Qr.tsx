'use client';
import { useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { getPhone, type Phone } from '@/lib/api';
import { qr } from '@/lib/qr';

/** 주소를 QR 그림으로 그린다. 바깥 서비스를 쓰지 않고 이 화면에서 만든다. 둘레의 흰 여백(4칸)이 있어야 잘 찍힌다. cell: 한 칸의 크기(px). 정수여야 칸이 고르게 그려진다 */
function Code({ text, cell }: { text: string; cell: number }) {
  const [n, d] = useMemo(() => { const g = qr(text) as boolean[][]; return [g.length, g.map((r, y) => r.map((v, x) => (v ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('')]; }, [text]);
  return <svg className="qr" width={(n + 8) * cell} height={(n + 8) * cell} viewBox={`0 0 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" role="img" aria-label="휴대폰으로 여는 QR 코드"><path fill="#fff" d={`M0 0h${n + 8}v${n + 8}H0z`} /><path fill="#000" d={d} /></svg>;
}

/** 로그인 화면의 작은 QR. 누르면 크게 보인다. 휴대폰으로 보고 있을 때는 나오지 않는다 */
export default function PhoneQr() {
  const [phone, setPhone] = useState<Phone | null>(null), [open, setOpen] = useState(false);
  useEffect(() => { let on = true; getPhone().then(p => { if (on) setPhone(p); }); return () => { on = false; }; }, []);
  if (!phone) return null;
  if (phone.url === null) return <p className="phone off">휴대폰으로 열기: {phone.why}</p>;
  return (
    <div className="phone">
      <button type="button" onClick={() => setOpen(true)}><Code text={phone.url} cell={3} /><span><b>휴대폰으로 열기</b><small>카메라로 찍어 주세요. 누르면 크게 보여요.</small></span></button>
      {open && <Modal label="휴대폰으로 열기" className="phone-big" onClose={() => setOpen(false)}>
        <h2>휴대폰으로 열기</h2>
        <Code text={phone.url} cell={7} />
        <ol>{!phone.far && <li>휴대폰을 이 PC와 같은 와이파이에 연결해요.</li>}<li>휴대폰 카메라로 QR을 찍고, 나오는 주소를 눌러요.</li><li>담당자나 현장 작업자를 골라 로그인해요.</li></ol>
        <p className="fine">{phone.far ? `주소는 ${phone.host}이고, 인터넷이 되면 어디서나 열려요. ${phone.url.includes('#k=') ? 'QR에 접속 코드가 들어 있으니 함께 쓸 사람에게만 보여 주세요.' : '들어올 때 접속 코드를 적어야 해요.'}` : `주소는 ${phone.host}이고, 이 PC와 서버가 켜져 있는 동안에만 열려요. QR은 날마다 바뀌어요. 안 열리면 같은 와이파이인지, Windows 방화벽이 막고 있는지 확인해 주세요.`}</p>
        <div className="acts"><button type="button" className="main-btn" onClick={() => setOpen(false)}>닫기</button></div>
      </Modal>}
    </div>
  );
}

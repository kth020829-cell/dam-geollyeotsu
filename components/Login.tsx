'use client';
import Image from 'next/image';
import { useState } from 'react';
import PhoneQr from './Qr';
import { login, needsKey, saveKey, session } from '@/lib/api';
import { STAFF } from '@/lib/staff';
import kwater from '@/public/kwater.png';
import logo from '@/public/logo.png';

export default function Login() {
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [error, setError] = useState(session.why), [busy, setBusy] = useState(false), [ask, setAsk] = useState(needsKey), [key, setKey] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!id.trim() || !pw) { setError('아이디와 비밀번호를 모두 입력해 주세요.'); return; }
    if (ask) { if (!key.trim()) { setError('접속 코드를 적어 주세요. 받은 링크나 QR로 들어오면 저절로 채워져요.'); return; } saveKey(key); }
    setBusy(true); setError('');
    const why = await login(id.trim(), pw);
    if (why) { setError(why); setBusy(false); setAsk(needsKey()); }
  }
  return (
    <div className="login">
      <Image className="ci" src={kwater} alt="K water" unoptimized loading="eager" />
      <form onSubmit={submit} noValidate>
        <h1><Image src={logo} alt="댐에 걸렸水" unoptimized loading="eager" /></h1>
        <p>댐 부유물 관리 로그인</p>
        <label htmlFor="login-id">아이디</label>
        <input id="login-id" value={id} onChange={e => { setId(e.target.value); setError(''); }} autoComplete="off" autoCapitalize="none" aria-invalid={!!error} aria-describedby="login-msg" />
        <label htmlFor="login-pw">비밀번호</label>
        <input id="login-pw" type="password" value={pw} onChange={e => { setPw(e.target.value); setError(''); }} autoComplete="off" aria-invalid={!!error} aria-describedby="login-msg" />
        {ask && <><label htmlFor="login-key">접속 코드</label><input id="login-key" value={key} onChange={e => { setKey(e.target.value); setError(''); }} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!error} aria-describedby="login-msg" /></>}
        <p id="login-msg" className="login-msg" role="alert">{error}</p>
        <button type="submit" className="main-btn" disabled={busy}>{busy ? '로그인하는 중' : '로그인'}</button>
        <div className="demo" role="group" aria-label="쓰는 사람 고르기"><span>쓰는 사람 고르기</span>{STAFF.map(d => <button key={d.id} type="button" aria-pressed={id === d.id} onClick={() => { setId(d.id); setPw(d.pw); setError(''); }}>{d.name}</button>)}</div>
        <PhoneQr />
        <small>연습용 계정이에요. 다른 곳에서 쓰는 비밀번호는 넣지 마세요.</small>
      </form>
    </div>
  );
}

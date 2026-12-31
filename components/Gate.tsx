'use client';
import { useEffect, useSyncExternalStore } from 'react';
import Console from './Console';
import Field from './Field';
import Login from './Login';
import { session, takeKey } from '@/lib/api';

/** 한 번 연 화면은 통신이 끊겨도 다시 열리게 저장해 둔다. https 주소나 이 PC(localhost)에서만 되고, 개발 서버에서는 켜지 않는다 */
async function keepOffline() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator) || !isSecureContext) return;
  const first = !navigator.serviceWorker.controller;
  await navigator.serviceWorker.register('/sw.js');
  const on = await navigator.serviceWorker.ready;
  if (first) on.active?.postMessage(['/', ...performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(location.origin) && !u.includes('/api/'))]); // 이번에 이미 받은 파일
}

/** 로그인했으면 담당자는 관리 화면, 현장 작업자는 현장 화면을 본다. 아니면 로그인 화면. 서버에서 미리 그릴 때는 아직 모르므로 비워 둔다 */
export default function Gate() {
  const user = useSyncExternalStore(session.subscribe, session.get, () => undefined);
  useEffect(() => {
    const t = setTimeout(takeKey, 0); // QR로 들어온 접속 코드를 주소에서 지운다
    keepOffline().catch(() => {});
    return () => clearTimeout(t);
  }, []);
  if (user === undefined) return null;
  return !user ? <Login /> : user.role === 'field' ? <Field user={user.name} /> : <Console user={user.name} />;
}

'use client';
import { useEffect, useRef } from 'react';
import { useBack } from './hooks';

/** 화면 가운데 뜨는 창. Esc나 바깥, 뒤로 가기를 눌러도 닫힌다 */
export default function Modal({ label, className = '', onClose, children }: { label: string; className?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.focus(); d.scrollTop = 0; } }, []); // 아래쪽 버튼으로 내려가지 않고 맨 위부터 보여준다
  useBack(true, onClose);
  return <dialog ref={ref} tabIndex={-1} className={`modal ${className}`} aria-label={label} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div>{children}</div></dialog>;
}

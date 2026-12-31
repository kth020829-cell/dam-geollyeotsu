'use client';
import { useEffect, useId, useRef, useState } from 'react';

/** 제목 옆의 물음표. 마우스를 올리거나 누르면 자세한 설명이 뜬다. 누르면 다른 곳을 누를 때까지 떠 있다. about: 무엇에 대한 설명인지 */
export default function Help({ about, children }: { about: string; children: React.ReactNode }) {
  const id = useId(), btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), pin = useRef(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), [on, setOn] = useState(false);
  const stay = () => { clearTimeout(timer.current); setOn(true); }, shut = () => { clearTimeout(timer.current); pin.current = false; setOn(false); };
  const leave = (e: React.PointerEvent) => { if (e.pointerType === 'mouse' && !pin.current) timer.current = setTimeout(() => setOn(false), 180); };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const b = box.current, r = btn.current?.getBoundingClientRect(); if (!on || !b || !r) return;
    // 칸이 좁거나 창이 떠 있어도 잘리지 않게 맨 위에 띄우고, 물음표 아래(자리가 없으면 위)에 놓는다
    b.showPopover?.();
    const w = b.offsetWidth, h = b.offsetHeight, below = r.bottom + 8 + h <= innerHeight - 8;
    b.style.left = `${Math.max(12, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 12))}px`;
    b.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - 8 - h)}px`;
    const out = (e: Event) => { const t = e.target as Node; if (!b.contains(t) && !btn.current?.contains(t)) shut(); };
    addEventListener('pointerdown', out, true); addEventListener('scroll', out, true); addEventListener('resize', shut);
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('scroll', out, true); removeEventListener('resize', shut); };
  }, [on]);
  return (
    <span className="help">
      <button ref={btn} type="button" aria-label={`${about} 설명`} aria-expanded={on} aria-describedby={on ? id : undefined}
        onPointerEnter={e => { if (e.pointerType === 'mouse') stay(); }} onPointerLeave={leave} onClick={() => { if (pin.current) shut(); else { pin.current = true; stay(); } }}
        onFocus={e => { if (e.target.matches(':focus-visible')) stay(); }} onBlur={e => { if (e.relatedTarget) shut(); }} onKeyDown={e => { if (e.key === 'Escape' && on) { e.preventDefault(); e.stopPropagation(); shut(); } }}>?</button>
      {on && <div ref={box} id={id} popover="manual" role="tooltip" className="help-box" onPointerEnter={stay} onPointerLeave={leave}>{children}</div>}
    </span>
  );
}

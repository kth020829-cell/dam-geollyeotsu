'use client';
import { useState } from 'react';

/** 되돌릴 수 없는 일은 한 번 더 눌러야 한다. 다른 곳을 누르면 처음으로 돌아간다 */
export default function Sure({ name, ask, className = 'soft', label, onSure }: { name: string; ask: string; className?: string; label?: string; onSure: () => void }) {
  const [sure, setSure] = useState(false);
  return <button type="button" className={`${className}${sure ? ' sure' : ''}`} aria-label={label && !sure ? label : undefined} onBlur={() => setSure(false)} onClick={() => { if (sure) { setSure(false); onSure(); } else setSure(true); }}>{sure ? ask : name}</button>;
}

'use client';
import { useState } from 'react';

export default function Logo({ src, sym, size = 'h-9 w-9' }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return <div className={size + ' rounded-full bg-line grid place-items-center text-xs font-bold text-gold shrink-0'}>{(sym || '?').slice(0, 2).toUpperCase()}</div>;
  }
  return <img src={src.replace('/large/', '/small/')} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={size + ' rounded-full shrink-0'} />;
}

'use client';
import { useState } from 'react';
import { tfMin, tfLabel } from '../lib/data';

const PRE = ['15m', '1h', '4h', '1d', '1w'];
const chip = (on) => 'px-3 py-1 rounded-full text-sm ' + (on ? 'bg-gold text-black font-bold' : 'bg-card border border-line text-gray-300');

export default function TfPicker({ value, onChange }) {
  const [txt, setTxt] = useState('');
  const [bad, setBad] = useState(false);
  const apply = () => {
    const m = tfMin(txt);
    if (m && m <= 43200) { onChange(tfLabel(m)); setTxt(''); setBad(false); } else setBad(true);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PRE.map((p) => <button key={p} onClick={() => onChange(p)} className={chip(value === p)}>{p.toUpperCase()}</button>)}
      {!PRE.includes(value) && <span className={chip(true)}>{value.toUpperCase()}</span>}
      <input value={txt} onChange={(e) => { setTxt(e.target.value); setBad(false); }} onKeyDown={(e) => e.key === 'Enter' && apply()} placeholder="any: 90m, 7h, 3d"
        className={'w-32 bg-card border rounded-full px-3 py-1 text-sm outline-none ' + (bad ? 'border-down' : 'border-line focus:border-gold')} />
      <button onClick={apply} className={chip(false)}>Set</button>
    </div>
  );
}

'use client';
import { useState, useEffect } from 'react';
import { usd, pct } from '../lib/analyze';
import { api, CG, tfMin } from '../lib/data';
import { addTrack } from '../lib/store';
import Logo from './Logo';
import TfPicker from './TfPicker';

// which price-change window matches the timeframe: [name, healthy low, healthy high, exhausted above]
const metric = (m) => (m <= 120 ? ['1h', 0.5, 5, 8] : m <= 2160 ? ['24h', 2, 15, 25] : m <= 15120 ? ['7d', 3, 25, 50] : ['30d', 5, 60, 100]);
function score(c, m) {
  const [k, lo, hi, ex] = metric(m), ch = c['price_change_percentage_' + k + '_in_currency'] || 0, r = c.total_volume / c.market_cap, d7 = c.price_change_percentage_7d_in_currency || 0;
  let s = 0; const why = [];
  if (r > 0.3) { s += 35; why.push('Very high volume'); } else if (r > 0.15) { s += 25; why.push('High volume'); } else if (r > 0.08) { s += 12; why.push('Rising volume'); }
  if (ch >= lo && ch <= hi) { s += 35; why.push('Moving up (' + k + ')'); } else if (ch > ex) { s -= 25; why.push('Already pumped, risky to chase'); } else if (ch > 0 && ch < lo) s += 10;
  if (c.market_cap > 1e9) s += 15; else if (c.market_cap > 1e8) s += 10;
  if (m <= 1440 && d7 > -10 && d7 < 30) { s += 15; why.push('Not overextended (7d)'); }
  return { ...c, ch, k, r, s: Math.max(0, Math.min(100, s)), why };
}
const chance = (s) => (s >= 65 ? ['High', 'text-up'] : s >= 40 ? ['Medium', 'text-gold'] : ['Low', 'text-down']);

export default function Pump({ onOpen, active }) {
  const [tf, setTf] = useState('4h');
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState({});
  const min = tfMin(tf) || 240;

  async function load() {
    setBusy(true);
    try {
      const l = await api(`${CG}/coins/markets?vs_currency=usd&order=volume_desc&per_page=100&page=1&price_change_percentage=1h,24h,7d,30d`);
      setList(l.filter((c) => c.market_cap > 5e7 && c.total_volume && !(c.current_price > 0.97 && c.current_price < 1.03 && Math.abs(c.price_change_percentage_24h_in_currency || 0) < 1)));
      setErr('');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useEffect(() => { if (active && !list.length) load(); }, [active]);
  useEffect(() => {
    if (!active) return;
    const i = setInterval(load, 120000);
    return () => clearInterval(i);
  }, [active]);

  const top = list.map((c) => score(c, min)).sort((a, b) => b.s - a.s).slice(0, 10);
  const track = (c) => {
    addTrack({ cid: c.id, sym: c.symbol.toUpperCase(), name: c.name, img: c.image, alpha: false, price: c.current_price, dir: 'up', min, score: c.s });
    setDone((d) => ({ ...d, [c.id + tf]: true }));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between"><div className="font-bold">Pump chances (live)</div><button onClick={load} className="text-sm text-gold underline">Refresh</button></div>
      <TfPicker value={tf} onChange={setTf} />
      <div className="text-xs text-gray-400 bg-card border border-line rounded p-2">
        Coins most likely to move up within <b>{tf.toUpperCase()}</b>, ranked by volume and healthy momentum. The score is not a probability and nothing is guaranteed. Press <b>Track</b> to save the price now; the Tracker tab will compare it when {tf.toUpperCase()} has passed, so you can see how often this ranking is right.
      </div>
      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 text-sm">{err}</div>}
      {busy && !list.length && <div className="flex justify-center py-12"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      {top.map((c, i) => {
        const [lab, cls] = chance(c.s);
        return (
          <div key={c.id} onClick={() => onOpen({ term: c.id })} className="bg-card border border-line rounded-lg p-3 cursor-pointer">
            <div className="flex items-center gap-3">
              <span className="text-gray-500 w-5">{i + 1}</span>
              <Logo src={c.image} sym={c.symbol} size="h-8 w-8" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold">{c.symbol.toUpperCase()} <span className="text-gray-400 text-xs">{usd(c.current_price)}</span></div>
                <div className="text-xs text-gray-400">{c.k} <span className={c.ch >= 0 ? 'text-up' : 'text-down'}>{pct(c.ch)}</span> · Vol/MC {(c.r * 100).toFixed(0)}%</div>
              </div>
              <div className="text-right"><div className={'font-bold ' + cls}>{lab}</div><div className="text-[10px] text-gray-500">chance · {c.s}</div></div>
            </div>
            <div className="flex flex-wrap items-center gap-1 mt-2">
              {c.why.map((w) => <span key={w} className="text-[11px] bg-line rounded px-2 py-0.5">{w}</span>)}
              <button onClick={(e) => { e.stopPropagation(); track(c); }} disabled={done[c.id + tf]} className="ml-auto text-xs font-bold px-3 py-1 rounded-full bg-gold text-black disabled:bg-line disabled:text-gray-400">{done[c.id + tf] ? 'Tracked ✓' : 'Track ' + tf.toUpperCase()}</button>
            </div>
          </div>);
      })}
    </div>
  );
}

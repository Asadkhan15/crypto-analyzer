'use client';
import { useState, useEffect } from 'react';
import { usd, pct } from '../lib/analyze';
import { api, BN, AL, CG, tfLabel } from '../lib/data';
import { tracks, saveTracks, thr } from '../lib/store';
import Logo from './Logo';

async function priceNow(t) {
  if (!t.alpha) {
    try { return +(await api(`${BN}/ticker/price?symbol=${t.sym}USDT`, 1)).price; } catch (e) {}
    try { return (await api(`${CG}/simple/price?ids=${t.cid}&vs_currencies=usd`, 1))[t.cid].usd; } catch (e) {}
  } else {
    try { return +(await api(`${AL}/wallet-direct/buw/wallet/cex/alpha/all/token/list`, 1)).data.find((z) => z.alphaId === t.cid).price; } catch (e) {}
  }
  return null;
}
// price exactly when the time ran out (1-minute candle), otherwise the price at the time of checking
async function priceAt(t) {
  if (!t.alpha) { try { const k = await api(`${BN}/klines?symbol=${t.sym}USDT&interval=1m&startTime=${t.due}&limit=1`, 1); if (k[0]) return { p: +k[0][4], exact: true }; } catch (e) {} }
  return { p: await priceNow(t), exact: false };
}
const eta = (ms) => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h >= 24 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : h > 0 ? h + 'h ' + (m % 60) + 'm' : m + 'm'; };

export default function Tracker({ active }) {
  const [list, setList] = useState([]);
  const [live, setLive] = useState({});
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const sync = () => setList(tracks());
    sync(); window.addEventListener('tracks', sync);
    return () => window.removeEventListener('tracks', sync);
  }, []);

  async function check() {
    setNow(Date.now());
    const a = tracks(); let changed = false; const lv = {};
    for (const t of a) {
      if (t.done) continue;
      if (Date.now() >= t.due) {
        const { p, exact } = await priceAt(t);
        if (p) { const chg = (p / t.price - 1) * 100, need = thr(t.min); t.done = true; t.end = p; t.chg = chg; t.late = !exact; t.ok = t.dir === 'up' ? chg >= need : chg <= -need; changed = true; }
      } else { const p = await priceNow(t); if (p) lv[t.id] = p; }
    }
    setLive(lv);
    if (changed) saveTracks(a);
  }
  useEffect(() => {
    if (!active) return;
    check();
    const i = setInterval(check, 60000);
    return () => clearInterval(i);
  }, [active]);

  const fin = list.filter((t) => t.done), ok = fin.filter((t) => t.ok).length;
  const del = (id) => saveTracks(tracks().filter((t) => t.id !== id));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between"><div className="font-bold">Prediction Tracker</div>{list.length > 0 && <button onClick={() => confirm('Delete all tracked predictions?') && saveTracks([])} className="text-xs text-gray-400 underline">Clear all</button>}</div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[['Finished', fin.length], ['Correct', ok], ['Hit rate', fin.length ? Math.round((ok / fin.length) * 100) + '%' : '-']].map(([k, v]) => (
          <div key={k} className="bg-card border border-line rounded-lg p-2"><div className="text-xs text-gray-400">{k}</div><div className="font-bold text-lg">{v}</div></div>))}
      </div>
      <div className="text-xs text-gray-400">A prediction is correct if the price moved the predicted way by at least 1% (1h), 2% (4h), 3% (1d), 6% (1w). Saved only in this browser.</div>
      {!list.length && <div className="text-center text-gray-400 py-10 text-sm">Nothing tracked yet. Press Track in Pump or Trade Plan.</div>}
      {list.map((t) => {
        const lp = live[t.id], lc = lp ? (lp / t.price - 1) * 100 : null;
        return (
          <div key={t.id} className="bg-card border border-line rounded-lg p-3">
            <div className="flex items-center gap-3">
              <Logo src={t.img} sym={t.sym} size="h-8 w-8" />
              <div className="flex-1 min-w-0">
                <div className="font-bold">{t.sym} <span className={'text-xs ' + (t.dir === 'up' ? 'text-up' : 'text-down')}>{t.dir === 'up' ? '▲ Up' : '▼ Down'} in {tfLabel(t.min)}</span></div>
                <div className="text-xs text-gray-400">Saved at {usd(t.price)} · {new Date(t.ts).toLocaleString()}</div>
              </div>
              <button onClick={() => del(t.id)} className="text-gray-500 text-lg px-1">✕</button>
            </div>
            <div className="text-sm mt-2">
              {t.done
                ? <span className={t.ok ? 'text-up' : 'text-down'}>{t.ok ? '✅ Correct' : '❌ Wrong'}: price {usd(t.end)} ({pct(t.chg)}){t.late ? ' · checked late, price at check time' : ''}</span>
                : <span className="text-gray-300">⏳ Ends in {eta(t.due - now)}{lc != null ? ' · now ' + usd(lp) + ' (' + pct(lc) + ')' : ''}</span>}
            </div>
          </div>);
      })}
    </div>
  );
}

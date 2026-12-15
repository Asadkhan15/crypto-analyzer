'use client';
import { useState, useEffect } from 'react';
import { usd } from '../lib/analyze';
import { getCandles, tfMin, tfLabel } from '../lib/data';
import { srLevels, plan } from '../lib/sr';
import { view } from '../lib/ta';
import { addTrack } from '../lib/store';
import TfPicker from './TfPicker';

const PRE = [15, 60, 240, 1440, 10080];
const SECS = { 240: [['Recent - Last 3-4 Days Levels', 24], ['Old - Last 30 Days Levels', 180]], 1440: [['Recent - Last 7 Days Levels', 7], ['Old - Last 30 Days Levels', 30]] };
const kind = (m) => (m <= 15 ? 'Scalping (minutes)' : m <= 240 ? 'Intraday / today' : m <= 1440 ? 'Swing (a few days)' : 'Long term');
const ADV = {
  Bullish: ['Trend is up. Buying near Support 1, or on a pullback, is the better side.', 'LONG is the preferred side. Short only against the trend (risky).'],
  Bearish: ['Trend is down. Do not buy now. Wait for price to hold Support 1 and bounce first.', 'SHORT is the preferred side, near Resistance 1. Long only for a quick bounce (risky).'],
  Neutral: ['No clear trend. Wait, or buy only at Support 1 and sell at Resistance 1.', 'No clear trend. Trade the range: long at Support 1, short at Resistance 1, with small size.'],
};
const TONE = { Bullish: '#0ecb81', Bearish: '#f6465d', Neutral: '#fcd535' };

// If a timeframe has fewer than 3 levels, borrow from the next bigger timeframe
async function fill(main, min, coin, price) {
  const nx = PRE.find((x) => x > min);
  if (!nx || (main.S.length >= 3 && main.R.length >= 3)) return { main, from: null };
  try {
    const lb = tfLabel(nx), r2 = srLevels(await getCandles(coin, lb), price);
    const merge = (a, b) => { const o = [...a]; for (const z of b) { if (o.length >= 3) break; if (!o.some((x) => Math.abs(x.p / z.p - 1) < 0.01)) o.push({ ...z, src: lb }); } return o; };
    const S = merge(main.S, r2.S).sort((a, b) => b.p - a.p), R = merge(main.R, r2.R).sort((a, b) => a.p - b.p);
    return { main: plan(S, R), from: [...S, ...R].some((z) => z.src) ? lb : null };
  } catch (e) { return { main, from: null }; }
}

function Row({ l, z, side, cur }) {
  if (!z) return <div className="text-sm text-gray-500 mb-2">{l}: none found</div>;
  const r = side === 'r';
  return (
    <div className="mb-2">
      <div className="flex justify-between items-center text-sm gap-2">
        <span className={'w-32 ' + (r ? 'text-down' : 'text-up')}>{l}{z.src ? ' (' + z.src + ')' : ''}</span>
        <b>{usd(z.p)} <span className="text-xs text-gray-400 font-normal">({((z.p / cur - 1) * 100).toFixed(1)}%)</span></b>
        <span className="text-xs text-gray-400 w-24 text-right">{z.str} · {z.t}x</span>
      </div>
      <div className="h-1.5 bg-line rounded mt-1"><div className={'h-full rounded ' + (r ? 'bg-down' : 'bg-up')} style={{ width: Math.min(100, z.t * 10) + '%' }} /></div>
    </div>
  );
}
const Levels = ({ r, cur }) => (
  <div>
    {[0, 1, 2].map((i) => <Row key={'r' + i} l={'Resistance ' + (i + 1)} z={r.R[i]} side="r" cur={cur} />)}
    {[0, 1, 2].map((i) => <Row key={'s' + i} l={'Support ' + (i + 1)} z={r.S[i]} side="s" cur={cur} />)}
  </div>
);

function Card({ title, tone, p, cap, risk, spot, why }) {
  const e = p.entry, s = p.stop;
  if (!e) return <div className="bg-bg rounded-lg p-3 text-sm text-gray-400 mb-3">{title}: no level found to build this plan.</div>;
  const pc = (x) => ((x / e - 1) * 100).toFixed(1) + '%';
  const amt = (cap * risk) / 100, size = amt / Math.abs(e - s), notional = size * e, lev = notional / cap, coins = spot ? Math.min(size, cap / e) : size;
  const rr = p.tps[0] ? Math.abs(p.tps[0] - e) / Math.abs(e - s) : null;
  return (
    <div className="bg-bg rounded-lg p-3 mb-3 border" style={{ borderColor: tone }}>
      <div className="font-bold" style={{ color: tone }}>{title}</div>
      <div className="text-xs text-gray-400 mb-2">{why}</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <span className="text-gray-400">Entry (limit order)</span><b className="text-right">{usd(e)}</b>
        <span className="text-gray-400">Stoploss</span><b className="text-right text-down">{usd(s)} ({pc(s)})</b>
        {p.tps.map((x, i) => x && (<><span key={'a' + i} className="text-gray-400">Take profit {i + 1}</span><b key={'b' + i} className="text-right text-up">{usd(x)} ({pc(x)})</b></>))}
        {rr != null && (<><span className="text-gray-400">Risk : reward (TP1)</span><b className="text-right">1 : {rr.toFixed(2)}</b></>)}
      </div>
      <div className="text-xs text-gray-300 mt-2 border-t border-line pt-2">
        {spot ? `Risking $${amt.toFixed(2)}: buy about ${coins.toFixed(4)} coins (~$${(coins * e).toFixed(2)})${size > cap / e ? ', limited by your capital' : ''}.`
          : `Risking $${amt.toFixed(2)}: position ~$${notional.toFixed(0)} = ${lev.toFixed(1)}x leverage on $${cap}.${lev > 5 ? ' High leverage: liquidation may come before your stoploss.' : ''}`}
      </div>
    </div>
  );
}

export default function SR({ coin, price, onLevels }) {
  const [tf, setTf] = useState('1h');
  const [mode, setMode] = useState('spot');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [cap, setCap] = useState(100);
  const [risk, setRisk] = useState(2);
  const [msg, setMsg] = useState('');
  const min = tfMin(tf);

  useEffect(() => {
    let off = false;
    setRes(null); setErr(''); setBusy(true); setMsg('');
    (async () => {
      try {
        const c = await getCandles(coin, tf);
        const f = await fill(srLevels(c, price), min, coin, price);
        if (off) return;
        setRes({ main: f.main, from: f.from, v: view(c, price), secs: (SECS[min] || []).map(([t, n]) => [t, srLevels(c.slice(-n), price)]) });
        onLevels && onLevels(f.main);
      } catch (e) { if (!off) setErr(e.message); }
      if (!off) setBusy(false);
    })();
    return () => { off = true; };
  }, [tf, coin.id]);

  const track = (dir) => {
    addTrack({ cid: coin.id, sym: coin.symbol.toUpperCase(), name: coin.name, img: coin.image?.small, alpha: !!coin.alpha, price, dir, min });
    setMsg('Saved. Check the result in the Tracker tab after ' + tfLabel(min) + '.');
  };
  const m = res?.main, tone = res && TONE[res.v.bias], fut = mode === 'futures';
  const L = m && { entry: m.S[0]?.p, stop: m.S[0] && m.S[0].p * 0.98, tps: [0, 1, 2].map((i) => m.R[i]?.p) };
  const Sh = m && { entry: m.R[0]?.p, stop: m.R[0] && m.R[0].p * 1.02, tps: [0, 1, 2].map((i) => m.S[i]?.p) };
  const why = (z, w) => z ? `${w} is a ${z.str} zone: price touched it ${z.t} times, ${Math.abs((z.p / price - 1) * 100).toFixed(1)}% from now.` : '';
  const prefLong = res && res.v.bias !== 'Bearish';

  return (
    <div className="bg-card border border-line rounded-lg p-4">
      <div className="font-bold mb-3">Trade Plan</div>
      <TfPicker value={tf} onChange={setTf} />
      <div className="flex gap-2 my-3">
        {[['spot', 'Spot (buy / sell)'], ['futures', 'Futures (long / short)']].map(([k, t]) => (
          <button key={k} onClick={() => setMode(k)} className={'flex-1 py-2 rounded-xl text-sm font-bold ' + (mode === k ? 'bg-gold text-black' : 'bg-bg border border-line text-gray-300')}>{t}</button>))}
      </div>
      <div className="text-center mb-1"><div className="text-xs text-gray-400">Current Price</div><div className="text-3xl font-bold">{usd(price)}</div></div>
      <div className="text-sm font-semibold text-gold mb-3 text-center">{tf.toUpperCase()} · {kind(min)}</div>
      {busy && <div className="flex justify-center py-8"><div className="h-8 w-8 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      {err && <div className="text-down text-sm">{err}</div>}
      {res && (<>
        <div className="rounded-lg p-3 mb-3 border" style={{ borderColor: tone, background: tone + '14' }}>
          <div className="font-bold" style={{ color: tone }}>{tf.toUpperCase()} view: {res.v.bias}</div>
          <ul className="text-xs text-gray-300 mt-1 list-disc pl-4">{res.v.why.map((w) => <li key={w}>{w}</li>)}</ul>
          <div className="text-sm mt-2">{ADV[res.v.bias][fut ? 1 : 0]}</div>
          <div className="flex flex-wrap gap-2 items-center mt-3 text-xs">
            <span className="text-gray-400">Track this view for {tfLabel(min)}:</span>
            <button onClick={() => track('up')} className="px-3 py-1 rounded-full bg-up/20 text-up font-bold">▲ Up</button>
            <button onClick={() => track('down')} className="px-3 py-1 rounded-full bg-down/20 text-down font-bold">▼ Down</button>
          </div>
          {msg && <div className="text-xs text-gold mt-2">{msg}</div>}
        </div>
        <Levels r={m} cur={price} />
        {res.from && <div className="text-xs text-gold mb-2">Some levels are taken from the {res.from} chart (marked), because price is at the edge of this timeframe's range.</div>}
        <div className="flex gap-3 items-center text-xs text-gray-400 my-3">
          <label>My capital $ <input type="number" value={cap} min="1" onChange={(e) => setCap(Math.max(1, +e.target.value || 1))} className="w-20 bg-bg border border-line rounded px-2 py-1 text-white" /></label>
          <label>Risk % <input type="number" value={risk} min="0.1" step="0.5" onChange={(e) => setRisk(Math.max(0.1, +e.target.value || 1))} className="w-16 bg-bg border border-line rounded px-2 py-1 text-white" /></label>
        </div>
        {(!fut || prefLong) && <Card title={fut ? 'LONG plan (buy first)' : 'BUY plan'} tone="#0ecb81" p={L} cap={cap} risk={risk} spot={!fut} why={why(m.S[0], 'Support 1')} />}
        {fut && <Card title="SHORT plan (sell first)" tone="#f6465d" p={Sh} cap={cap} risk={risk} spot={false} why={why(m.R[0], 'Resistance 1')} />}
        {fut && !prefLong && <Card title="LONG plan (against the trend, risky)" tone="#fcd535" p={L} cap={cap} risk={risk} spot={false} why={why(m.S[0], 'Support 1')} />}
        {!fut && <div className="text-xs text-gray-400 mb-3">Spot sell side: take profits at the Take profit levels above. A close below the stoploss means the idea failed, so exit.</div>}
        {res.secs.map(([t, r]) => (<div key={t} className="mt-4 border-t border-line pt-3"><div className="font-semibold text-sm mb-2">{t}</div><Levels r={r} cur={price} /></div>))}
        <div className="text-xs text-gray-500 mt-3">Built from the last {tf === '1w' ? 100 : 200} {tf.toUpperCase()} candles. Levels within 1% are merged. Strength = number of touches (Strong 6+, Medium 3-5, Weak 1-2). Not financial advice.</div>
      </>)}
    </div>
  );
}

'use client';
import { useState, useEffect } from 'react';
import { usd } from '../lib/analyze';
import { TABS, buildCandles, srLevels } from '../lib/sr';

async function load(id, T) {
  const r = await fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${T.days}`);
  if (r.status === 429) throw new Error('CoinGecko rate limit reached. Wait a minute and try again.');
  if (!r.ok) throw new Error('CoinGecko error ' + r.status);
  return (await r.json()).prices;
}

function Row({ l, z, side, cur }) {
  if (!z) return <div className="text-sm text-gray-500 mb-2">{l}: none found</div>;
  const r = side === 'r';
  return (
    <div className="mb-2">
      <div className="flex justify-between items-center text-sm gap-2">
        <span className={'w-28 ' + (r ? 'text-down' : 'text-up')}>{l}</span>
        <b>{usd(z.p)} <span className="text-xs text-gray-400 font-normal">({((z.p / cur - 1) * 100).toFixed(1)}%)</span></b>
        <span className="text-xs text-gray-400 w-24 text-right">{z.str} · {z.t}x</span>
      </div>
      <div className="h-1.5 bg-line rounded mt-1"><div className={'h-full rounded ' + (r ? 'bg-down' : 'bg-up')} style={{ width: Math.min(100, z.t * 10) + '%' }} /></div>
    </div>
  );
}

function Levels({ r, cur }) {
  return (<div>
    {[0, 1, 2].map((i) => <Row key={'r' + i} l={'Resistance ' + (i + 1)} z={r.R[i]} side="r" cur={cur} />)}
    {[0, 1, 2].map((i) => <Row key={'s' + i} l={'Support ' + (i + 1)} z={r.S[i]} side="s" cur={cur} />)}
  </div>);
}

const Box = ({ k, v, c }) => (<div className="bg-bg rounded p-2 text-center"><div className="text-gray-400 text-xs">{k}</div><b className={c}>{v ? usd(v) : 'N/A'}</b></div>);

export default function SR({ id, price, onLevels }) {
  const [tab, setTab] = useState('1H');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const T = TABS[tab];

  useEffect(() => {
    let off = false;
    setRes(null); setErr(''); setBusy(true);
    load(id, T).then((p) => {
      if (off) return;
      const c = buildCandles(p, T.step).slice(-T.n);
      const main = srLevels(c, price);
      setRes({ main, secs: (T.sections || []).map(([t, n]) => [t, srLevels(c.slice(-n), price)]) });
      onLevels && onLevels(main);
    }).catch((e) => { if (!off) setErr(e instanceof TypeError ? 'Could not reach CoinGecko.' : e.message); })
      .finally(() => { if (!off) setBusy(false); });
    return () => { off = true; };
  }, [tab, id]);

  return (
    <div className="bg-card border border-line rounded-lg p-4">
      <div className="font-bold mb-2">Support / Resistance</div>
      <div className="flex border-b border-line mb-3">
        {Object.keys(TABS).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={'flex-1 py-2 text-sm font-bold border-b-2 ' + (tab === k ? 'text-gold border-gold' : 'text-gray-400 border-transparent')}>{k}</button>))}
      </div>
      <div className="text-center mb-2"><div className="text-xs text-gray-400">Current Price</div><div className="text-3xl font-bold">{usd(price)}</div></div>
      <div className="text-sm font-semibold text-gold mb-3">{T.title}</div>
      {busy && <div className="flex justify-center py-8"><div className="h-8 w-8 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      {err && <div className="text-down text-sm">{err}</div>}
      {res && (<>
        <Levels r={res.main} cur={price} />
        <div className="grid grid-cols-3 gap-2 mt-3">
          <Box k="Best Entry (Support 1)" v={res.main.entry} c="text-up" />
          <Box k="Stoploss (S1 - 2%)" v={res.main.stop} c="text-down" />
          <Box k="Target (Resistance 1)" v={res.main.target} c="text-gold" />
        </div>
        {res.main.rr != null && <div className="text-xs text-gray-400 mt-2">Risk ÷ reward from entry: {res.main.rr.toFixed(2)} : 1. Entry is below the current price, so it fills only if price dips there.</div>}
        {res.secs.map(([t, r]) => (
          <div key={t} className="mt-4 border-t border-line pt-3">
            <div className="font-semibold text-sm mb-2">{t}</div>
            <Levels r={r} cur={price} />
          </div>))}
        <div className="text-xs text-gray-500 mt-3">Levels from {T.note}, nearest to price. Levels within 1% are merged into one zone. Strength = how many candles touched the zone.</div>
      </>)}
    </div>
  );
}

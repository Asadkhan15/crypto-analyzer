'use client';
import { useState, useEffect } from 'react';
import { usd, pct } from '../lib/analyze';

const SORTS = [['mc', 'Top'], ['vol', 'Volume'], ['up', 'Gainers'], ['dn', 'Losers']];

async function fetchPage(p, order) {
  const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=${order}&per_page=100&page=${p}&price_change_percentage=24h`);
  if (r.status === 429) throw new Error('CoinGecko rate limit reached. Wait a minute, the list refreshes by itself.');
  if (!r.ok) throw new Error('CoinGecko error ' + r.status);
  return r.json();
}

export default function Market({ onPick, onSearch, active }) {
  const [sort, setSort] = useState('mc');
  const [pages, setPages] = useState(1);
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [f, setF] = useState('');
  const [time, setTime] = useState(null);
  const order = sort === 'vol' ? 'volume_desc' : 'market_cap_desc';

  async function load() {
    setBusy(true);
    try {
      const arr = await Promise.all(Array.from({ length: pages }, (_, i) => fetchPage(i + 1, order)));
      setList(arr.flat()); setErr(''); setTime(new Date());
    } catch (e) { setErr(e instanceof TypeError ? 'Could not reach CoinGecko.' : e.message); }
    setBusy(false);
  }
  useEffect(() => { load(); }, [order, pages]);
  useEffect(() => {
    if (!active) return;
    const i = setInterval(load, 60000);
    return () => clearInterval(i);
  }, [active, order, pages]);

  const q = f.trim().toLowerCase();
  let rows = list.filter((c) => !q || c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
  const ch = (c) => c.price_change_percentage_24h;
  if (sort === 'up') rows = [...rows].sort((a, b) => (ch(b) ?? -1e9) - (ch(a) ?? -1e9));
  if (sort === 'dn') rows = [...rows].sort((a, b) => (ch(a) ?? 1e9) - (ch(b) ?? 1e9));

  return (
    <div>
      <input value={f} onChange={(e) => setF(e.target.value)} placeholder="Search coins in the list"
        className="w-full bg-card border border-line rounded-lg px-3 py-3 mb-3 outline-none focus:border-gold" />
      <div className="flex gap-2 mb-2 items-center">
        {SORTS.map(([k, t]) => (
          <button key={k} onClick={() => setSort(k)} className={'px-3 py-1 rounded-full text-sm ' + (sort === k ? 'bg-gold text-black font-bold' : 'bg-card border border-line text-gray-300')}>{t}</button>))}
        <button onClick={load} className="ml-auto text-xs text-gold underline">Refresh</button>
      </div>
      <div className="text-xs text-gray-500 mb-2 flex items-center gap-1">
        <span className={'h-2 w-2 rounded-full ' + (err ? 'bg-down' : 'bg-up')} /> Live, updates every 60s{time ? ' · ' + time.toLocaleTimeString() : ''}
        {(sort === 'up' || sort === 'dn') && ' · among loaded coins'}
      </div>
      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 mb-2 text-sm">{err}</div>}
      {busy && !list.length && <div className="flex justify-center py-16"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      <div className="bg-card border border-line rounded-lg px-3">
        {rows.map((c) => (
          <button key={c.id} onClick={() => onPick(c.id)} className="w-full flex items-center gap-3 py-3 border-b border-line last:border-0 text-left">
            <img src={c.image} alt="" className="h-9 w-9 rounded-full" />
            <div className="flex-1 min-w-0">
              <div className="font-bold">{c.symbol.toUpperCase()} <span className="text-gray-500 text-xs font-normal">#{c.market_cap_rank ?? '-'}</span></div>
              <div className="text-xs text-gray-400 truncate">{c.name} | Vol {usd(c.total_volume)}</div>
            </div>
            <div className="font-semibold text-right">{usd(c.current_price)}</div>
            <div className={'w-20 text-center rounded py-1.5 text-sm font-bold text-white ' + ((ch(c) ?? 0) >= 0 ? 'bg-up' : 'bg-down')}>{pct(ch(c))}</div>
          </button>))}
        {!busy && !rows.length && !err && <div className="py-6 text-center text-gray-400 text-sm">No coin found in this list.</div>}
      </div>
      {q && <button onClick={() => onSearch(f.trim())} className="w-full mt-3 bg-card border border-gold text-gold rounded-lg py-3 font-bold">Search "{f.trim()}" on all coins</button>}
      {!q && pages < 4 && <button onClick={() => setPages(pages + 1)} className="w-full mt-3 bg-card border border-line rounded-lg py-3 text-sm">Load more coins</button>}
    </div>
  );
}

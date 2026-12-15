'use client';
import { useState, useEffect } from 'react';
import { usd, pct } from '../lib/analyze';
import { api, CG, BN, AL } from '../lib/data';
import Logo from './Logo';

const SRC = [['cg', 'Top 200'], ['bn', 'Binance'], ['al', 'Alpha']];
const SORTS = [['top', 'Top'], ['vol', 'Volume'], ['up', 'Gainers'], ['dn', 'Losers']];
const BAD = /(UP|DOWN|BULL|BEAR)USDT$/;
const STABLE = new Set(['USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'EUR', 'BUSD', 'USD1', 'XUSD', 'AEUR', 'PYUSD', 'USDE']);

const loaders = {
  async cg() {
    const pg = await Promise.all([1, 2].map((p) => api(`${CG}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=${p}&price_change_percentage=24h`)));
    return pg.flat().map((c) => ({ key: c.id, sym: c.symbol.toUpperCase(), name: c.name, img: c.image, price: c.current_price, chg: c.price_change_percentage_24h, vol: c.total_volume, tag: '#' + (c.market_cap_rank ?? '-'), pick: { term: c.id } }));
  },
  async bn() {
    const l = await api(`${BN}/ticker/24hr?type=MINI`);
    return l.filter((x) => x.symbol.endsWith('USDT') && !BAD.test(x.symbol) && !STABLE.has(x.symbol.slice(0, -4)) && +x.quoteVolume > 1e5)
      .map((x) => { const b = x.symbol.slice(0, -4); return { key: x.symbol, sym: b, name: b + '/USDT', img: `https://bin.bnbstatic.com/static/assets/logos/${b}.png`, price: +x.lastPrice, chg: (+x.lastPrice / +x.openPrice - 1) * 100, vol: +x.quoteVolume, tag: 'Spot', pick: { term: b.toLowerCase() } }; })
      .sort((a, b) => b.vol - a.vol);
  },
  async al() {
    const r = await api(`${AL}/wallet-direct/buw/wallet/cex/alpha/all/token/list`);
    return (r.data || []).filter((t) => !t.offline && +t.price > 0)
      .map((t) => ({ key: t.alphaId || t.tokenId, sym: t.symbol, name: t.name + (t.chainName ? ' · ' + t.chainName : ''), img: t.iconUrl, price: +t.price, chg: +t.percentChange24h, vol: +t.volume24h, tag: 'Alpha', pick: { alpha: t } }))
      .sort((a, b) => b.vol - a.vol);
  },
};

export default function Market({ onPick, onSearch, active }) {
  const [src, setSrc] = useState('cg');
  const [sort, setSort] = useState('top');
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [f, setF] = useState('');
  const [time, setTime] = useState(null);
  const [shown, setShown] = useState(100);

  async function load() {
    setBusy(true);
    try { setList(await loaders[src]()); setErr(''); setTime(new Date()); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useEffect(() => { setList([]); setShown(100); load(); }, [src]);
  useEffect(() => {
    if (!active) return;
    const i = setInterval(load, 60000);
    return () => clearInterval(i);
  }, [active, src]);

  const q = f.trim().toLowerCase();
  let rows = list.filter((c) => !q || c.sym.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
  if (sort === 'vol') rows = [...rows].sort((a, b) => b.vol - a.vol);
  if (sort === 'up') rows = [...rows].sort((a, b) => (b.chg ?? -1e9) - (a.chg ?? -1e9));
  if (sort === 'dn') rows = [...rows].sort((a, b) => (a.chg ?? 1e9) - (b.chg ?? 1e9));

  return (
    <div>
      <div className="flex gap-2 mb-3">
        {SRC.map(([k, t]) => (
          <button key={k} onClick={() => setSrc(k)} className={'flex-1 py-2 rounded-xl text-sm font-bold ' + (src === k ? 'bg-gold text-black' : 'bg-card border border-line text-gray-300')}>{t}</button>))}
      </div>
      <input value={f} onChange={(e) => setF(e.target.value)} placeholder="Search coins in this list"
        className="w-full bg-card border border-line rounded-lg px-3 py-3 mb-3 outline-none focus:border-gold" />
      <div className="flex gap-2 mb-2 items-center">
        {SORTS.map(([k, t]) => (
          <button key={k} onClick={() => setSort(k)} className={'px-3 py-1 rounded-full text-sm ' + (sort === k ? 'bg-gold text-black font-bold' : 'bg-card border border-line text-gray-300')}>{t}</button>))}
        <button onClick={load} className="ml-auto text-xs text-gold underline">Refresh</button>
      </div>
      <div className="text-xs text-gray-500 mb-2 flex items-center gap-1">
        <span className={'h-2 w-2 rounded-full ' + (err ? 'bg-down' : 'bg-up')} /> Live, updates every 60s{time ? ' · ' + time.toLocaleTimeString() : ''}
        {src === 'al' && ' · Binance Alpha tokens'}
      </div>
      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 mb-2 text-sm">{err}</div>}
      {busy && !list.length && <div className="flex justify-center py-16"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      <div className="bg-card border border-line rounded-lg px-3">
        {rows.slice(0, shown).map((c) => (
          <button key={c.key} onClick={() => onPick(c.pick)} className="w-full flex items-center gap-3 py-3 border-b border-line last:border-0 text-left">
            <Logo src={c.img} sym={c.sym} />
            <div className="flex-1 min-w-0">
              <div className="font-bold">{c.sym} <span className="text-gray-500 text-xs font-normal">{c.tag}</span></div>
              <div className="text-xs text-gray-400 truncate">{c.name} | Vol {usd(c.vol)}</div>
            </div>
            <div className="font-semibold text-right">{usd(c.price)}</div>
            <div className={'w-20 text-center rounded-lg py-1.5 text-sm font-bold text-white ' + ((c.chg ?? 0) >= 0 ? 'bg-up' : 'bg-down')}>{pct(c.chg)}</div>
          </button>))}
        {!busy && !rows.length && !err && <div className="py-6 text-center text-gray-400 text-sm">No coin found in this list.</div>}
      </div>
      {rows.length > shown && <button onClick={() => setShown(shown + 100)} className="w-full mt-3 bg-card border border-line rounded-lg py-3 text-sm">Show more</button>}
      {q && src !== 'al' && <button onClick={() => onSearch(f.trim())} className="w-full mt-3 bg-card border border-gold text-gold rounded-lg py-3 font-bold">Search "{f.trim()}" on all coins</button>}
    </div>
  );
}

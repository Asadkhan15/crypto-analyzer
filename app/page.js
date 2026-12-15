'use client';
import { useState, useEffect } from 'react';
import { analyze, levels, checklist, watch, usd, num, pct } from '../lib/analyze';

const API = 'https://api.coingecko.com/api/v3';
async function g(p) {
  const r = await fetch(API + p);
  if (r.status === 429) throw new Error('CoinGecko rate limit reached. Wait a minute and try again.');
  if (!r.ok) throw new Error('CoinGecko error ' + r.status);
  return r.json();
}

function Chart({ data }) {
  if (!data?.length) return <div className="h-56 grid place-items-center text-gray-500">Loading chart…</div>;
  const W = 600, H = 220, p = data.map((d) => d[1]);
  const lo = Math.min(...p), hi = Math.max(...p);
  const pts = p.map((v, i) => `${(i / (p.length - 1)) * W},${H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16)}`).join(' ');
  const c = p[p.length - 1] >= p[0] ? '#0ecb81' : '#f6465d';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-56">
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill={c} opacity="0.12" />
      <polyline points={pts} fill="none" stroke={c} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const Stat = ({ k, v, c = '' }) => (
  <div className="bg-card border border-line rounded-lg p-3">
    <div className="text-xs text-gray-400">{k}</div>
    <div className={'font-semibold mt-1 break-words ' + c}>{v}</div>
  </div>
);

export default function Home() {
  const [q, setQ] = useState('');
  const [d, setD] = useState(null);
  const [lv, setLv] = useState(null);
  const [ch, setCh] = useState({});
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('an');
  const [wl, setWl] = useState([]);
  const [wlBusy, setWlBusy] = useState(false);

  async function run(input) {
    const t = input.trim();
    if (!t) return;
    setBusy(true); setErr('');
    try {
      const m = t.match(/(?:currencies|coins)\/([a-z0-9-]+)/i);
      const term = (m ? m[1] : t).toLowerCase();
      const s = await g('/search?query=' + encodeURIComponent(term));
      const list = s.coins || [];
      if (!list.length) throw new Error(`No coin found for "${term}".`);
      const ex = list.filter((c) => c.symbol.toLowerCase() === term || c.name.toLowerCase() === term)
        .sort((a, b) => (a.market_cap_rank || 1e9) - (b.market_cap_rank || 1e9));
      const pick = list.find((c) => c.id === term) || ex[0] || list[0];
      const [coin, h] = await Promise.all([
        g(`/coins/${pick.id}?localization=false&tickers=true&community_data=true&developer_data=true`),
        g(`/coins/${pick.id}/market_chart?vs_currency=usd&days=30`),
      ]);
      setD(coin); setLv(levels(h.prices.map((x) => x[1]))); setCh({ 30: h.prices }); setDays(30);
    } catch (e) {
      setErr(e instanceof TypeError ? 'Could not reach CoinGecko. Check your internet connection.' : e.message);
    }
    setBusy(false);
  }

  async function loadWatch() {
    setWlBusy(true);
    try {
      const l = await g('/coins/markets?vs_currency=usd&order=volume_desc&per_page=100&page=1&price_change_percentage=1h,24h,7d');
      setWl(watch(l)); setErr('');
    } catch (e) { setErr(e instanceof TypeError ? 'Could not reach CoinGecko.' : e.message); }
    setWlBusy(false);
  }
  useEffect(() => { run('bitcoin'); }, []);
  useEffect(() => {
    if (tab !== 'pump') return;
    loadWatch();
    const t = setInterval(loadWatch, 120000);
    return () => clearInterval(t);
  }, [tab]);
  useEffect(() => {
    if (!d || ch[days]) return;
    g(`/coins/${d.id}/market_chart?vs_currency=usd&days=${days}`)
      .then((h) => setCh((c) => ({ ...c, [days]: h.prices })))
      .catch((e) => setErr(e.message));
  }, [days, d]);

  const a = d && analyze(d);
  const cl = d && lv && checklist(d, lv);
  const m = d?.market_data;
  const L = d?.links || {};
  const col = a ? (a.score >= 80 ? '#0ecb81' : a.score >= 50 ? '#fcd535' : '#f6465d') : '';
  const label = a ? (a.score >= 80 ? 'GOOD TO BUY' : a.score >= 50 ? 'RISKY, BUY SMALL AMOUNT ONLY' : "DON'T BUY") : '';
  const links = d ? [['Website', L.homepage?.[0]], ['Twitter', L.twitter_screen_name && 'https://twitter.com/' + L.twitter_screen_name],
    ['Telegram', L.telegram_channel_identifier && 'https://t.me/' + L.telegram_channel_identifier], ['GitHub', L.repos_url?.github?.[0]]].filter((x) => x[1]) : [];
  const chg = (n) => (n >= 0 ? 'text-up' : 'text-down');

  return (
    <main className="max-w-3xl mx-auto px-4 py-5">
      <h1 className="text-xl font-bold text-gold mb-3">Crypto Coin Analyzer</h1>
      <div className="flex gap-2 mb-4">
        {[['an', 'Analyze'], ['pump', 'Pump Watch']].map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={'px-4 py-2 rounded-lg text-sm font-bold ' + (tab === k ? 'bg-gold text-black' : 'bg-card border border-line text-gray-300')}>{t}</button>))}
      </div>
      {tab === 'pump' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between"><div className="font-bold">Top 10 Momentum Coins (live)</div><button onClick={loadWatch} className="text-sm text-gold underline">Refresh</button></div>
          <div className="text-xs text-gray-400 bg-card border border-line rounded p-2">This is a momentum screen of high-volume coins, not a prediction. Any coin here can still fall. Never chase a pump or invest money you cannot lose. Tap a coin to run the full analysis.</div>
          {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3">{err}</div>}
          {wlBusy && !wl.length && <div className="flex justify-center py-12"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
          {wl.map((c, i) => (
            <button key={c.id} onClick={() => { setQ(c.id); setTab('an'); run(c.id); }} className="w-full text-left bg-card border border-line rounded-lg p-3">
              <div className="flex items-center gap-3">
                <span className="text-gray-500 w-5">{i + 1}</span>
                <img src={c.image} alt="" className="h-8 w-8 rounded-full" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{c.symbol.toUpperCase()} <span className="text-gray-400 text-xs">{usd(c.current_price)}</span></div>
                  <div className="text-xs text-gray-400">1h <span className={chg(c.h1)}>{pct(c.h1)}</span> · 24h <span className={chg(c.h24)}>{pct(c.h24)}</span> · Vol/MC {(c.r * 100).toFixed(0)}%</div>
                </div>
                <div className="text-right"><div className="text-xl font-bold text-gold">{c.s}</div><div className="text-[10px] text-gray-500">score</div></div>
              </div>
              <div className="flex flex-wrap gap-1 mt-2">{c.why.map((w) => <span key={w} className="text-[11px] bg-line rounded px-2 py-0.5">{w}</span>)}</div>
            </button>))}
        </div>)}
      <div className={tab === 'an' ? '' : 'hidden'}>
      <form onSubmit={(e) => { e.preventDefault(); run(q); }} className="flex gap-2 mb-5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bitcoin, ETH, STRN or paste a CoinMarketCap / CoinGecko link"
          className="flex-1 min-w-0 bg-card border border-line rounded-lg px-3 py-3 outline-none focus:border-gold" />
        <button className="bg-gold text-black font-bold rounded-lg px-5">Analyze</button>
      </form>

      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 mb-4">{err}</div>}
      {busy && <div className="flex justify-center py-16"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}

      {d && !busy && (<div className="space-y-4">
        <div className="bg-card border border-line rounded-lg p-4 flex items-center gap-3">
          <img src={d.image?.small} alt="" className="h-12 w-12 rounded-full" />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-lg truncate">{d.name} <span className="text-gray-400 text-sm">{d.symbol.toUpperCase()}</span></div>
            <div className="text-xs text-gray-400">Rank #{d.market_cap_rank ?? 'N/A'}</div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold">{usd(m.current_price.usd)}</div>
            <div className={chg(m.price_change_percentage_24h)}>{pct(m.price_change_percentage_24h)}</div>
          </div>
        </div>

        <div className="rounded-lg p-4 border-2" style={{ borderColor: col, background: col + '14' }}>
          <div className="flex items-baseline justify-between">
            <div className="text-4xl font-bold" style={{ color: col }}>{a.score}<span className="text-lg">/100</span></div>
            <div className="font-bold text-right" style={{ color: col }}>{label}</div>
          </div>
          {a.fdvRisk && <div className="mt-3 bg-down/15 border border-down text-down rounded p-2 text-sm font-semibold">HIGH RISK: FDV is more than 3x market cap. More supply will come, price can dump.</div>}
          <div className="mt-3 space-y-1 text-sm">
            {a.items.map((i) => (
              <div key={i.label} className="flex justify-between gap-3">
                <span>{i.label} <span className="text-gray-400">({i.note})</span></span>
                <span className={i.pts > 0 ? 'text-up' : i.pts < 0 ? 'text-down' : 'text-gray-400'}>{i.pts > 0 ? '+' : ''}{i.pts}</span>
              </div>))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <Stat k="Market Cap" v={usd(m.market_cap.usd)} />
          <Stat k="24h Volume" v={usd(m.total_volume.usd)} />
          <Stat k="FDV" v={usd(m.fully_diluted_valuation?.usd)} />
          <Stat k="Circulating Supply" v={num(m.circulating_supply)} />
          <Stat k="Total Supply" v={num(m.total_supply)} />
          <Stat k="Max Supply" v={m.max_supply ? num(m.max_supply) : 'No limit'} />
          <Stat k="All Time High" v={usd(m.ath.usd)} c="text-up" />
          <Stat k="All Time Low" v={usd(m.atl.usd)} c="text-down" />
          <Stat k="Change 7d / 30d" v={pct(m.price_change_percentage_7d) + ' / ' + pct(m.price_change_percentage_30d)} />
        </div>

        <div className="bg-card border border-line rounded-lg p-4">
          <div className="flex gap-2 mb-2">
            {[[1, '24h'], [7, '7d'], [30, '30d']].map(([n, t]) => (
              <button key={n} onClick={() => setDays(n)} className={'px-3 py-1 rounded text-sm ' + (days === n ? 'bg-gold text-black font-bold' : 'bg-line text-gray-300')}>{t}</button>))}
          </div>
          <Chart data={ch[days]} />
        </div>

        <div className="bg-card border border-line rounded-lg p-4">
          <div className="font-bold mb-3">Support / Resistance (1H data, last 30 days)</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <div className="col-span-2 flex justify-between"><span className="text-gray-400">Current Price</span><b>{usd(lv.cur)}</b></div>
            {lv.R.map((v, i) => <div key={'r' + i} className="flex justify-between"><span className="text-down">Resistance {i + 1}</span><b>{usd(v)}</b></div>)}
            {lv.S.map((v, i) => <div key={'s' + i} className="flex justify-between"><span className="text-up">Support {i + 1}</span><b>{usd(v)}</b></div>)}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4 text-center text-sm">
            <div className="bg-bg rounded p-2"><div className="text-gray-400 text-xs">Best Entry</div><b className="text-up">{usd(lv.entry)}</b></div>
            <div className="bg-bg rounded p-2"><div className="text-gray-400 text-xs">Stoploss</div><b className="text-down">{usd(lv.stop)}</b></div>
            <div className="bg-bg rounded p-2"><div className="text-gray-400 text-xs">Target</div><b className="text-gold">{usd(lv.target)}</b></div>
          </div>
          <div className="text-xs text-gray-500 mt-3">Entry = nearest support, stoploss = 5% below it, target = nearest resistance. Levels come from price highs and lows, not a forecast.</div>
        </div>

        <div className="bg-card border border-line rounded-lg p-4">
          <div className="font-bold mb-1">What is it used for?</div>
          {d.categories?.length > 0 && <div className="flex flex-wrap gap-1 mb-2">{d.categories.filter(Boolean).slice(0, 6).map((c) => <span key={c} className="text-xs bg-line rounded px-2 py-0.5">{c}</span>)}</div>}
          <p className="text-sm text-gray-300 leading-relaxed">{a.desc ? a.desc.slice(0, 700) + (a.desc.length > 700 ? '…' : '') : 'No description available.'}</p>
          {links.length > 0 && <div className="flex flex-wrap gap-4 mt-3 text-sm">{links.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer" className="text-gold underline">{n}</a>)}</div>}
        </div>

        <div className="bg-card border border-line rounded-lg p-4">
          <div className="font-bold mb-3">Buy Checklist</div>
          <div className="space-y-2 text-sm">
            {cl.auto.map((i) => (
              <div key={i.label} className="flex items-start gap-2">
                <span className={'mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ' + (i.status === 'good' ? 'bg-up' : i.status === 'warn' ? 'bg-gold' : 'bg-down')} />
                <div><b>{i.label}:</b> <span className="text-gray-400">{i.note}</span></div>
              </div>))}
          </div>
          <div className="font-bold mt-4 mb-2">Check yourself</div>
          <div className="space-y-1 text-sm">
            {cl.manual.map(([n, u, t]) => (<div key={n}>• {n}: {u ? <a href={u} target="_blank" rel="noopener noreferrer" className="text-gold underline">{t}</a> : <span className="text-gray-400">{t}</span>}</div>))}
          </div>
        </div>
        <div className="bg-card border border-line rounded-lg p-4">
          <div className="font-bold mb-3">Math Breakdown</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
            {cl.math.map(([k, v]) => (<div key={k} className="flex justify-between gap-3"><span className="text-gray-400">{k}</span><b className="text-right">{v}</b></div>))}
          </div>
        </div>
        <p className="text-xs text-gray-500">Not financial advice. This score is a rule-based screen using public data and cannot predict prices. Crypto is highly volatile.</p>
      </div>)}
      </div>
      <footer className="text-center text-xs text-gray-500 mt-8">Data Source: CoinGecko Live API</footer>
    </main>
  );
}

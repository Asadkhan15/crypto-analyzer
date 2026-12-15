'use client';
import { useState, useEffect } from 'react';
import SR from './SR';
import Pump from './Pump';
import News from './News';
import Tracker from './Tracker';
import { api, CG, getCandles, alphaToCoin } from '../lib/data';
import Market from './Market';
import Logo from './Logo';
import { analyze, levels, checklist, watch, usd, num, pct } from '../lib/analyze';

const g = (p) => api(CG + p);

function Chart({ data }) {
  if (!data) return <div className="h-56 grid place-items-center text-gray-500">Loading chart…</div>;
  if (data.length < 2) return <div className="h-56 grid place-items-center text-gray-500">Chart not available</div>;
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

function Ring({ score, color }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg width="92" height="92" viewBox="0 0 88 88">
      <circle cx="44" cy="44" r={r} stroke="#2b3139" strokeWidth="8" fill="none" />
      <circle cx="44" cy="44" r={r} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} transform="rotate(-90 44 44)" />
      <text x="44" y="51" textAnchor="middle" fontSize="24" fontWeight="700" fill={color}>{score}</text>
    </svg>
  );
}

export default function Home() {
  const [q, setQ] = useState('');
  const [d, setD] = useState(null);
  const [lv, setLv] = useState(null);
  const [ch, setCh] = useState({});
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('mk');
  const [sr, setSr] = useState(null);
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
      const coin = await g(`/coins/${pick.id}?localization=false&tickers=true&community_data=false&developer_data=false`);
      await show(coin);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  }

  async function show(coin) {
    const gh = (coin.links?.repos_url?.github || []).filter(Boolean).slice(0, 2);
    const [c, ghs] = await Promise.all([
      getCandles(coin, 'c30').catch(() => []),
      Promise.all(gh.map((u) => { const m = u.match(/github\.com\/([^/]+)\/([^/?#]+)/); return m ? api(`https://api.github.com/repos/${m[1]}/${m[2]}`, 1).catch(() => null) : null; })),
    ]);
    const best = ghs.filter(Boolean).sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))[0];
    if (best) coin.gh = { pushed: best.pushed_at, stars: best.stargazers_count, repo: best.full_name };
    const px = coin.market_data.current_price.usd;
    setD(coin); setCh({ 30: c.map((x) => [x.t, x.c]) }); setDays(30); setSr(null);
    setLv(c.length > 30 ? levels(c.map((x) => x.c)) : { cur: px, S: [], R: [], pos: 0.5, entry: null, stop: null, target: null });
  }
  async function runAlpha(t) {
    setBusy(true); setErr('');
    try { await show(alphaToCoin(t)); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useEffect(() => {
    if (!d || ch[days]) return;
    getCandles(d, 'c' + days)
      .then((c) => setCh((o) => ({ ...o, [days]: c.map((k) => [k.t, k.c]) })))
      .catch(() => setCh((o) => ({ ...o, [days]: [] })));
  }, [days, d]);

  const a = d && analyze(d);
  const ov = sr && sr.entry && sr.target ? { entry: sr.entry, stop: sr.stop, target: sr.target } : {};
  const cl = d && lv && checklist(d, { ...lv, ...ov });
  const m = d?.market_data;
  const L = d?.links || {};
  const col = a ? (a.score >= 80 ? '#0ecb81' : a.score >= 50 ? '#fcd535' : '#f6465d') : '';
  const label = a ? (a.score >= 80 ? 'GOOD TO BUY' : a.score >= 50 ? 'RISKY, BUY SMALL AMOUNT ONLY' : "DON'T BUY") : '';
  const links = d ? [['Website', L.homepage?.[0]], ['Twitter', L.twitter_screen_name && 'https://twitter.com/' + L.twitter_screen_name],
    ['Telegram', L.telegram_channel_identifier && 'https://t.me/' + L.telegram_channel_identifier], ['GitHub', L.repos_url?.github?.[0]]].filter((x) => x[1]) : [];
  const chg = (n) => (n >= 0 ? 'text-up' : 'text-down');

  return (
    <main className="max-w-3xl mx-auto px-4 pt-5 pb-28">
      <div className="flex items-center justify-between mb-4"><h1 className="text-2xl font-extrabold title">₿ Coin Analyzer</h1><span className="flex items-center gap-1 text-xs text-up bg-up/10 border border-up/30 rounded-full px-2 py-1"><span className="h-1.5 w-1.5 rounded-full bg-up animate-pulse" />LIVE</span></div>

      <div className={tab === 'mk' ? '' : 'hidden'}>
        <Market active={tab === 'mk'} onPick={(p) => { setTab('an'); if (p.alpha) runAlpha(p.alpha); else { setQ(p.term); run(p.term); } }} onSearch={(s) => { setQ(s); setTab('an'); run(s); }} />
      </div>
      <div className={tab === 'pump' ? '' : 'hidden'}><Pump active={tab === 'pump'} onOpen={(p) => { setTab('an'); setQ(p.term); run(p.term); }} /></div>
      <div className={tab === 'news' ? '' : 'hidden'}><News active={tab === 'news'} /></div>
      <div className={tab === 'trk' ? '' : 'hidden'}><Tracker active={tab === 'trk'} /></div>
      <div className={tab === 'an' ? '' : 'hidden'}>
      <form onSubmit={(e) => { e.preventDefault(); run(q); }} className="flex gap-2 mb-5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bitcoin, ETH, STRN or paste a CoinMarketCap / CoinGecko link"
          className="flex-1 min-w-0 bg-card border border-line rounded-lg px-3 py-3 outline-none focus:border-gold" />
        <button className="bg-gold text-black font-bold rounded-lg px-5">Analyze</button>
      </form>

      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 mb-4">{err}</div>}
      {busy && <div className="flex justify-center py-16"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}

      {!d && !busy && !err && <div className="text-gray-400 text-sm">Pick a coin from the Market tab, or search above.</div>}
      {d && !busy && (<div className="space-y-4">
        <button onClick={() => setTab('mk')} className="text-sm text-gold">← Back to Market</button>
        <div className="bg-card border border-line rounded-lg p-4 flex items-center gap-3">
          <Logo src={d.image?.small} sym={d.symbol} size="h-12 w-12" />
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
          <div className="flex items-center justify-between">
            <Ring score={a.score} color={col} />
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

        <SR coin={d} price={m.current_price.usd} onLevels={setSr} />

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
                <span className={'mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ' + (i.status === 'good' ? 'bg-up' : i.status === 'warn' ? 'bg-gold' : i.status === 'info' ? 'bg-gray-500' : 'bg-down')} />
                <div><b>{i.label}:</b> {i.href ? <a href={i.href} target="_blank" rel="noopener noreferrer" className="text-gold underline">{i.note}</a> : <span className="text-gray-400">{i.note}</span>}</div>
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
      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-line bg-bg/90 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-3xl mx-auto flex">
          {[['mk', '📊', 'Market'], ['an', '🔍', 'Analyze'], ['pump', '🚀', 'Pump'], ['news', '📰', 'News'], ['trk', '🎯', 'Tracker']].map(([k, i, n]) => (
            <button key={k} onClick={() => setTab(k)} className={'flex-1 py-2.5 flex flex-col items-center text-xs ' + (tab === k ? 'text-gold font-bold' : 'text-gray-400')}><span className="text-lg">{i}</span>{n}</button>))}
        </div>
      </nav>
    </main>
  );
}

'use client';
import { useState, useEffect } from 'react';
import { api } from '../lib/data';

const FEED = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
const num = (s) => { const v = parseFloat(String(s || '').replace(/[^\d.\-]/g, '')); return isNaN(v) ? null : v; };
const eta = (ms) => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h >= 24 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : h > 0 ? h + 'h ' + (m % 60) + 'm' : m + 'm'; };
const TONE = { Bullish: 'text-up', Bearish: 'text-down', Neutral: 'text-gold' };

// Rule-based scenario for BTC from forecast vs previous. A guide, not a guarantee.
function predict(e) {
  const t = e.title, f = num(e.forecast), p = num(e.previous), up = f != null && p != null ? (f > p ? 1 : f < p ? -1 : 0) : null;
  let bias = 'Neutral', conf = 'Low', why = 'No clear forecast change, so expect a volatile reaction rather than a clear direction.', hi, lo;
  const pick = (hot, cool, c, wHot, wCool) => { if (up === 1) { bias = hot; conf = c; why = wHot; } else if (up === -1) { bias = cool; conf = c; why = wCool; } };
  if (/CPI|PPI|PCE|Inflation/i.test(t)) {
    hi = 'Inflation HIGHER than forecast: Fed stays tight, BTC usually drops.'; lo = 'Inflation LOWER than forecast: rate cuts get closer, BTC usually rises.';
    pick('Bearish', 'Bullish', 'Medium', `Forecast ${e.forecast} is above previous ${e.previous}: hotter inflation is expected.`, `Forecast ${e.forecast} is below previous ${e.previous}: cooler inflation is expected.`);
  } else if (/FOMC|Federal Funds|Interest Rate|Rate Statement|Press Conference/i.test(t)) {
    hi = 'More hawkish than expected (higher rates or tough tone): BTC usually drops.'; lo = 'More dovish than expected (cut or soft tone): BTC usually rises.';
    pick('Bearish', 'Bullish', 'Medium', 'A rate increase is expected.', 'A rate cut is expected.');
    if (up === 0) why = 'A hold is expected. The statement and press conference tone decide the move, and the biggest swings often come during the press conference.';
  } else if (/Non-Farm|NFP|Employment Change|ADP/i.test(t)) {
    hi = 'Jobs STRONGER than forecast: rates stay high, BTC mild drop (recession fear can flip it).'; lo = 'Jobs WEAKER than forecast: cut hopes rise, BTC mild rise.';
    pick('Bearish', 'Bullish', 'Low', 'A stronger job market is expected, which keeps rates high.', 'A weaker job market is expected, which supports rate cuts.');
  } else if (/Unemployment|Jobless/i.test(t)) {
    hi = 'Unemployment HIGHER than forecast: cuts more likely, BTC mild rise.'; lo = 'Unemployment LOWER than forecast: rates stay high, BTC mild drop.';
    pick('Bullish', 'Bearish', 'Low', 'Higher unemployment is expected, which supports rate cuts.', 'Lower unemployment is expected, which keeps rates high.');
  } else if (/GDP|Retail|ISM|PMI|Confidence|Durable/i.test(t)) {
    hi = 'Data STRONGER than forecast: mild pressure on BTC.'; lo = 'Data WEAKER than forecast: mild support for BTC.';
    pick('Bearish', 'Bullish', 'Low', 'Stronger growth is expected, which keeps rates high.', 'Weaker growth is expected, which supports rate cuts.');
  } else { hi = 'Hawkish tone: BTC usually drops.'; lo = 'Dovish tone: BTC usually rises.'; why = 'No simple rule for this event. Expect sudden moves when it is released.'; }
  return { bias, conf, why, hi, lo };
}

export default function News({ active }) {
  const [ev, setEv] = useState(null);
  const [err, setErr] = useState('');
  const [hi, setHi] = useState(true);
  const [open, setOpen] = useState(null);
  const [now, setNow] = useState(Date.now());
  const load = () => { setErr(''); api(FEED, 2).then(setEv).catch((e) => setErr('News feed is unavailable right now (' + e.message + '). Try again in a few minutes.')); };
  useEffect(() => { if (active && !ev) load(); }, [active]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);

  const list = (ev || []).filter((e) => e.country === 'USD' && (hi ? e.impact === 'High' : e.impact === 'High' || e.impact === 'Medium'))
    .map((e) => ({ ...e, ts: new Date(e.date).getTime() })).sort((a, b) => a.ts - b.ts);
  const next = list.find((e) => e.ts > now);
  const days = [...new Set(list.map((e) => new Date(e.ts).toDateString()))];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><div className="font-bold">News calendar (USD)</div><button onClick={load} className="text-sm text-gold underline">Refresh</button></div>
      <div className="flex gap-2">
        {[[true, 'High impact'], [false, 'High + Medium']].map(([k, t]) => (
          <button key={t} onClick={() => setHi(k)} className={'px-3 py-1 rounded-full text-sm ' + (hi === k ? 'bg-gold text-black font-bold' : 'bg-card border border-line text-gray-300')}>{t}</button>))}
      </div>
      {next && <div className="bg-card border border-gold rounded-lg p-3 text-sm"><b className="text-gold">Next:</b> {next.title} in <b>{eta(next.ts - now)}</b>. Before it: avoid fresh big trades, cut leverage, keep stops wider.</div>}
      {err && <div className="bg-down/10 border border-down text-down rounded-lg p-3 text-sm">{err}</div>}
      {!ev && !err && <div className="flex justify-center py-12"><div className="h-10 w-10 border-4 border-line border-t-gold rounded-full animate-spin" /></div>}
      {ev && !list.length && <div className="text-gray-400 text-sm text-center py-6">No events this week for this filter.</div>}
      {days.map((day) => (
        <div key={day}>
          <div className="text-xs text-gray-400 mb-1">{day} (your local time)</div>
          <div className="space-y-2">
            {list.filter((e) => new Date(e.ts).toDateString() === day).map((e, i) => {
              const p = predict(e), past = e.ts < now, k = e.ts + e.title;
              return (
                <div key={k + i} onClick={() => setOpen(open === k ? null : k)} className={'bg-card border border-line rounded-lg p-3 cursor-pointer ' + (past ? 'opacity-60' : '')}>
                  <div className="flex items-center gap-2">
                    <div className="text-sm w-14 shrink-0">{new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    <div className="flex-1 min-w-0"><div className="font-semibold text-sm">{e.title}</div><div className="text-xs text-gray-400">Forecast {e.forecast || '-'} · Previous {e.previous || '-'}</div></div>
                    <div className="text-right"><div className={'text-xs font-bold ' + (e.impact === 'High' ? 'text-down' : 'text-gold')}>{e.impact}</div><div className="text-[11px] text-gray-500">{past ? 'Released' : 'in ' + eta(e.ts - now)}</div></div>
                  </div>
                  {open === k && (
                    <div className="mt-3 pt-3 border-t border-line text-sm space-y-1">
                      <div>BTC bias: <b className={TONE[p.bias]}>{p.bias}</b> <span className="text-gray-400">(confidence {p.conf})</span></div>
                      <div className="text-gray-300">{p.why}</div>
                      <div className="text-up">If actual is better for BTC than forecast: {p.lo}</div>
                      <div className="text-down">If actual is worse: {p.hi}</div>
                      <div className="text-xs text-gray-400">Plan: before the news cut leverage and avoid new entries 30 minutes earlier. After the number, wait for the first 5-15 minute candle to close and trade the reaction, not the guess.</div>
                    </div>)}
                </div>);
            })}
          </div>
        </div>))}
      <div className="text-xs text-gray-500">Source: Forex Factory's public weekly feed (unofficial). The bias is a scenario from forecast vs previous. The real move depends on the actual number vs forecast, and markets often swing both ways within minutes. Not financial advice.</div>
    </div>
  );
}

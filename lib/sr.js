export const TABS = {
  '1H': { title: '1H - For Today / Intraday Trading', days: 9, step: 1, n: 200, note: 'last 200 1H candles (8 days)' },
  '4H': { title: '4H - For 2-3 Days Swing Trading', days: 35, step: 4, n: 200, note: 'last 200 4H candles (33 days)',
    sections: [['Recent - Last 3-4 Days Levels', 24], ['Old - Last 30 Days Levels', 180]] },
  '1D': { title: '1D - For 1-2 Weeks Spot Buying', days: 200, step: 24, n: 200, note: 'last 200 1D candles (200 days)',
    sections: [['Recent - Last 7 Days Levels', 7], ['Old - Last 30 Days Levels', 30]] },
  '1W': { title: '1W - For Long Term Holding', days: 365, step: 168, n: 100, note: '100 1W candles (about 2 years)' },
};

// CoinGecko gives price points, so candles are built by grouping points into time buckets
export function buildCandles(prices, stepH) {
  const ms = stepH * 36e5, m = new Map();
  for (const [t, p] of prices) {
    const k = Math.floor(t / ms), c = m.get(k);
    if (c) { c.h = Math.max(c.h, p); c.l = Math.min(c.l, p); c.c = p; } else m.set(k, { t, h: p, l: p, c: p });
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
}

export function srLevels(c, cur) {
  const n = c.length, k = n <= 10 ? 1 : n <= 60 ? 2 : 3, pts = [];
  for (let i = k; i < n - k; i++) {
    const w = c.slice(i - k, i + k + 1);
    if (c[i].h >= Math.max(...w.map((x) => x.h))) pts.push(c[i].h);
    if (c[i].l <= Math.min(...w.map((x) => x.l))) pts.push(c[i].l);
  }
  pts.sort((a, b) => a - b);
  const cl = [];
  for (const v of pts) {
    const l = cl[cl.length - 1];
    if (l && (v - l.avg) / l.avg <= 0.01) { l.sum += v; l.n++; l.avg = l.sum / l.n; } else cl.push({ sum: v, n: 1, avg: v });
  }
  const zones = cl.map((z) => {
    const p = z.avg, t = c.filter((x) => x.l <= p * 1.005 && x.h >= p * 0.995).length;
    const big = n >= 100 ? [6, 3] : [4, 2];
    return { p, t, str: t >= big[0] ? 'Strong' : t >= big[1] ? 'Medium' : 'Weak' };
  });
  const S = zones.filter((z) => z.p < cur * 0.999).sort((a, b) => b.p - a.p).slice(0, 3);
  const R = zones.filter((z) => z.p > cur * 1.001).sort((a, b) => a.p - b.p).slice(0, 3);
  return plan(S, R);
}

export function plan(S, R) {
  const entry = S[0]?.p, stop = entry && entry * 0.98, target = R[0]?.p;
  return { S, R, entry, stop, target, rr: entry && target && entry > stop ? (target - entry) / (entry - stop) : null };
}

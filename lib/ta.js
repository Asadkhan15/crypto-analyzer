export const emaS = (a, n) => { const k = 2 / (n + 1); let e = a[0]; return a.map((v, i) => (i ? (e = v * k + e * (1 - k)) : e)); };
export function rsiS(a, n = 14) {
  const o = [50]; let g = 0, l = 0;
  for (let i = 1; i < a.length; i++) {
    const d = a[i] - a[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; }
    o.push(i < n ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l));
  }
  return o;
}
// Simple trend/bias read from EMA20, EMA50 and RSI, with the reasons spelled out
export function view(c, price) {
  const cl = c.map((x) => x.c), e20 = emaS(cl, 20).at(-1), e50 = emaS(cl, 50).at(-1), r = rsiS(cl).at(-1), why = [];
  let s = 0;
  if (price > e50) { s++; why.push('Price is above EMA50, so the trend side is up'); } else { s--; why.push('Price is below EMA50, so the trend side is down'); }
  if (e20 > e50) { s++; why.push('EMA20 is above EMA50, short-term momentum is up'); } else { s--; why.push('EMA20 is below EMA50, short-term momentum is down'); }
  if (r < 30) { s++; why.push('RSI ' + r.toFixed(0) + ': oversold, a bounce is possible'); }
  else if (r > 70) { s--; why.push('RSI ' + r.toFixed(0) + ': overbought, a pullback is possible'); }
  else why.push('RSI ' + r.toFixed(0) + ': neutral zone');
  return { bias: s >= 2 ? 'Bullish' : s <= -2 ? 'Bearish' : 'Neutral', why, rsi: r };
}

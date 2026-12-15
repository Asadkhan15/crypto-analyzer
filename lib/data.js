import { buildCandles } from './sr';

export const CG = 'https://api.coingecko.com/api/v3';
export const BN = 'https://data-api.binance.vision/api/v3';
export const AL = 'https://www.binance.com/bapi/defi/v1/public';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(u, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch('/api/proxy?u=' + encodeURIComponent(u));
      if (r.ok) return await r.json();
      last = new Error(r.status === 429 ? 'Data source is busy right now. Wait a minute and tap Refresh.' : 'Data source error ' + r.status);
      last.status = r.status;
      if (r.status !== 429 && r.status < 500) break;
    } catch (e) { last = new Error('No internet, or the app server is not reachable.'); }
    if (i < tries - 1) await sleep(2500 * (i + 1));
  }
  throw last;
}

// ---- timeframes: any value like 15m, 90m, 7h, 3d, 2w
const STD = [[1, '1m'], [3, '3m'], [5, '5m'], [15, '15m'], [30, '30m'], [60, '1h'], [120, '2h'], [240, '4h'], [360, '6h'], [480, '8h'], [720, '12h'], [1440, '1d'], [4320, '3d'], [10080, '1w']];
export function tfMin(s) {
  const m = /^(\d+)\s*([mhdw])$/i.exec(String(s).trim());
  return m ? +m[1] * { m: 1, h: 60, d: 1440, w: 10080 }[m[2].toLowerCase()] : null;
}
export function tfLabel(min) {
  if (min % 10080 === 0) return min / 10080 + 'w';
  if (min % 1440 === 0) return min / 1440 + 'd';
  if (min % 60 === 0) return min / 60 + 'h';
  return min + 'm';
}
const CH = { c1: [15, 96], c7: [60, 168], c30: [240, 180] };
const norm = (a) => (Array.isArray(a) ? a : a?.data || []).map((k) => ({ t: +k[0], h: +k[2], l: +k[3], c: +k[4] })).filter((x) => x.c > 0);

// Real candles from Binance (spot or Alpha) for any timeframe; falls back to CoinGecko price points
export async function getCandles(d, key, nn) {
  let min, n;
  if (CH[key]) [min, n] = CH[key];
  else { min = tfMin(key); if (!min) throw new Error('Bad timeframe'); n = nn || (min >= 10080 ? 100 : 200); }
  const cur = d.market_data.current_price.usd;
  const ok = (c) => c.length >= 10 && (!cur || Math.abs(c[c.length - 1].c / cur - 1) < 0.3);
  try {
    const base = STD.find((x) => x[0] === min) || [...STD].reverse().find((x) => x[0] < min && min % x[0] === 0);
    const ratio = min / base[0], N = Math.min(n, Math.floor(1000 / ratio));
    const q = `interval=${base[1]}&limit=${N * ratio}`;
    let c = norm(await api(d.alpha ? `${AL}/alpha-trade/klines?symbol=${d.alphaRaw.alphaId}USDT&${q}` : `${BN}/klines?symbol=${d.symbol.toUpperCase()}USDT&${q}`, 2));
    if (ratio > 1) {
      const g = new Map();
      for (const k of c) { const b = Math.floor(k.t / (min * 6e4)), x = g.get(b); if (x) { x.h = Math.max(x.h, k.h); x.l = Math.min(x.l, k.l); x.c = k.c; } else g.set(b, { t: k.t, h: k.h, l: k.l, c: k.c }); }
      c = [...g.values()];
    }
    if (ok(c)) return c;
  } catch (e) {}
  if (d.alpha) throw new Error('No candle data for this Alpha coin.');
  const days = Math.min(365, Math.max(1, Math.ceil((Math.min(n, 200) * min) / 1440)));
  const p = (await api(`${CG}/coins/${d.id}/market_chart?vs_currency=usd&days=${days}`)).prices;
  return buildCandles(p, min / 60).slice(-n);
}

const CHAIN = { BSC: 'binance-smart-chain', Base: 'base', Solana: 'solana', Ethereum: 'ethereum', Polygon: 'polygon-pos', Arbitrum: 'arbitrum-one', Avalanche: 'avalanche' };
export function alphaToCoin(t) {
  const n = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
  return {
    alpha: true, alphaRaw: t, id: t.alphaId, name: t.name, symbol: t.symbol, image: { small: t.iconUrl }, market_cap_rank: null,
    categories: [(t.chainName || 'Chain') + ' · Binance Alpha'], description: { en: '' }, links: { homepage: [], repos_url: { github: [] } },
    platforms: t.contractAddress ? { [CHAIN[t.chainName] || t.chainName]: t.contractAddress } : {}, tickers: [{ market: { name: 'Binance Alpha' } }], developer_data: {}, community_data: {},
    market_data: {
      current_price: { usd: n(t.price) }, market_cap: { usd: n(t.marketCap) }, total_volume: { usd: n(t.volume24h) }, fully_diluted_valuation: { usd: n(t.fdv) },
      circulating_supply: n(t.circulatingSupply), total_supply: n(t.totalSupply), max_supply: null, price_change_percentage_24h: n(t.percentChange24h),
      price_change_percentage_7d: null, price_change_percentage_30d: null, ath: { usd: null }, atl: { usd: null }, ath_change_percentage: {},
    },
  };
}

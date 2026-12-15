export const usd = (n) => {
  if (n == null) return 'N/A';
  const a = Math.abs(n);
  if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  return '$' + n.toLocaleString(undefined, { maximumFractionDigits: a < 1 ? 6 : 2 });
};
export const num = (n) => {
  if (n == null) return 'N/A';
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  return n.toLocaleString();
};
export const pct = (n) => (n == null ? 'N/A' : (n > 0 ? '+' : '') + n.toFixed(2) + '%');

const USE = /defi|decentralized finance|\bai\b|artificial intelligence|payment|gaming|game|layer 1|layer 2|smart contract|oracle|storage|infrastructure|stablecoin|exchange|dex|real world assets|depin|privacy|store of value|blockchain platform/i;

export function analyze(d) {
  const m = d.market_data, mc = m.market_cap?.usd || 0, vol = m.total_volume?.usd || 0, fdv = m.fully_diluted_valuation?.usd || 0;
  const items = [];
  const mcPts = mc > 1e9 ? 20 : mc >= 1e8 ? 10 : mc >= 1e7 ? 5 : 0;
  items.push({ label: 'Market cap', pts: mcPts, note: usd(mc) });
  const r = mc ? vol / mc : 0;
  const vPts = r > 0.1 ? 20 : r >= 0.05 ? 10 : r >= 0.01 ? 5 : 0;
  items.push({ label: 'Volume vs market cap', pts: vPts, note: (r * 100).toFixed(1) + '%' });
  const cats = (d.categories || []).filter(Boolean);
  const desc = (d.description?.en || '').replace(/<[^>]+>/g, '');
  const isMeme = cats.some((c) => /meme/i.test(c));
  const useful = cats.filter((c) => !/meme/i.test(c)).some((c) => USE.test(c)) || (!isMeme && USE.test(desc.slice(0, 600)));
  items.push({ label: 'Real-world use', pts: useful ? 20 : 0, note: useful ? cats.slice(0, 2).join(', ') || 'Detected in description' : isMeme ? 'Meme coin, no clear use' : 'No clear use found' });
  const dv0 = d.developer_data?.commit_count_4_weeks || 0;
  const ghDays = d.gh ? Math.floor((Date.now() - new Date(d.gh.pushed)) / 864e5) : null;
  const active = ghDays != null ? ghDays <= 30 : dv0 > 0;
  items.push({ label: 'Team active (GitHub, 30 days)', pts: active ? 20 : 0, note: ghDays != null ? 'Last GitHub update ' + ghDays + ' days ago' : dv0 ? dv0 + ' commits' : 'No GitHub data found' });
  const fdvRisk = fdv > 0 && mc > 0 && fdv > 3 * mc;
  items.push({ label: 'FDV risk', pts: fdvRisk ? -20 : 0, note: fdv ? (fdv / mc).toFixed(1) + 'x market cap' : 'FDV not available' });
  const score = Math.max(0, Math.min(100, items.reduce((s, i) => s + i.pts, 0)));
  return { score, items, fdvRisk, desc };
}

export function levels(prices) {
  const cur = prices[prices.length - 1], w = 12, ex = [];
  for (let i = w; i < prices.length - w; i++) {
    const s = prices.slice(i - w, i + w + 1), v = prices[i];
    if (v === Math.max(...s) || v === Math.min(...s)) ex.push(v);
  }
  ex.sort((a, b) => a - b);
  const cl = [];
  for (const v of ex) {
    const l = cl[cl.length - 1];
    if (l && (v - l.avg) / l.avg < 0.015) { l.sum += v; l.n++; l.avg = l.sum / l.n; } else cl.push({ sum: v, n: 1, avg: v });
  }
  const sorted = [...prices].sort((a, b) => a - b), q = (f) => sorted[Math.floor(f * (sorted.length - 1))];
  const sup = cl.map((c) => c.avg).filter((v) => v < cur * 0.995);
  const res = cl.map((c) => c.avg).filter((v) => v > cur * 1.005);
  [q(0.2), q(0.1), q(0)].forEach((v) => { if (sup.length < 3 && v < cur * 0.995 && !sup.includes(v)) sup.push(v); });
  [q(0.8), q(0.9), q(1)].forEach((v) => { if (res.length < 3 && v > cur * 1.005 && !res.includes(v)) res.push(v); });
  const S = sup.sort((a, b) => b - a).slice(0, 3), R = res.sort((a, b) => a - b).slice(0, 3);
  while (S.length < 3) S.push((S[S.length - 1] || cur) * 0.97);
  while (R.length < 3) R.push((R[R.length - 1] || cur) * 1.03);
  return { cur, S, R, entry: S[0], stop: S[0] * 0.95, target: R[0], pos: (cur - sorted[0]) / ((sorted[sorted.length - 1] - sorted[0]) || 1) };
}

const MAJOR = ['binance', 'coinbase', 'bybit', 'okx', 'kraken', 'kucoin', 'gate', 'bitget', 'upbit', 'htx', 'mexc'];
const EXPLORER = {
  ethereum: 'https://etherscan.io/token/', 'binance-smart-chain': 'https://bscscan.com/token/', solana: 'https://solscan.io/token/',
  'polygon-pos': 'https://polygonscan.com/token/', 'arbitrum-one': 'https://arbiscan.io/token/', base: 'https://basescan.org/token/',
  avalanche: 'https://snowtrace.io/token/', 'the-open-network': 'https://tonviewer.com/',
};

export function checklist(d, lv) {
  const m = d.market_data, mc = m.market_cap?.usd || 0, vol = m.total_volume?.usd || 0, price = m.current_price.usd;
  const circ = m.circulating_supply, max = m.max_supply || m.total_supply, fdv = m.fully_diluted_valuation?.usd || 0;
  const a = analyze(d), A = [], M = [];
  const add = (label, status, note, href) => A.push({ label, status, note, href });
  add('Market cap', mc >= 1e9 ? 'good' : mc >= 1e8 ? 'warn' : 'bad', usd(mc) + (mc < 1e7 ? ' (very small, pump-dump risk)' : ''));
  const r = mc ? vol / mc : 0;
  add('Volume ÷ market cap', r >= 0.05 ? 'good' : r >= 0.01 ? 'warn' : 'bad', (r * 100).toFixed(1) + '%' + (r < 0.01 ? ' (hard to sell later)' : ''));
  const cp = circ && max ? (circ / max) * 100 : null;
  if (cp != null) add('Circulating ÷ max supply', cp >= 50 ? 'good' : cp >= 20 ? 'warn' : 'bad', cp.toFixed(1) + '% circulating, ' + num(max - circ) + ' still to come');
  else add('Circulating ÷ max supply', 'warn', 'Max supply not available');
  const fx = mc && fdv ? fdv / mc : null;
  if (fx != null) add('FDV ÷ market cap', fx <= 1.5 ? 'good' : fx <= 3 ? 'warn' : 'bad', fx.toFixed(2) + 'x' + (fx > 3 ? ' (red flag)' : ''));
  add('Real-world use', a.items[2].pts ? 'good' : 'bad', a.items[2].note);
  const gi = a.items[3], Lk = d.links || {};
  add('GitHub activity', gi.pts ? 'good' : d.gh ? 'bad' : 'info', gi.note + (d.gh ? ', ' + d.gh.stars + ' stars' : ''), d.gh ? 'https://github.com/' + d.gh.repo : null);
  add('Twitter', 'info', Lk.twitter_screen_name ? 'Open @' + Lk.twitter_screen_name + ' to check followers' : 'No link found', Lk.twitter_screen_name ? 'https://twitter.com/' + Lk.twitter_screen_name : null);
  add('Telegram', 'info', Lk.telegram_channel_identifier ? 'Open channel to check members' : 'No link found', Lk.telegram_channel_identifier ? 'https://t.me/' + Lk.telegram_channel_identifier : null);
  if (d.alphaRaw) {
    const lq = +d.alphaRaw.liquidity, hd = +d.alphaRaw.holders;
    add('DEX liquidity', lq >= 1e6 ? 'good' : lq >= 2e5 ? 'warn' : 'bad', isNaN(lq) ? 'N/A' : usd(lq));
    add('Token holders', hd >= 1e4 ? 'good' : hd >= 2e3 ? 'warn' : 'bad', isNaN(hd) ? 'N/A' : num(hd));
  }
  const mk = [...new Set((d.tickers || []).map((t) => t.market?.name || '').filter((n) => MAJOR.some((x) => n.toLowerCase().includes(x))))];
  add('Big exchange listings', mk.length >= 3 ? 'good' : mk.length ? 'warn' : 'bad', mk.length ? mk.slice(0, 5).join(', ') : 'None found');
  const ath = m.ath_change_percentage?.usd;
  add('Distance from all-time high', ath > -15 ? 'bad' : 'good', ath != null ? ath.toFixed(1) + '%' + (ath > -15 ? ' (near the top)' : '') : 'N/A');
  const c24 = m.price_change_percentage_24h, c7 = m.price_change_percentage_7d;
  add('FOMO check', c24 > 30 || c7 > 50 ? 'bad' : 'good', 'Last 24h ' + pct(c24) + ', 7d ' + pct(c7) + (c24 > 30 || c7 > 50 ? ' (already ran, do not chase)' : ''));
  add('Position in 30-day range', lv.pos < 0.4 ? 'good' : lv.pos < 0.7 ? 'warn' : 'bad', Math.round(lv.pos * 100) + '% (0% = low, 100% = high)');

  if (cp != null) {
    M.push(['Circulating ÷ Max supply', cp.toFixed(1) + '%']);
    M.push(['Supply still to come (Max − Circulating)', num(max - circ)]);
    M.push(['Future supply value at today\'s price', usd((max - circ) * price)]);
    M.push(['New supply ÷ circulating', ((max - circ) / circ).toFixed(2) + 'x']);
  }
  if (fx != null) M.push(['FDV ÷ Market cap', fx.toFixed(2) + 'x']);
  M.push(['Volume ÷ Market cap', (r * 100).toFixed(2) + '%']);
  if (m.ath?.usd) { M.push(['Price ÷ All-time high', ((price / m.ath.usd) * 100).toFixed(1) + '%']); M.push(['Gain needed to reach ATH', (m.ath.usd / price).toFixed(2) + 'x']); }
  if (lv.target) M.push(['Gain to target', pct((lv.target / price - 1) * 100)]);
  if (lv.stop) M.push(['Loss at stoploss', pct((lv.stop / price - 1) * 100)]);
  M.push(['Risk ÷ reward (entry to stop vs target)', lv.entry > lv.stop ? ((lv.target - lv.entry) / (lv.entry - lv.stop)).toFixed(2) + ' : 1' : 'N/A']);

  const [chain, addr] = Object.entries(d.platforms || {}).find(([k, v]) => v && EXPLORER[k]) || [];
  const manual = [
    ['Security audit', 'https://www.google.com/search?q=' + encodeURIComponent(d.name + ' audit certik hacken'), 'Search audit reports'],
    ['Top holders (30-50% in few wallets = risk)', chain ? EXPLORER[chain] + addr : null, chain ? 'Open on explorer' : 'Open the coin\'s explorer manually'],
    ['Team is public (LinkedIn / Twitter)', d.links?.homepage?.[0] || null, 'Open website'],
  ];
  return { auto: A, math: M, manual };
}

export function watch(list) {
  return list
    .filter((c) => c.market_cap > 5e7 && c.total_volume && !(c.current_price > 0.97 && c.current_price < 1.03 && Math.abs(c.price_change_percentage_24h_in_currency || 0) < 1))
    .map((c) => {
      const r = c.total_volume / c.market_cap, h1 = c.price_change_percentage_1h_in_currency || 0, h24 = c.price_change_percentage_24h_in_currency || 0, d7 = c.price_change_percentage_7d_in_currency || 0;
      let s = 0; const why = [];
      if (r > 0.3) { s += 30; why.push('Very high volume'); } else if (r > 0.15) { s += 20; why.push('High volume'); } else if (r > 0.08) { s += 10; why.push('Rising volume'); }
      if (h1 >= 0.5 && h1 <= 5) { s += 15; why.push('Moving up now (1h)'); } else if (h1 > 8) s -= 10;
      if (h24 >= 2 && h24 <= 15) { s += 20; why.push('Building (24h)'); } else if (h24 > 25) { s -= 20; why.push('Already pumped'); }
      if (d7 >= -10 && d7 <= 25) { s += 15; why.push('Not overextended (7d)'); }
      if (c.market_cap > 1e8) s += 10;
      return { ...c, r, h1, h24, d7, s: Math.max(0, Math.min(100, s)), why };
    })
    .sort((a, b) => b.s - a.s).slice(0, 10);
}

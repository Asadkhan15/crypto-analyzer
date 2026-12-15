export const preferredRegion = ['sin1'];
const ALLOW = ['api.coingecko.com', 'data-api.binance.vision', 'www.binance.com', 'api.github.com', 'nfs.faireconomy.media'];

// Server-side proxy with caching: all users share one cached answer, so CoinGecko limits are rarely hit
export async function GET(req) {
  const u = new URL(req.url).searchParams.get('u');
  let t;
  try { t = new URL(u); } catch (e) { return Response.json({ error: 'bad url' }, { status: 400 }); }
  if (t.protocol !== 'https:' || !ALLOW.includes(t.host)) return Response.json({ error: 'host not allowed' }, { status: 403 });
  const p = t.pathname;
  const ttl = t.host === 'api.coingecko.com' ? (p.includes('/markets') ? 60 : p.includes('/search') ? 3600 : 300) : t.host === 'api.github.com' ? 3600 : t.host === 'nfs.faireconomy.media' ? 1800 : p.includes('klines') ? 60 : 30;
  const headers = { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; CoinAnalyzer/1.0)' };
  if (t.host === 'api.coingecko.com' && process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  try {
    const r = await fetch(t.toString(), { headers, next: { revalidate: ttl } });
    const body = await r.text();
    return new Response(body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': r.ok ? `public, s-maxage=${ttl}, stale-while-revalidate=${ttl}` : 'no-store' } });
  } catch (e) { return Response.json({ error: 'upstream unreachable' }, { status: 502 }); }
}

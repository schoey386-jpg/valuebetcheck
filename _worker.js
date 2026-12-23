// Team-name matching between football-data.co.uk ("Man City", "Nott'm Forest")
// and football-data.org ("Manchester City FC", short "Man City"). Shared by the page and the server.
const ALIAS = {
  'man city': 'manchester city', 'man united': 'manchester united', 'man utd': 'manchester united',
  'nottm forest': 'nottingham forest', 'wolves': 'wolverhampton wanderers', 'spurs': 'tottenham',
  'sheffield weds': 'sheffield wednesday', 'sheffield utd': 'sheffield united', 'qpr': 'queens park rangers',
  'west brom': 'west bromwich albion', 'ath madrid': 'atletico madrid', 'ath bilbao': 'athletic club',
  'sociedad': 'real sociedad', 'betis': 'real betis', 'celta': 'celta vigo', 'espanol': 'espanyol',
  'vallecano': 'rayo vallecano', 'mgladbach': 'monchengladbach', 'ein frankfurt': 'eintracht frankfurt',
  'fc koln': 'koln', 'paris sg': 'paris saint germain', 'st etienne': 'saint etienne', 'psv eindhoven': 'psv',
  'sp lisbon': 'sporting', 'sp braga': 'braga', 'inter': 'internazionale', 'milan': 'ac milan',
  'leverkusen': 'bayer leverkusen', 'dortmund': 'borussia dortmund', 'bayern munich': 'bayern munchen',
  'hertha': 'hertha berlin', 'nijmegen': 'nec', 'for sittard': 'fortuna sittard', 'twente': 'twente enschede',
  'guimaraes': 'vitoria guimaraes', 'famalicao': 'famalicao', 'oxford': 'oxford united', 'cambridge': 'cambridge united',
  'peterboro': 'peterborough', 'bristol rvs': 'bristol rovers', 'stoke': 'stoke city', 'hull': 'hull city',
};
const STOP = new Set(['fc', 'afc', 'cf', 'sc', 'ssc', 'as', 'cd', 'ud', 'rc', 'rcd', 'sd', 'club', 'de', 'del', 'la', 'sv', 'vfb', 'vfl', 'tsg', 'bv', 'fsv', 'sl', 'ogc', 'the', 'and', '1', '1899', '1900', '1904', '1909', '04', '05', '96', 'calcio', 'hotspur']);
function teamWords(s) {
  let x = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();
  x = ALIAS[x] || x;
  return x.split(' ').filter(w => w && !STOP.has(w));
}
function nameSim(a, b) {
  const A = teamWords(a), B = teamWords(b);
  if (!A.length || !B.length) return 0;
  const same = (p, q) => p === q || (p.length >= 4 && q.length >= 4 && (p.startsWith(q) || q.startsWith(p) || p.slice(0, 5) === q.slice(0, 5)));
  let hit = 0; A.forEach(p => { if (B.some(q => same(p, q))) hit++; });
  return hit / Math.max(A.length, B.length) * 0.5 + hit / Math.min(A.length, B.length) * 0.5;
}
const teamSim = (ours, t) => t ? Math.max(nameSim(ours, t.name), nameSim(ours, t.short), ours.toUpperCase() === t.tla ? 1 : 0) : 0;
const ukDay = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
// Find the score for one of our fixtures: same league, within a day, both names matching, and clearly the best fit
function findScore(div, day, home, away, list) {
  const d0 = Date.parse(day);
  const c = list.filter(s => s.div === div && Math.abs(Date.parse(ukDay(s.utc)) - d0) <= 864e5)
    .map(s => ({ s, h: teamSim(home, s.home), a: teamSim(away, s.away) })).filter(x => x.h > 0.5 && x.a > 0.5)
    .sort((x, y) => (y.h + y.a) - (x.h + x.a));
  if (!c.length || (c[1] && c[1].h + c[1].a === c[0].h + c[0].a)) return null;
  return c[0].s;
}

// ValueBetCheck server for Cloudflare Pages (advanced mode).
// Needs two settings in the Pages project:
//   STORE     - a KV namespace binding (holds the data copies and the pick record)
//   OWNER_KEY - a secret only you know; the page asks for it before saving picks

const SEASON = '2627', LAST = '2526'; // this season and last season (football-data.co.uk folder names)
const LEAGUES = new Set(['E0', 'E1', 'E2', 'E3', 'EC', 'SC0', 'SC1', 'SC2', 'SC3', 'D1', 'D2', 'I1', 'I2', 'SP1', 'SP2', 'F1', 'F2', 'N1', 'B1', 'P1', 'T1', 'G1']);
const FRESH_MS = 2 * 60 * 60 * 1000;       // re-fetch a file at most every 2 hours
const UPDATABLE = ['res', 'score', 'closeFair', 'closeSrc', 'clv']; // the only fields a saved pick can gain later

export default {
  async fetch(request, env, ctx) {
    const res = await route(request, env, ctx);
    if (!env.SITE_KEY) return res;
    // Private mode: keep search engines out
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  },
};

async function route(request, env, ctx) {
    const url = new URL(request.url);
    // App install files are always available (phones fetch them without the login cookie)
    if (url.pathname === '/manifest.webmanifest') return manifest();
    if (/^\/icon-(192|512)\.png$/.test(url.pathname)) return env.ASSETS.fetch(request);
    // Private mode: everything else needs the passcode (SITE_KEY) once per device
    if (env.SITE_KEY) {
      if (url.pathname === '/login' && request.method === 'POST') return login(request, env);
      if (!(await authed(request, env))) return url.pathname.startsWith('/api/') ? json({ error: 'Locked' }, 401) : loginPage(false);
    }
    try {
      if (url.pathname === '/api/data') return await data(url, env, ctx);
      if (url.pathname === '/api/record') return await record(request, env);
      if (url.pathname === '/api/links') return links(env, request);
      if (url.pathname === '/api/scores') return await scores(url, env, ctx);
    } catch (e) {
      return json({ error: 'Server error' }, 500);
    }
    return env.ASSETS.fetch(request);
}

// ---------- Private mode: passcode page and a long-lived cookie ----------
const enc = new TextEncoder();
async function hex(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join(''); }
const token = env => hex('valuebetcheck-session:' + env.SITE_KEY);
async function authed(request, env) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)vbc_auth=([a-f0-9]{64})/);
  return !!m && sameText(m[1], await token(env));
}
async function login(request, env) {
  let key = '';
  try { const f = await request.formData(); key = String(f.get('key') || ''); } catch (e) {}
  if (!(await sameText(key, env.SITE_KEY))) return loginPage(true);
  return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `vbc_auth=${await token(env)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` } });
}
function loginPage(wrong) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>ValueBetCheck</title><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#176b3a"><link rel="icon" href="/icon-192.png">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d3b22;color:#fff;font:17px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box}
form{max-width:340px;width:100%;text-align:center}h1{font-size:30px;margin:0 0 8px}input,button{width:100%;box-sizing:border-box;font-size:18px;min-height:52px;border-radius:14px;border:0;margin-top:12px;padding:0 14px}
button{background:#f47230;color:#10223a;font-weight:700}.err{color:#ffb4a0;margin-top:10px}img{width:72px;height:72px;border-radius:18px}</style></head>
<body><form method="post" action="/login"><img src="/icon-192.png" alt=""><h1>ValueBetCheck</h1><div>Private site. Enter your passcode.</div>
<input type="password" name="key" autocomplete="current-password" aria-label="Passcode" required autofocus><button>Open</button>${wrong ? '<div class="err" role="alert">That passcode isn\'t right.</div>' : ''}</form></body></html>`,
    { status: wrong ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
function manifest() {
  return new Response(JSON.stringify({ name: 'ValueBetCheck', short_name: 'ValueBet', start_url: '/', scope: '/', display: 'standalone', background_color: '#0d3b22', theme_color: '#176b3a',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }),
    { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=86400' } });
}
// In private mode with no separate OWNER_KEY, whoever has the passcode is the owner
async function isOwner(request, env) {
  if (env.OWNER_KEY) return sameText(request.headers.get('x-owner-key') || '', env.OWNER_KEY);
  return !!env.SITE_KEY && authed(request, env);
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// ---------- Football data: a cached copy of football-data.co.uk's files ----------
async function data(url, env, ctx) {
  const f = url.searchParams.get('f') || '', season = url.searchParams.get('s') || SEASON;
  if (season !== SEASON && season !== LAST) return new Response('Unknown season', { status: 400 });
  let src;
  if (f === 'fixtures') src = 'https://www.football-data.co.uk/fixtures.csv';
  else if (LEAGUES.has(f)) src = `https://www.football-data.co.uk/mmz4281/${season}/${f}.csv`;
  else return new Response('Unknown file', { status: 400 });

  const csv = body => new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'public, max-age=1800' } });
  const kvKey = 'data:' + (f === 'fixtures' ? '' : season + ':') + f;
  const saved = env.STORE ? await env.STORE.get(kvKey, 'json') : null;
  // Last season's files no longer change, so they're re-checked only weekly
  if (saved && Date.now() - saved.t < (season === LAST && f !== 'fixtures' ? 7 * 24 * 3600e3 : FRESH_MS)) return csv(saved.body);

  let r;
  try { r = await fetch(src, { headers: { 'user-agent': 'ValueBetCheck/1.0' } }); } catch (e) { r = null; }
  if (!r || !r.ok) {
    if (saved) return csv(saved.body);             // keep serving the last good copy
    return new Response('Data source unavailable', { status: 502 });
  }
  const body = await r.text();
  if (env.STORE) ctx.waitUntil(env.STORE.put(kvKey, JSON.stringify({ t: Date.now(), body })));
  return csv(body);
}

// ---------- Pick record: anyone can read, only the owner can add or settle ----------
async function record(request, env) {
  if (!env.STORE) return json({ error: 'Storage is not connected yet' }, 503);
  if (request.method === 'GET') return json((await env.STORE.get('record', 'json')) || {});
  if (request.method !== 'POST') return json({ error: 'Not allowed' }, 405);

  if (!(await isOwner(request, env))) return json({ error: 'Only the owner can change the record' }, 403);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  if (!b || typeof b.id !== 'string' || !/^[A-Za-z0-9-]{1,200}$/.test(b.id) || !b.data || typeof b.data !== 'object' || Array.isArray(b.data))
    return json({ error: 'Bad request' }, 400);
  if (JSON.stringify(b.data).length > 4000) return json({ error: 'Too large' }, 413);

  const rec = (await env.STORE.get('record', 'json')) || {};
  if (b.merge) {
    // Settling: only the result and closing-price fields can change, never the odds or stake
    if (!rec[b.id]) return json({ error: 'No such pick' }, 404);
    const upd = {};
    UPDATABLE.forEach(k => { if (k in b.data) upd[k] = b.data[k]; });
    rec[b.id] = { ...rec[b.id], ...upd };
  } else {
    if (rec[b.id]) return json({ error: 'Already saved' }, 409); // a saved pick is never overwritten
    rec[b.id] = { ...b.data, savedAt: Date.now() };              // the server's clock stamps the save time
  }
  await env.STORE.put('record', JSON.stringify(rec));
  return json({ ok: true });
}

// ---------- Same-day scores from football-data.org (free key in FD_KEY; scores a few minutes behind) ----------
const COMP = { PL: 'E0', ELC: 'E1', BL1: 'D1', SA: 'I1', PD: 'SP1', FL1: 'F1', DED: 'N1', PPL: 'P1' };
const SCORES_FRESH_MS = 5 * 60 * 1000;
async function scores(url, env, ctx) {
  if (!env.FD_KEY) return json({ matches: [], off: true });
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!ok(from) || !ok(to) || (Date.parse(to) - Date.parse(from)) / 864e5 > 4 || Date.parse(to) < Date.parse(from)) return json({ error: 'Bad dates' }, 400);
  const kvKey = `scores:${from}:${to}`;
  const saved = env.STORE ? await env.STORE.get(kvKey, 'json') : null;
  if (saved && Date.now() - saved.t < SCORES_FRESH_MS) return json(saved.body);
  let r;
  try { r = await fetch(`https://api.football-data.org/v4/matches?dateFrom=${from}&dateTo=${to}`, { headers: { 'X-Auth-Token': env.FD_KEY } }); } catch (e) { r = null; }
  if (!r || !r.ok) return json(saved ? saved.body : { matches: [], error: 'Scores unavailable' + (r ? ' (' + r.status + ')' : '') });
  const o = await r.json();
  const t = x => x ? { name: String(x.name || ''), short: String(x.shortName || ''), tla: String(x.tla || '') } : null;
  const body = { at: Date.now(), matches: (o.matches || []).filter(m => m.competition && COMP[m.competition.code]).map(m => ({
    div: COMP[m.competition.code], utc: m.utcDate, status: m.status, home: t(m.homeTeam), away: t(m.awayTeam),
    hg: m.score && m.score.fullTime ? m.score.fullTime.home : null, ag: m.score && m.score.fullTime ? m.score.fullTime.away : null })) };
  if (env.STORE) ctx.waitUntil(env.STORE.put(kvKey, JSON.stringify({ t: Date.now(), body })).then(() => settleRecord(env, body.matches)));
  return json(body);
}

// Settle saved football picks from finished scores, so the public record updates without anyone pressing a button
async function settleRecord(env, list) {
  const done = list.filter(s => (s.status === 'FINISHED' || s.status === 'AWARDED') && s.hg != null && s.ag != null);
  if (!done.length) return;
  const rec = (await env.STORE.get('record', 'json')) || {};
  let changed = 0;
  for (const [id, r] of Object.entries(rec)) {
    if (r.res || r.kind !== 'football' || !r.div || !r.home || !r.away || !r.date) continue;
    const s = findScore(r.div, ukDay(r.date), r.home, r.away, done);
    if (!s) continue;
    const won = r.goals ? (s.hg + s.ag > 2) === (r.side === 'O') : (s.hg > s.ag ? 'H' : s.hg < s.ag ? 'A' : 'D') === r.side;
    rec[id] = { ...r, res: won ? 'won' : 'lost', score: s.hg + '\u2013' + s.ag };
    changed++;
  }
  if (changed) await env.STORE.put('record', JSON.stringify(rec));
}

// ---------- Affiliate links: set as LINK_<BOOKIE> variables in Cloudflare, e.g. LINK_BET365 ----------
function links(env, request) {
  const out = {};
  // Geo-gate: bookie links only go to visitors in the countries listed (default: the UK, country code GB)
  const allowed = String(env.LINK_COUNTRIES || 'GB').toUpperCase().split(/[\s,]+/).filter(Boolean);
  const country = (request.cf && request.cf.country) || 'XX';
  const mail = typeof env.CONTACT_EMAIL === 'string' && /^[^@\s"'<>]+@[^@\s"'<>]+\.[^@\s"'<>]+$/.test(env.CONTACT_EMAIL.trim()) ? env.CONTACT_EMAIL.trim() : null;
  if (!allowed.includes(country)) return json({ links: {}, contact: mail, geo: false, owner: !env.OWNER_KEY && !!env.SITE_KEY });
  for (const [k, v] of Object.entries(env)) {
    if (!k.startsWith('LINK_') || typeof v !== 'string') continue;
    const u = v.trim();
    if (/^https:\/\/[^\s"'<>]+$/.test(u) && u.length < 600) out[k.slice(5).toUpperCase()] = u;
  }
  return json({ links: out, contact: mail, geo: true, owner: !env.OWNER_KEY && !!env.SITE_KEY });
}

// Compare two strings without leaking where they differ
async function sameText(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

// Fetches football data for the ValueBetCheck site into data/.
// Runs on GitHub's schedule. Results files are re-fetched at most every 2 hours (last season weekly),
// scores every run when the FD_KEY secret is set. Uses Node 20's built-in fetch; no packages needed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const CUR = '2627', LAST = '2526';
const LEAGUES = ['E0', 'E1', 'E2', 'E3', 'EC', 'SC0', 'SC1', 'SC2', 'SC3', 'D1', 'D2', 'I1', 'I2', 'SP1', 'SP2', 'F1', 'F2', 'N1', 'B1', 'P1', 'T1', 'G1'];
const COMP = { PL: 'E0', ELC: 'E1', BL1: 'D1', SA: 'I1', PD: 'SP1', FL1: 'F1', DED: 'N1', PPL: 'P1' };
const DATA = 'data';
const now = Date.now();
const metaPath = path.join(DATA, 'meta.json');
const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function csv(url, file, maxAgeMs) {
  if (meta[file] && now - meta[file] < maxAgeMs && fs.existsSync(file)) return;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'ValueBetCheck/1.0 (personal use)' } });
    if (!r.ok) { console.log('not available', r.status, url); return; }
    const text = await r.text();
    if (!/^\ufeff?Div,/i.test(text)) { console.log('not a data file', url); return; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    meta[file] = now;
  } catch (e) { console.log('failed', url, e.message); }
  await sleep(300); // be gentle with football-data.co.uk
}

const H2 = 2 * 3600e3, WEEK = 7 * 24 * 3600e3;
await csv('https://www.football-data.co.uk/fixtures.csv', path.join(DATA, 'fixtures.csv'), H2);
for (const d of LEAGUES) {
  await csv(`https://www.football-data.co.uk/mmz4281/${CUR}/${d}.csv`, path.join(DATA, CUR, d + '.csv'), H2);
  await csv(`https://www.football-data.co.uk/mmz4281/${LAST}/${d}.csv`, path.join(DATA, LAST, d + '.csv'), WEEK);
}

// Same-day scores from football-data.org (free key, scores a few minutes behind)
if (process.env.FD_KEY) {
  const day = n => new Date(now - n * 864e5).toISOString().slice(0, 10);
  try {
    const r = await fetch(`https://api.football-data.org/v4/matches?dateFrom=${day(2)}&dateTo=${day(0)}`, { headers: { 'X-Auth-Token': process.env.FD_KEY } });
    if (r.ok) {
      const o = await r.json();
      const t = x => x ? { name: String(x.name || ''), short: String(x.shortName || ''), tla: String(x.tla || '') } : null;
      const matches = (o.matches || []).filter(m => m.competition && COMP[m.competition.code]).map(m => ({
        div: COMP[m.competition.code], utc: m.utcDate, status: m.status, home: t(m.homeTeam), away: t(m.awayTeam),
        hg: m.score && m.score.fullTime ? m.score.fullTime.home : null, ag: m.score && m.score.fullTime ? m.score.fullTime.away : null }));
      fs.writeFileSync(path.join(DATA, 'scores.json'), JSON.stringify({ at: now, matches }));
    } else console.log('scores not available', r.status);
  } catch (e) { console.log('scores failed', e.message); }
} else if (fs.existsSync(path.join(DATA, 'scores.json'))) fs.rmSync(path.join(DATA, 'scores.json'));

// Optional passcode screen: only a salted hash of the SITE_KEY secret is published
const gatePath = path.join(DATA, 'gate.json');
if (process.env.SITE_KEY) fs.writeFileSync(gatePath, JSON.stringify({ h: crypto.createHash('sha256').update('valuebetcheck-gate:' + process.env.SITE_KEY).digest('hex') }));
else if (fs.existsSync(gatePath)) fs.rmSync(gatePath);

fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
console.log('done', Object.keys(meta).length, 'files tracked');

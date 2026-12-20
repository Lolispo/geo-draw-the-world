// What each country trades, by product, from OEC: data/trade-goods.json.
// Goods only (services are not in product trade). Kept apart from relations.json, which
// daily quiz questions read, so rebuilding this never changes a daily already played.
//
// Per country and direction: the goods total, the value in each of the app's categories
// (js/trade-categories.js) and the top products, all in thousands of US dollars. Shares
// are derived in the app. OEC's raw answers stay in .cache/oec, so changing the
// categories or the product count is a rerun without a fetch.
//
// Usage: node scripts/build-trade-goods.mjs [--write] [--year 2024] [--only se,ec] [--refetch]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { SOURCES } from './lib/provenance.mjs';
import { TRADE_CATEGORIES, categoryIndex } from '../js/trade-categories.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const WRITE = process.argv.includes('--write');
const REFETCH = process.argv.includes('--refetch');
const YEAR = Number(arg('--year', 2024));
const ONLY = arg('--only', '')?.split(',').filter(Boolean);
const TOP = 20;
const OUT = 'data/trade-goods.json';
const CACHE = '.cache/oec';

const { endpoint, cube } = SOURCES.oec;
const iso3 = JSON.parse(readFileSync('data/iso3.json', 'utf8')).iso3;
const entities = JSON.parse(readFileSync('data/entities.json', 'utf8')).entities;
mkdirSync(CACHE, { recursive: true });

async function fetchSide(a3, side) {
  const path = `${CACHE}/${YEAR}-${a3}-${side}.json`;
  if (existsSync(path) && !REFETCH) return JSON.parse(readFileSync(path, 'utf8'));
  const who = side === 'exports' ? 'Exporter Country Official' : 'Importer Country Official';
  const q = new URLSearchParams({
    cube, drilldowns: 'Section Official,HS4 Official', measures: 'Trade Value', include: `Year:${YEAR};${who}:${a3}`,
  });
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${endpoint}?${q}`, { headers: { 'User-Agent': 'geo-draw-build/1.0' } });
    if (r.ok) { const rows = (await r.json()).data || []; writeFileSync(path, JSON.stringify(rows)); return rows; }
    if (attempt >= 3) throw new Error(`${a3} ${side}: HTTP ${r.status}`);
    await new Promise((res) => setTimeout(res, 2000 * attempt));
  }
}

const products = {};
const k = (v) => Math.round(v / 1000);

function summarise(rows) {
  if (!rows.length) return null;
  const cats = TRADE_CATEGORIES.map(() => 0);
  for (const r of rows) cats[categoryIndex(r['Section Official'])] += r['Trade Value'];
  const top = rows.sort((a, b) => b['Trade Value'] - a['Trade Value']).slice(0, TOP).map((r) => {
    const hs4 = String(r['HS4 Official ID']);
    products[hs4] = [r['HS4 Official'], categoryIndex(r['Section Official'])];
    return [hs4, k(r['Trade Value'])];
  });
  const kc = cats.map(k);
  return { total: kc.reduce((a, b) => a + b, 0), cats: kc, top };
}

const codes = Object.keys(entities).filter((c) => (ONLY.length ? ONLY.includes(c) : true));
const out = {
  year: YEAR, unit: 'thousand USD', categories: TRADE_CATEGORIES.map((c) => c.id), products, countries: {},
};
const missing = [];
for (const code of codes) {
  const a3 = iso3[code]?.toLowerCase();
  if (!a3) { missing.push(`${code} (no ISO3)`); continue; }
  try {
    const [ex, im] = [summarise(await fetchSide(a3, 'exports')), summarise(await fetchSide(a3, 'imports'))];
    if (!ex && !im) { missing.push(`${code} (OEC has nothing)`); continue; }
    out.countries[code] = { exports: ex, imports: im };
    process.stderr.write('.');
  } catch (err) { missing.push(`${code} (${err.message})`); }
}
process.stderr.write('\n');
console.log(`${Object.keys(out.countries).length} countries for ${YEAR}; missing ${missing.length}: ${missing.join(', ')}`);
const json = JSON.stringify(out);
console.log(`${(json.length / 1024).toFixed(0)} KB`);
if (WRITE && ONLY.length) console.log('Not written: --only builds a partial file.');
else if (WRITE) writeFileSync(OUT, json + '\n');

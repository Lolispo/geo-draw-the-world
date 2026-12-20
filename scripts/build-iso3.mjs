// Build data/iso3.json — each entity's three-letter ISO 3166 code — from Unicode CLDR.
// Usage: node scripts/build-iso3.mjs
//
// { iso3: { se: 'SWE', … } }. Left out: codes CLDR has no alpha-3 for, and the X…
// codes (Kosovo, Somaliland, …), which are user-assigned rather than ISO.
import { readFile, writeFile } from 'node:fs/promises';
import { SOURCES } from './lib/provenance.mjs';

const url = `${SOURCES.cldr.endpoint}/cldr-core@${SOURCES.cldr.version}/supplemental/codeMappings.json`;
const r = await fetch(url, { headers: { 'User-Agent': 'geo-draw-the-world' } });
if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
const map = (await r.json()).supplemental.codeMappings;
const entities = JSON.parse(await readFile('data/entities.json', 'utf8')).entities;

const iso3 = {};
const missing = [];
for (const code of Object.keys(entities).sort()) {
  const a3 = code.startsWith('x') ? null : map[code.toUpperCase()]?._alpha3;
  if (a3) iso3[code] = a3; else missing.push(code);
}
await writeFile('data/iso3.json', `${JSON.stringify({ iso3 }, null, 2)}\n`);
console.log(`${Object.keys(iso3).length} codes; none for: ${missing.join(' ') || '-'}`);

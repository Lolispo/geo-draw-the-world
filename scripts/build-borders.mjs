// Build data/borders.json — which countries share a land border — from the CIA World
// Factbook (public domain), and refresh the `borders` dataset in data/datasets.json.
// Usage: node scripts/build-borders.mjs
//
// { borders: { es: { neighbours: ['ad', 'fr', 'gb', …], via: { gb: 'Gibraltar' } } } }
//
// A country's overseas parts count as part of it, and `via` names the part wherever a
// border exists only through one. The Factbook files those under the territory, under a
// sub-heading or in brackets, so they are listed here rather than parsed.
import { readFile, writeFile } from 'node:fs/promises';
import { decodeEnt, makeMatcher } from './lib/names.mjs';
import { SOURCES } from './lib/provenance.mjs';
import { bordersDataset, bordersGap } from './lib/borders-dataset.mjs';

const VIA = [
  ['fr', 'br', 'French Guiana'],
  ['fr', 'sr', 'French Guiana'],
  ['fr', 'nl', 'the island of Saint Martin'],
  ['es', 'ma', 'Ceuta and Melilla'],
  ['es', 'gb', 'Gibraltar'],
  ['dk', 'ca', 'Greenland (Hans Island)'],
];
// Nobody's overseas part, so each is a neighbour of its own; it counts only while
// territories are on (bordersDataset).
const OWN = new Set(['eh', 'ps']);
const ADD = [['eh', 'ma'], ['eh', 'mr'], ['eh', 'dz']];
const DROP = [['ma', 'mr']];
const ALIAS = { 'Gaza Strip': 'ps', 'West Bank': 'ps', 'Holy See': 'va', US: 'us', Burma: 'mm', DRC: 'cd' };
// Borders with a part of a country: covered by VIA or the country's own entry, or left out
// because the part is not in our collection (Akrotiri and Dhekelia).
const PARTS = new Set(['Gibraltar', 'French Guiana', 'Guantanamo Bay', 'US Naval Base at Guantanamo Bay', 'Western Sahara',
  'Saint Martin', 'Sint Maarten', 'Greenland', 'Akrotiri', 'Dhekelia']);

async function getJson(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'geo-draw-the-world' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return await r.json();
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((res) => setTimeout(res, 800 * (i + 1)));
    }
  }
}

const entities = JSON.parse(await readFile('data/entities.json', 'utf8')).entities;
const aliases = JSON.parse(await readFile('data/aliases.json', 'utf8')).aliases;
const match = makeMatcher(entities, { aliases });
const codeOf = (name) => ALIAS[name] || match(name);
// Somaliland gets no count: the Factbook draws its borders as Somalia's.
const inPool = (c) => c !== 'xs' && entities[c] && !entities[c].optional && entities[c].type !== 'aggregate';
const counts = (c) => inPool(c) || OWN.has(c);

const names = (text) => [...decodeEnt(text).replace(/<[^>]+>/g, ' ').replace(/\([^)]*\)/g, ' ')
  .matchAll(/([^\d;]+?)\s+[\d,.]+\s*km/g)].map((m) => m[1].replace(/^[\s,;]*(?:and\s+)?/, '').replace(/\s+/g, ' ').trim());

const tree = await getJson(SOURCES.factbook.tree);
const paths = tree.tree.map((n) => n.path)
  .filter((p) => /^[a-z-]+\/[a-z]{2}\.json$/.test(p) && !/^(meta|world|oceans)/.test(p) && p !== 'europe/ee.json');
const files = await Promise.all(paths.map((p) => getJson(`${SOURCES.factbook.endpoint}/${p}`)));

const seen = new Map();   // "a|b" -> the files that say so
const key = (a, b) => [a, b].sort().join('|');
const covered = new Set();
const unmatched = new Set();
for (const d of files) {
  const n = d.Government?.['Country name'] || {};
  const forms = [n['conventional short form']?.text, n['conventional long form']?.text];
  const own = decodeEnt(forms.find((f) => f && f.toLowerCase() !== 'none') || '');
  const text = d.Geography?.['Land boundaries']?.['border countries']?.text;
  const code = codeOf(own);
  if (code) covered.add(code);
  if (!text || !code || !inPool(code)) continue;
  for (const name of names(text)) {
    if (PARTS.has(name)) continue;
    const c = codeOf(name);
    if (!c) { unmatched.add(`${own} → ${name}`); continue; }
    if (c === code || !counts(c)) continue;
    const k = key(code, c);
    seen.set(k, (seen.get(k) || new Set()).add(code));
  }
}
if (unmatched.size) throw new Error(`Unmatched border names:\n  ${[...unmatched].join('\n  ')}`);

for (const [a, b] of DROP) seen.delete(key(a, b));
for (const [a, b] of [...VIA, ...ADD]) seen.set(key(a, b), new Set([a, b]));

const borders = {};
for (const c of Object.keys(entities).filter(counts).sort()) borders[c] = { neighbours: [] };
for (const k of [...seen.keys()].sort()) {
  const [a, b] = k.split('|');
  borders[a]?.neighbours.push(b);
  borders[b]?.neighbours.push(a);
}
for (const b of Object.values(borders)) b.neighbours.sort();
for (const [a, b, part] of VIA) {
  (borders[a].via ||= {})[b] = part;
  (borders[b].via ||= {})[a] = part;
}
await writeFile('data/borders.json', `${JSON.stringify({ borders, provenance: { '*': 'CIA World Factbook (public domain)' } }, null, 1)}\n`);

const data = JSON.parse(await readFile('data/datasets.json', 'utf8'));
const ds = bordersDataset(borders, entities);
const at = data.datasets.findIndex((d) => d.id === ds.id);
if (at < 0) data.datasets.push(ds); else data.datasets[at] = ds;
data.knownGaps.borders = Object.fromEntries(Object.entries(entities)
  .filter(([c, e]) => e.type !== 'aggregate' && !borders[c]).map(([c, e]) => [c, bordersGap(c, e)]));
await writeFile('data/datasets.json', `${JSON.stringify(data, null, 2)}\n`);

const oneSided = [...seen].filter(([k, by]) => by.size === 1 && k.split('|').every((c) => covered.has(c)));
console.log(`${seen.size} borders among ${Object.keys(borders).length} countries`);
console.log(`stated by one side only (${oneSided.length}): ${oneSided.map(([k]) => k).join(', ')}`);
console.log(`no Factbook entry: ${Object.keys(borders).filter((c) => !covered.has(c)).join(', ') || 'none'}`);

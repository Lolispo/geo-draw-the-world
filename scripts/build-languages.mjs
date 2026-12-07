// Build data/languages.json — every language CLDR counts at 1% or more of some country,
// with its English name, its own name, its script, a rough speaker count and the
// countries it is spoken in. Feeds Explore → Languages.
//
// Source: Unicode CLDR (territoryInfo for who speaks what, localenames for the names).
// Its shares are of each country's population and overlap, because most people speak
// more than one language; the speaker count is the sum of share × population.
//
// Usage: node scripts/build-languages.mjs [outPath]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { SOURCES } from './lib/provenance.mjs';

const OUT = process.argv[2] || 'data/languages.json';
const CACHE = '.cache/native';
mkdirSync(CACHE, { recursive: true });
const cldr = `${SOURCES.cldr.endpoint}`;
const v = SOURCES.cldr.version;

async function get(url, cache) {
  const path = `${CACHE}/${cache}`;
  if (existsSync(path)) {
    const text = readFileSync(path, 'utf8');
    return text === 'null' ? null : JSON.parse(text);
  }
  const r = await fetch(url, { headers: { 'User-Agent': 'geo-draw-the-world/1.0 (hobby project)' } });
  if (r.status === 404) { writeFileSync(path, 'null'); return null; }
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const text = await r.text();
  writeFileSync(path, text);
  return JSON.parse(text);
}

const entities = JSON.parse(readFileSync('data/entities.json', 'utf8')).entities;
const territoryInfo = (await get(`${cldr}/cldr-core@${v}/supplemental/territoryInfo.json`, 'territoryInfo.json')).supplemental.territoryInfo;
const likely = (await get(`${cldr}/cldr-core@${v}/supplemental/likelySubtags.json`, 'likelySubtags.json')).supplemental.likelySubtags;
const english = (await get(`${cldr}/cldr-localenames-full@${v}/main/en/languages.json`, 'languages-en.json')).main.en.localeDisplayNames.languages;

const scriptOf = (lang) => {
  const [base, script] = lang.split('_');
  if (script) return script;
  const full = likely[base] || likely[`und_${base}`];
  return full ? full.split(/[-_]/)[1] : null;
};
const nameOf = (names, lang) => names?.[lang.replace(/_/g, '-')] || names?.[lang] || names?.[lang.split('_')[0]] || null;

const langs = {};
for (const [code, e] of Object.entries(entities)) {
  const t = territoryInfo[code.toUpperCase()];
  if (!t) continue;
  const pop = Number(t._population) || 0;
  for (const [lang, s] of Object.entries(t.languagePopulation || {})) {
    const pct = Number(s._populationPercent);
    if (!(pct >= 1)) continue;
    const l = (langs[lang] ||= { countries: [], speakers: 0 });
    l.countries.push({ code, pct, ...(s._officialStatus ? { official: s._officialStatus.replace(/_/g, ' ') } : {}), ...(e.type !== 'sovereign' ? { territory: true } : {}) });
    l.speakers += (pct / 100) * pop;
  }
}

const out = {};
let own = 0;
for (const lang of Object.keys(langs).sort()) {
  const l = langs[lang];
  const loc = await get(`${cldr}/cldr-localenames-full@${v}/main/${lang.replace(/_/g, '-')}/languages.json`, `languages-${lang}.json`);
  const ownName = nameOf(loc && Object.values(loc.main)[0].localeDisplayNames.languages, lang);
  if (ownName) own++;
  out[lang] = {
    en: nameOf(english, lang) || lang,
    ...(ownName ? { own: ownName } : {}),
    ...(scriptOf(lang) ? { script: scriptOf(lang) } : {}),
    speakers: Math.round(l.speakers),
    countries: l.countries.sort((a, b) => b.pct - a.pct),
  };
}
writeFileSync(OUT, `${JSON.stringify({ cldr: v, languages: out }, null, 1)}\n`);
console.log(`Wrote ${OUT}: ${Object.keys(out).length} languages, ${own} with their own name`);

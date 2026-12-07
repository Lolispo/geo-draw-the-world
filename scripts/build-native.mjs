// Build data/native.json — each country's own name, its largest city and its most famous
// person, written in the country's most-spoken official language, with the English
// alongside. Feeds the "In Their Own Words" quiz.
//
// Four sources, one job each:
//   CLDR        which language (official languages with speaker shares per territory),
//               the country's name in it, and the language's script.
//   GeoNames    the largest city: city-proper populations for every place over 15,000.
//   Wikidata    the famous person (born there, ranked by how many Wikipedia language
//               editions write about them) and every native/English label. Queried
//               through QLever: the same dump, but query.wikidata.org times out on
//               "rank every human by sitelinks".
//   data/native-overrides.json   the hand edits: a language, city or person per
//               country, and people never to pick. The owner reviews the picks at
//               #/explore/native and records corrections there.
//
// Usage: node scripts/build-native.mjs [outPath]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SOURCES } from './lib/provenance.mjs';

const OUT = process.argv[2] || 'data/native.json';
const UA = 'geo-draw-the-world/1.0 (hobby project)';
const CACHE = '.cache/native';
mkdirSync(CACHE, { recursive: true });

const entities = JSON.parse(readFileSync('data/entities.json', 'utf8')).entities;
const overrides = JSON.parse(readFileSync('data/native-overrides.json', 'utf8'));
const exclude = new Map(Object.entries(overrides.exclude || {}).map(([q, v]) => [q, v.reason || v]));

// Below this many language editions a pick is a guess, not fame.
const MIN_SITELINKS = 30;
// Candidates kept per country, so the audit can offer the next ones down.
const CANDIDATES = 6;

async function get(url, { cache, json = true } = {}) {
  const path = cache && `${CACHE}/${cache}`;
  if (path && existsSync(path)) {
    const buf = readFileSync(path, 'utf8');
    return json ? JSON.parse(buf) : buf;
  }
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const text = await r.text();
  if (path) writeFileSync(path, text);
  return json ? JSON.parse(text) : text;
}

async function sparql(query) {
  const prefixes = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;
  let r;
  // A shared public service: a busy answer is normal, and waiting it out is the fix.
  for (let attempt = 0; attempt < 6; attempt++) {
    r = await fetch(SOURCES.wikidata.qlever, {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query: prefixes + query }),
    });
    if (r.status !== 429 && r.status !== 503) break;
    await new Promise((res) => setTimeout(res, 5000 * (attempt + 1)));
  }
  if (!r.ok) throw new Error(`QLever: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  return j.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}
const qid = (uri) => uri.slice(uri.lastIndexOf('/') + 1).replace(/>$/, '');

// ---- language ------------------------------------------------------------------

const cldr = SOURCES.cldr.endpoint;
const territoryInfo = (await get(`${cldr}/cldr-core@${SOURCES.cldr.version}/supplemental/territoryInfo.json`, { cache: 'territoryInfo.json' }))
  .supplemental.territoryInfo;
const likely = (await get(`${cldr}/cldr-core@${SOURCES.cldr.version}/supplemental/likelySubtags.json`, { cache: 'likelySubtags.json' }))
  .supplemental.likelySubtags;

const languageNames = (await get(`${cldr}/cldr-localenames-full@${SOURCES.cldr.version}/main/en/languages.json`, { cache: 'languages-en.json' }))
  .main.en.localeDisplayNames.languages;

// Who speaks what, for the country panel: CLDR's share of the population speaking each
// language. People speak several, so the shares overlap rather than add up to 100.
function spoken(code) {
  const t = territoryInfo[code.toUpperCase()];
  return Object.entries(t?.languagePopulation || {})
    .map(([lang, v]) => ({
      name: languageNames[lang] || languageNames[lang.split('_')[0]] || lang,
      pct: Number(v._populationPercent),
      ...(v._officialStatus ? { official: v._officialStatus.replace(/_/g, ' ') } : {}),
    }))
    .filter((l) => l.pct >= 1)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 8);
}

// CLDR spells variants with an underscore in territoryInfo and a hyphen in its locales.
const localeOf = (lang) => lang.replace(/_/g, '-');
const territoryNames = new Map();
async function namesIn(lang) {
  if (!territoryNames.has(lang)) {
    const j = await get(`${cldr}/cldr-localenames-full@${SOURCES.cldr.version}/main/${localeOf(lang)}/territories.json`,
      { cache: `territories-${lang}.json` });
    territoryNames.set(lang, j ? Object.values(j.main)[0].localeDisplayNames.territories : null);
  }
  return territoryNames.get(lang);
}
function scriptOf(lang) {
  const [base, script] = lang.split('_');
  if (script) return script;
  const full = likely[base] || likely[`und_${base}`];
  return full ? full.split(/[-_]/)[1] : 'Latn';
}

// Wikidata's label codes for a CLDR language, best first.
function wdLangs(lang) {
  switch (lang) {
    case 'zh': return ['zh-hans', 'zh-cn', 'zh'];
    case 'zh_Hant': return ['zh-hant', 'zh-tw', 'zh-hk', 'zh'];
    case 'sr': return ['sr-ec', 'sr'];
    case 'sr_Latn': return ['sr-el', 'sh'];
    case 'no': case 'nb': return ['nb', 'no'];
    default: return [lang.split('_')[0]];
  }
}

// The most-spoken official language that CLDR has a locale for (a language without one
// can't name the country). An override wins.
async function languageFor(code) {
  const forced = overrides.language?.[code];
  if (forced) return forced.lang || forced;
  const t = territoryInfo[code.toUpperCase()];
  if (!t) return null;
  const langs = Object.entries(t.languagePopulation || {})
    .filter(([, v]) => v._officialStatus === 'official' || v._officialStatus === 'de_facto_official')
    .sort((a, b) => Number(b[1]._populationPercent) - Number(a[1]._populationPercent));
  for (const [lang] of langs) {
    const names = await namesIn(lang);
    if (names && names[code.toUpperCase()]) return lang;
  }
  return null;
}

// ---- largest city ----------------------------------------------------------------

const zip = `${CACHE}/cities15000.zip`;
if (!existsSync(zip)) {
  const r = await fetch(SOURCES.geonames.endpoint, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`GeoNames: HTTP ${r.status}`);
  writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
}
const citiesTxt = execFileSync('unzip', ['-p', zip, 'cities15000.txt'], { maxBuffer: 1 << 28 }).toString('utf8');
// Sections, historical and abandoned places are not cities in their own right.
const SKIP_FEATURE = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH']);
const largest = new Map();
for (const line of citiesTxt.split('\n')) {
  const f = line.split('\t');
  if (f.length < 15 || SKIP_FEATURE.has(f[7])) continue;
  const code = f[8].toLowerCase(), pop = Number(f[14]) || 0;
  if (!largest.has(code) || pop > largest.get(code).pop) largest.set(code, { geonames: f[0], name: f[1], pop });
}
if (largest.size < 200) throw new Error(`only ${largest.size} countries in GeoNames — refusing`);

// ---- people ------------------------------------------------------------------------

const isoRows = await sparql('SELECT ?c ?iso WHERE { ?c wdt:P297 ?iso }');
const isoOf = new Map(isoRows.map((r) => [qid(r.c), r.iso.toLowerCase()]));
// Items Wikidata uses as a place's country that carry no ISO code of their own.
for (const [q, iso] of Object.entries(overrides.countryItems || {})) isoOf.set(q, iso);

const peopleRows = await sparql(`SELECT ?p ?n ?bc WHERE {
  ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?n . FILTER(?n >= ${MIN_SITELINKS})
  ?p wdt:P19 ?place . ?place wdt:P17 ?bc .
}`);
if (peopleRows.length < 20000) throw new Error(`only ${peopleRows.length} people — refusing`);
// Asked separately: QLever's GROUP_CONCAT drops IRIs without a word.
const citRows = await sparql(`SELECT ?p ?cit WHERE {
  ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?n . FILTER(?n >= ${MIN_SITELINKS})
  ?p wdt:P27 ?cit .
}`);
const citizenOf = new Map();
for (const r of citRows) {
  const iso = isoOf.get(qid(r.cit));
  if (!iso) continue;
  const p = qid(r.p);
  if (!citizenOf.has(p)) citizenOf.set(p, new Set());
  citizenOf.get(p).add(iso);
}

const born = new Map();
for (const r of peopleRows) {
  const code = isoOf.get(qid(r.bc));
  if (!code) continue;
  const p = qid(r.p);
  // Born abroad to another modern state (Orwell in India, Tolkien in South Africa):
  // citizenship of some ISO country, none of them this one.
  const cits = citizenOf.get(p);
  const foreign = !!cits && !cits.has(code);
  if (!born.has(code)) born.set(code, new Map());
  const prev = born.get(code).get(p);
  if (!prev || (prev.foreign && !foreign)) born.get(code).set(p, { qid: p, fame: Number(r.n), foreign });
}

// ---- assemble ----------------------------------------------------------------------

const countries = {};
const pending = [];
// Why each entity is missing, printed at the end: the pool shrinks silently otherwise.
const dropped = [];
for (const [code, e] of Object.entries(entities)) {
  if (e.type === 'aggregate') continue;
  const lang = await languageFor(code);
  if (!lang) { dropped.push(`${code} no language`); continue; }
  const names = await namesIn(lang);
  const native = overrides.language?.[code]?.name || names?.[code.toUpperCase()];
  if (!native) { dropped.push(`${code} no ${lang} name`); continue; }
  const cityOverride = overrides.cities?.[code];
  const city = cityOverride ? { qid: cityOverride.qid, note: cityOverride.note } : largest.get(code) ? { ...largest.get(code) } : null;
  const ranked = [...(born.get(code)?.values() || [])].sort((a, b) => b.fame - a.fame);
  const candidates = ranked.filter((c) => !c.foreign).slice(0, CANDIDATES)
    .map((c) => (exclude.has(c.qid) ? { ...c, excluded: exclude.get(c.qid) } : c));
  countries[code] = { lang, script: scriptOf(lang), name: { native, en: e.name }, city, candidates, personOverride: overrides.people?.[code] || null };
  pending.push(code);
}

// Cities found by GeoNames id need their Wikidata item for the labels.
const gnIds = pending.map((c) => countries[c].city).filter((c) => c && c.geonames && !c.qid).map((c) => c.geonames);
const gnRows = await sparql(`SELECT ?c ?gn ?n WHERE { VALUES ?gn { ${gnIds.map((g) => `"${g}"`).join(' ')} } ?c wdt:P1566 ?gn ; wikibase:sitelinks ?n }`);
const gnItem = new Map();
for (const r of gnRows) {
  const best = gnItem.get(r.gn);
  if (!best || Number(r.n) > best.n) gnItem.set(r.gn, { qid: qid(r.c), n: Number(r.n) });
}
for (const code of pending) {
  const c = countries[code].city;
  if (c && c.geonames && !c.qid && gnItem.has(c.geonames)) c.qid = gnItem.get(c.geonames).qid;
}
// Not every city's item carries its GeoNames id (São Paulo, Zürich): match the name
// within the country instead, best-known item first.
const countryItem = new Map(isoRows.map((r) => [r.iso.toLowerCase(), qid(r.c)]));
const unmatched = pending.filter((c) => countries[c].city && !countries[c].city.qid && countryItem.has(c));
if (unmatched.length) {
  const pairs = unmatched.flatMap((c) => ['en', 'mul'].map((l) =>
    `("${countries[c].city.name.replace(/"/g, '')}"@${l} wd:${countryItem.get(c)})`)).join(' ');
  const rows = await sparql(`SELECT ?name ?cq ?c ?n WHERE { VALUES (?name ?cq) { ${pairs} }
    ?c rdfs:label ?name ; wdt:P17 ?cq ; wikibase:sitelinks ?n }`);
  const byName = new Map();
  for (const r of rows) {
    const key = `${r.name}|${qid(r.cq)}`;
    if (!byName.has(key) || Number(r.n) > byName.get(key).n) byName.set(key, { qid: qid(r.c), n: Number(r.n) });
  }
  for (const code of unmatched) {
    const hit = byName.get(`${countries[code].city.name}|${countryItem.get(code)}`);
    if (hit) countries[code].city.qid = hit.qid;
  }
}

// Every label we might show, in one query.
const items = new Set();
const wantLangs = new Set(['en', 'mul']);
for (const code of pending) {
  const k = countries[code];
  wdLangs(k.lang).forEach((l) => wantLangs.add(l));
  if (k.city?.qid) items.add(k.city.qid);
  k.candidates.forEach((c) => items.add(c.qid));
  if (k.personOverride) items.add(k.personOverride.qid);
}
const labels = new Map();
const itemList = [...items];
for (let i = 0; i < itemList.length; i += 2000) {
  const rows = await sparql(`SELECT ?i ?l ?lang WHERE { VALUES ?i { ${itemList.slice(i, i + 2000).map((q) => `wd:${q}`).join(' ')} }
    ?i rdfs:label ?l . BIND(LANG(?l) AS ?lang) FILTER(?lang IN (${[...wantLangs].map((l) => `"${l}"`).join(', ')})) }`);
  for (const r of rows) {
    const q = qid(r.i);
    if (!labels.has(q)) labels.set(q, {});
    labels.get(q)[r.lang] = r.l;
  }
}

const english = (q) => labels.get(q)?.en || labels.get(q)?.mul || null;
// The label in the card's language. Falling back to the shared or English spelling is
// harmless in a Latin-script language (names are spelt alike) and is flagged otherwise.
function nativeLabel(q, lang, script) {
  const l = labels.get(q) || {};
  for (const w of wdLangs(lang)) if (l[w]) return { text: l[w], fallback: false };
  const any = l.mul || l.en;
  return any ? { text: any, fallback: script !== 'Latn' } : null;
}

const out = {};
let fallbacks = 0;
for (const code of pending) {
  const k = countries[code];
  const city = k.city?.qid && nativeLabel(k.city.qid, k.lang, k.script);
  const cityEn = k.city?.qid ? english(k.city.qid) : null;
  if (!city || !(cityEn || k.city.name)) { dropped.push(`${code} no city${k.city ? ` (${k.city.name || k.city.qid})` : ''}`); continue; }

  let person = null;
  if (k.personOverride) {
    const lab = nativeLabel(k.personOverride.qid, k.lang, k.script);
    if (lab) person = { qid: k.personOverride.qid, native: lab.text, en: english(k.personOverride.qid), fallback: lab.fallback || undefined, override: k.personOverride.note || true };
  }
  if (!person) {
    // Best-known eligible candidate written in the card's own language; failing that,
    // the best-known eligible one at all.
    const eligible = k.candidates.filter((c) => !c.excluded && english(c.qid));
    const pick = eligible.find((c) => !nativeLabel(c.qid, k.lang, k.script)?.fallback) || eligible[0];
    if (pick) {
      const lab = nativeLabel(pick.qid, k.lang, k.script);
      person = { qid: pick.qid, native: lab.text, en: english(pick.qid), fame: pick.fame, fallback: lab.fallback || undefined };
    }
  }
  if (!person) { dropped.push(`${code} no person (${k.candidates.length} candidates)`); continue; }
  if (city.fallback || person.fallback) fallbacks++;

  out[code] = {
    lang: k.lang,
    script: k.script,
    languages: spoken(code),
    name: k.name,
    city: {
      qid: k.city.qid,
      native: city.text,
      en: cityEn || k.city.name,
      ...(k.city.pop ? { pop: k.city.pop } : {}),
      ...(city.fallback ? { fallback: true } : {}),
      ...(k.city.note ? { override: k.city.note } : {}),
    },
    person,
    // The next ones down, for the audit: who would be picked if the pick were struck.
    candidates: k.candidates.map((c) => ({ qid: c.qid, en: english(c.qid), fame: c.fame, ...(c.excluded ? { excluded: c.excluded } : {}) })),
  };
}

const n = Object.keys(out).length;
if (n < 170) throw new Error(`only ${n} countries complete — refusing to ship that`);
writeFileSync(OUT, `${JSON.stringify({ cldr: SOURCES.cldr.version, countries: out }, null, 1)}\n`);
const sovereignGaps = dropped.filter((d) => entities[d.split(' ')[0]]?.type === 'sovereign');
if (sovereignGaps.length) console.log(`  sovereign states left out: ${sovereignGaps.join('; ')}`);
console.log(`Wrote ${OUT}: ${n} countries, ${fallbacks} with a clue not in the card's own script`);

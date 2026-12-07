// Build data/thanks.json — "thank you" in each language In Their Own Words shows, keyed
// by the CLDR language codes data/native.json uses.
//
// Source: Wiktionary's translation table for "thank you", read through kaikki.org's
// machine-readable extract. Wikidata lexemes were tried first and cover a dozen
// languages; Wiktionary covers hundreds. It is CC BY-SA, so this file is kept apart
// from native.json (CC0 inputs) and carries the share-alike on its own.
//
// Every language a card is written in must have one; every other language in
// data/languages.json gets one where Wiktionary has it. A non-Latin word keeps
// Wiktionary's romanisation, so a reader can say it.
//
// Usage: node scripts/build-thanks.mjs [outPath]   (run after build-native and build-languages)
import { readFileSync, writeFileSync } from 'node:fs';
import { SOURCES } from './lib/provenance.mjs';

const OUT = process.argv[2] || 'data/thanks.json';
const native = JSON.parse(readFileSync('data/native.json', 'utf8')).countries;
const spoken = Object.keys(JSON.parse(readFileSync('data/languages.json', 'utf8')).languages);
const overrides = JSON.parse(readFileSync('data/native-overrides.json', 'utf8')).thanks || {};

const r = await fetch(SOURCES.wiktionary.endpoint, { headers: { 'User-Agent': 'geo-draw-the-world/1.0 (hobby project)' } });
if (!r.ok) throw new Error(`kaikki: HTTP ${r.status}`);
const entries = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
const translations = entries.filter((e) => e.pos === 'intj').flatMap((e) => e.translations || []).filter((t) => t.word);
if (translations.length < 200) throw new Error(`only ${translations.length} translations — refusing`);

// Where Wiktionary files a language under another code, and which script tag to take.
const SOURCE_OF = {
  sr: { code: 'sh', tag: 'Cyrillic' },
  sr_Latn: { code: 'sh', tag: 'Latin' },
  bs: { code: 'sh', tag: 'Latin' },
  hr: { code: 'sh', tag: 'Latin' },
  mn: { code: 'mn', tag: 'Cyrillic' },
  nb: { code: 'nb' },
  no: { code: 'nb' },
};
// Dictionary marks a learner needs and a sign never shows: stress accents in the
// Slavic entries, vowel points in the Arabic-script ones.
const STRESS = /[\u0300\u0301]/g;
const HARAKAT = /[\u064B-\u0652\u0670]/g;
const clean = (code, word) => {
  let w = word.split(' /')[0].trim();
  if (['ru', 'uk', 'be', 'bg', 'sh', 'sl', 'mk'].includes(code)) w = w.normalize('NFD').replace(STRESS, '').normalize('NFC');
  if (['ar', 'fa', 'ur', 'ps'].includes(code)) w = w.replace(HARAKAT, '');
  return w;
};
// Scripts with capitals read better as a phrase: "Tack", "Спасибо".
const capital = (w) => (/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u.test(w) ? w[0].toLocaleUpperCase() + w.slice(1) : w);

const out = {};
const missing = [];
const cardLangs = new Set(Object.values(native).map((c) => c.lang));
// English cards are never asked (their names match the answer), and English needs no translation.
for (const lang of [...new Set([...cardLangs, ...spoken])].filter((l) => l !== 'en').sort()) {
  if (overrides[lang]) {
    const o = overrides[lang];
    out[lang] = { text: o.text, ...(o.roman ? { roman: o.roman } : {}), ...(o.note ? { note: o.note } : {}) };
    continue;
  }
  const src = SOURCE_OF[lang] || { code: lang.split('_')[0] };
  const forLang = translations.filter((t) => t.code === src.code);
  // The first plain entry: no register or dialect tag, unless a script tag is wanted.
  const hit = src.tag
    ? forLang.find((t) => (t.tags || []).includes(src.tag))
    : forLang.find((t) => !t.tags?.length) || forLang[0];
  if (!hit) { if (cardLangs.has(lang)) missing.push(lang); continue; }
  const text = capital(clean(src.code, hit.word));
  const latin = /^[\p{Script=Latin}\p{P}\s]+$/u.test(text);
  out[lang] = { text, ...(hit.roman && !latin ? { roman: hit.roman } : {}) };
}
if (missing.length) console.log(`  no "thank you" for card languages: ${missing.join(', ')} (add them under "thanks" in data/native-overrides.json)`);
writeFileSync(OUT, `${JSON.stringify({ thanks: out }, null, 1)}\n`);
console.log(`Wrote ${OUT}: ${Object.keys(out).length} languages, ${Object.values(out).filter((t) => t.roman).length} romanised`);

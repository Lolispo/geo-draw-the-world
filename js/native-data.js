// data/native.json (each country's own name, largest city and famous person, in its own
// language) with "thank you" from data/thanks.json folded into each country.
import { loadJson } from './load-json.js';

// Pure, so the tests can build the same shape from the files on disk.
export function withThanks(countries, thanks) {
  const out = {};
  for (const [code, c] of Object.entries(countries || {})) out[code] = { ...c, thanks: thanks?.[c.lang]?.text || null, thanksRoman: thanks?.[c.lang]?.roman || null };
  return out;
}

export async function loadNative() {
  try {
    const [n, t] = await Promise.all([loadJson('data/native.json'), loadJson('data/thanks.json').catch(() => ({}))]);
    return withThanks(n.countries, t.thanks);
  } catch {
    // Only In Their Own Words and the languages breakdown read it; an empty set leaves
    // that game with no questions and everything else untouched.
    return {};
  }
}

// data/languages.json (who speaks each language, and its own name) with "thank you".
export async function loadLanguages() {
  try {
    const [l, t] = await Promise.all([loadJson('data/languages.json'), loadJson('data/thanks.json').catch(() => ({}))]);
    return { languages: l.languages, thanks: t.thanks || {} };
  } catch {
    return { languages: {}, thanks: {} };
  }
}

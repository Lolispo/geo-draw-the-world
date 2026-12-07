// In Their Own Words: a country's own name, its largest city, its most famous person and
// "thank you", all in its own language, and six countries to pick from. data/native.json.
import { pick, sample, shuffle } from '../rng.js';
import { inFamBand } from './fam.js';

export const OPTIONS = 6;
// At most this many options share the card's language, the answer included, so
// recognising the language narrows it down without settling it.
export const MAX_SAME_LANGUAGE = 4;
// How many same-language decoys each band asks for, before the cap and what exists.
const SAME_BY_BAND = { gentle: [0, 1], easy: [1, 2], medium: [2, 3], hard: [3, 3] };

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/&/g, 'and').replace(/\bst\.?\s/g, 'saint ').replace(/[^\p{L}\p{N}]/gu, '');

// The country's own name answers the question when it is the English name, or holds it
// (Congo-Brazzaville, Republica Moldova). Those countries are never asked.
export function nameGivesAway(native, english) {
  const a = fold(native), b = fold(english);
  return !!a && !!b && (a.includes(b) || b.includes(a));
}

export const askable = (qd, code) => {
  const c = qd.raw.native?.[code];
  return !!c && !!c.thanks && !nameGivesAway(c.name.native, qd.name(code));
};

export function generate(rng, band, qd, { maxFam } = {}) {
  const native = qd.raw.native || {};
  const usable = qd.pool.filter((c) => native[c] && (!maxFam || qd.familiar(c, maxFam)));
  const cands = inFamBand(qd, usable.filter((c) => askable(qd, c)), band);
  if (!cands.length) return null;
  const ans = pick(rng, cands);
  const card = native[ans];

  const others = usable.filter((c) => c !== ans);
  const same = others.filter((c) => native[c].lang === card.lang);
  const diff = others.filter((c) => native[c].lang !== card.lang);
  // Other-language options come from the neighbourhood first, same script or same
  // continent, so the script alone doesn't single the answer out.
  const near = diff.filter((c) => native[c].script === card.script || qd.continent(c) === qd.continent(ans));
  const far = diff.filter((c) => !near.includes(c));
  const [lo, hi] = SAME_BY_BAND[band];
  const want = Math.min(lo + Math.floor(rng() * (hi - lo + 1)), MAX_SAME_LANGUAGE - 1, same.length);
  const rest = OPTIONS - 1 - want;
  const fromNear = sample(rng, near, rest);
  const decoys = [...sample(rng, same, want), ...fromNear, ...sample(rng, far, rest - fromNear.length)];
  if (decoys.length < OPTIONS - 1) return null;
  const codes = shuffle(rng, [ans, ...decoys]);

  return {
    type: 'native',
    prompt: 'Which country is this?',
    native: {
      lang: card.lang.replace(/_/g, '-'),
      name: card.name.native,
      nameEn: qd.name(ans),
      city: card.city.native,
      cityEn: card.city.en,
      cityQid: card.city.qid,
      person: card.person.native,
      personEn: card.person.en,
      personQid: card.person.qid,
      thanks: card.thanks,
      thanksRoman: card.thanksRoman,
    },
    choices: codes.map((c) => ({ label: qd.name(c), code: c })),
    flagsShown: true,
    // Each option's own name, shown once answered: the thing the round teaches.
    figures: codes.map((c) => native[c].name.native),
    figureLangs: codes.map((c) => native[c].lang.replace(/_/g, '-')),
    answer: codes.indexOf(ans),
    reveal: qd.name(ans),
    codes,
    band,
    measure: qd.famRank(ans),
  };
}

import { makeRng, pick } from './rng.js';
import { makeQuizData } from './data.js';
import { BANDS } from './bands.js';
import { GENERATORS } from './generators/index.js';

export const DAILY_CURVE = ['gentle', 'easy', 'easy', 'medium', 'hard'];
export const ROUND_SIZE = 5;
// Types that would feel like the same question twice in one round.
const FAMILY = { outline: 'shape', insert: 'order' };
// Single rounds of the app's own games. Each question of a round draws from these or from
// the plain types with even odds, so the number of games varies from round to round.
export const GAME_TYPES = ['mix', 'flag-missing', 'order', 'insert', 'top-pick', 'flag-pie', 'native'];
// The first daily with a game question. Earlier dailies must build exactly as they did
// when they were played, so a deploy never rewrites a day someone is half-way through.
export const GAMES_FROM = '2026-11-28';
// A type added later joins the daily from its own date, for the same reason: adding it
// must not change a daily that is already scheduled.
export const TYPE_FROM = { 'flag-pie': '2026-11-29', native: '2026-12-18', neighbour: '2026-12-19' };
// Dailies before this hold exactly one game question, in a random slot.
export const EVEN_MIX_FROM = '2026-12-18';
const startedBy = (day) => (t) => !TYPE_FROM[t] || (day != null && day >= TYPE_FROM[t]);
export const gameTypesOn = (day) => GAME_TYPES.filter(startedBy(day));
const family = (t) => FAMILY[t] || t;
const MIX = {
  easy: { gentle: 25, easy: 35, medium: 25, hard: 15 },
  hard: { gentle: 5, easy: 20, medium: 40, hard: 35 },
};
const FAMILIAR = 80;
const ATTEMPTS = 30;

function drawBand(rng, weights) {
  let r = rng() * 100;
  for (const b of BANDS) { r -= weights[b]; if (r < 0) return b; }
  return 'hard';
}

// Bands nearest first, for a slot whose own band can't be filled.
const fallbackBands = (band) => {
  const i = BANDS.indexOf(band);
  return BANDS.slice().sort((a, b) => Math.abs(BANDS.indexOf(a) - i) - Math.abs(BANDS.indexOf(b) - i));
};

export function buildRound({ seed, mode, day }, raw, { territories = false } = {}) {
  const daily = mode === 'daily';
  // Everyone gets the same daily, whatever their territories setting.
  const qd = makeQuizData(raw, { territories: daily ? false : territories, mode, day });
  const rng = makeRng(seed);
  const used = {};
  const seen = new Set();
  const slots = daily ? DAILY_CURVE.slice() : Array.from({ length: ROUND_SIZE }, () => drawBand(rng, MIX[mode]));
  if (!daily) slots.sort((a, b) => BANDS.indexOf(a) - BANDS.indexOf(b));
  const gamesOn = !daily || (day != null && day >= GAMES_FROM);
  const evenMix = !daily || (day != null && day >= EVEN_MIX_FROM);
  const gameSlot = gamesOn && !evenMix ? Math.floor(rng() * slots.length) : -1;
  const allTypes = Object.keys(GENERATORS);
  const plainTypes = allTypes.filter((t) => !GAME_TYPES.includes(t) && (!daily || startedBy(day)(t)));
  const gameTypes = daily ? gameTypesOn(day) : GAME_TYPES;

  const tryBand = (band, types) => {
    // Easy is well-known countries throughout; the daily only in its gentle/easy slots.
    const maxFam = mode === 'easy' || (daily && (band === 'gentle' || band === 'easy')) ? FAMILIAR : undefined;
    for (let i = 0; i < ATTEMPTS; i++) {
      const open = types.filter((t) => !used[family(t)]);
      if (!open.length) return null;
      const type = pick(rng, open);
      const q = GENERATORS[type](rng, band, qd, { maxFam });
      if (!q || seen.has(q.prompt + q.reveal)) continue;
      return q;
    }
    return null;
  };

  const out = [];
  for (const [i, band] of slots.entries()) {
    let q = null;
    const isGame = evenMix ? rng() < 0.5 : i === gameSlot;
    // A game slot falls back to an ordinary question rather than leave a gap.
    const lists = isGame ? [gameTypes, plainTypes] : [plainTypes];
    for (const types of lists) {
      for (const b of fallbackBands(band)) {
        q = tryBand(b, types);
        if (q) break;
      }
      if (q) break;
    }
    if (!q) continue;
    used[family(q.type)] = true;
    seen.add(q.prompt + q.reveal);
    out.push(q);
  }
  return out;
}

// A round of one question type, for the menu games in packs.js. No two questions share
// an answer, or a flag, which is what makes ten of one type feel like a game rather
// than a rerun.
export function buildTypeRound({ seed, type, size, mix, opts = {} }, raw, { territories = false } = {}) {
  const qd = makeQuizData(raw, { territories });
  const rng = makeRng(seed);
  const gen = GENERATORS[type];
  const bands = Array.from({ length: size }, () => drawBand(rng, mix))
    .sort((a, b) => BANDS.indexOf(a) - BANDS.indexOf(b));
  const seen = new Set();
  const out = [];
  for (const band of bands) {
    let q = null;
    // A round that skips seen countries stays inside its own bands, so running out of
    // the familiar ones ends the cycle instead of reaching for obscure ones.
    for (const b of fallbackBands(band).filter((x) => !opts.avoid || mix[x])) {
      for (let i = 0; i < ATTEMPTS && !q; i++) {
        const c = gen(rng, b, qd, { ...opts });
        if (c && !seen.has(c.reveal) && !(c.flag && seen.has(`flag:${c.flag}`))) q = c;
      }
      if (q) break;
    }
    if (!q) continue;
    seen.add(q.reveal);
    if (q.flag) seen.add(`flag:${q.flag}`);
    out.push(q);
  }
  return out;
}

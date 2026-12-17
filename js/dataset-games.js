// Which games may use which dataset. Every game asks here, and About → Games draws this
// table, so what the screen says is what the games do. A dataset missing here is used by
// nothing but the Data Explorer, which shows them all.

// Games built on a dataset. `full` ones are their own screen; the rest are one quiz question.
export const GAMES = {
  rank: { label: 'Rank the World', full: true },
  top10: { label: 'Top 10 / Bottom 10', full: true },
  bigger: { label: 'Which of two' },
  'odd-one': { label: 'Most or least of four' },
  'best-in-group': { label: 'Best in a group' },
  order: { label: 'Put in order' },
  insert: { label: 'Where does it go' },
  'top-pick': { label: 'Pick the top 3' },
  combo: { label: 'Two together' },
  slider: { label: 'Guess the number' },
  first: { label: 'Who was first' },
};

const COMPARE = ['bigger', 'odd-one', 'best-in-group', 'order', 'insert', 'top-pick'];
const FULL = ['rank', 'top10'];

// on: used everywhere. hard: only in the hard quiz, never in the daily or the easy one.
// off: why a game that could use it does not. since: the first daily it may appear in, so
// a daily already played never changes.
export const DATASET_GAMES = {
  'gdp-nominal': { on: [...FULL, ...COMPARE, 'combo'] },
  population: { on: [...FULL, ...COMPARE, 'combo'] },
  'gdp-per-capita': { on: [...FULL, ...COMPARE] },
  'land-area': { on: [...FULL, ...COMPARE, 'combo'] },
  'life-expectancy': { on: [...FULL, ...COMPARE, 'slider'] },
  exports: { on: [...FULL, ...COMPARE, 'combo'] },
  urbanization: { on: [...FULL, ...COMPARE, 'slider'] },
  'export-share-gdp': { on: [...FULL, ...COMPARE], hard: ['slider'] },
  'independence-year': { on: [...FULL, 'first'] },
  'elec-nuclear-pct': { on: [...COMPARE, 'slider'], off: { rank: 'Most countries are at 0%', top10: 'Most countries are at 0%' } },
  'elec-coal-pct': { on: [...COMPARE, 'slider'], off: { rank: 'Most countries are at 0%', top10: 'Most countries are at 0%' } },
  'elec-renewable-pct': { on: [...FULL, ...COMPARE, 'slider'] },
  borders: {
    on: ['top10', 'bigger', 'slider'],
    off: Object.fromEntries(['rank', 'odd-one', 'best-in-group', 'order', 'insert', 'top-pick']
      .map((g) => [g, 'Too many countries tie'])),
    since: '2026-12-19',
  },
};

// Dailies before this used the hard-only pairs too.
export const HARD_ONLY_FROM = '2026-12-19';

// `mode` is the quiz mode ('daily' | 'easy' | 'hard'); without one, anything the game can
// ever use is allowed.
export function allows(id, game, { mode = null, day = null } = {}) {
  const row = DATASET_GAMES[id];
  if (!row) return false;
  const reached = (from) => day != null && day >= from;
  if (mode === 'daily' && row.since && !reached(row.since)) return false;
  if (row.on.includes(game)) return true;
  if (!row.hard?.includes(game)) return false;
  return mode === null || mode === 'hard' || (mode === 'daily' && !reached(HARD_ONLY_FROM));
}

const WHY_OFF = {
  combo: 'Only amounts can be added together',
  slider: 'No scale with clear ends to slide along',
  first: 'Only for years',
};
const YEARS = 'A year is earlier or later, not more or less';

export function whyOff(id, game) {
  const row = DATASET_GAMES[id];
  if (row?.off?.[game]) return row.off[game];
  if (id === 'independence-year' && game !== 'slider') return YEARS;
  return WHY_OFF[game] || 'Not set up';
}

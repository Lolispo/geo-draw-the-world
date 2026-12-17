// About → Games: which data each game uses, and what every game and quick question is.
// Read from what the games themselves ask, so it cannot fall behind.
import { getDatasetList } from './datasets.js';
import { GAMES, allows, whyOff } from './dataset-games.js';
import { QUESTION_TYPES, FULL_GAMES } from './quiz/types.js';
import { setTip } from './tip.js';

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text ?? '' });

function describe(game) {
  const { label, full } = GAMES[game];
  if (full) return [[label, 'note-tip-head'], [FULL_GAMES[label].how]];
  const q = QUESTION_TYPES[game];
  return [[q.label, 'note-tip-head'], [q.how], [`“${q.example}”`, 'note-tip-also']];
}

function cell(id, game) {
  if (!allows(id, game)) return setTip(el('td', 'is-no', '–'), () => [['Not used', 'note-tip-head'], [whyOff(id, game)]]);
  if (!allows(id, game, { mode: 'easy' })) {
    return setTip(el('td', 'is-hard', 'Hard quiz'), () => [['Hard quiz only', 'note-tip-head'], ['Too hard to know, so it is never in the daily or the easy quiz']]);
  }
  return el('td', 'is-yes', '✓');
}

function matrix() {
  const t = el('table', 'coverage-table games-table is-matrix');
  const ids = Object.keys(GAMES);
  const full = ids.filter((g) => GAMES[g].full).length;
  const head = t.createTHead();
  const groups = head.insertRow();
  groups.className = 'games-groups';
  const group = (text, span) => Object.assign(el('th', '', text), { colSpan: span });
  groups.append(el('th'), group('Full games', full), group('Quick questions', ids.length - full));
  const row = head.insertRow();
  row.append(el('th', '', 'Data'), ...ids.map((g) => setTip(el('th', '', GAMES[g].label), () => describe(g))));
  const body = t.createTBody();
  for (const d of getDatasetList()) {
    const r = body.insertRow();
    r.append(el('td', '', d.name), ...ids.map((g) => cell(d.id, g)));
  }
  for (const r of t.rows) r.cells[r.className === 'games-groups' ? 2 : full + 1].classList.add('is-divide');
  return t;
}

function listing(heads, rows) {
  const t = el('table', 'coverage-table games-table is-listing');
  t.createTHead().insertRow().append(...heads.map((h) => el('th', '', h)));
  const body = t.createTBody();
  for (const cells of rows) body.insertRow().append(...cells.map((c) => {
    const td = el('td');
    td.append(c);
    return td;
  }));
  return t;
}

export function renderGamesOverview(list) {
  list.append(el('h3', 'games-head', 'Which numbers each game uses'),
    el('div', 'explore-blurb', 'Hover a game to see what it is, and a – to see why it is not used'), matrix());

  const types = Object.values(QUESTION_TYPES);
  list.append(el('h3', 'games-head', 'Quick questions, in the daily and the Random Quiz'),
    listing(['Question', 'What you do', 'Example', 'Made from', 'Short version of'],
      types.map((q) => [q.label, q.how, q.example, q.data, q.from || ''])));

  list.append(el('h3', 'games-head', 'Full games'),
    listing(['Game', 'What you do', 'Its quick questions'], Object.entries(FULL_GAMES).map(([name, g]) => [
      Object.assign(el('a', 'games-link', name), { href: g.route }),
      g.how,
      types.filter((q) => q.from === name).map((q) => q.label).join(', ') || 'None yet',
    ])));
}

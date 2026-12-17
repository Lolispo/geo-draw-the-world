import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DATASET_GAMES, GAMES, HARD_ONLY_FROM, allows, whyOff } from '../../js/dataset-games.js';
import { QUESTION_TYPES, FULL_GAMES } from '../../js/quiz/types.js';
import { GENERATORS } from '../../js/quiz/generators/index.js';
import { PHRASES } from '../../js/quiz/phrases.js';
import { buildRound, TYPE_FROM } from '../../js/quiz/round.js';
import { dailySeed } from '../../js/quiz/daily.js';
import { makeQuizData } from '../../js/quiz/data.js';
import { checkQuestion } from '../../js/quiz/audit.js';
import * as neighbour from '../../js/quiz/generators/neighbour.js';
import { loadRaw } from './fixtures.mjs';
import { sweep, assertShape } from './helpers.mjs';

const raw = loadRaw();
const days = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10));
const daily = (day) => buildRound({ seed: dailySeed(day), mode: 'daily', day }, raw);

test('the table covers every dataset and only names real games', () => {
  assert.deepEqual(Object.keys(DATASET_GAMES).sort(), raw.datasets.datasets.map((d) => d.id).sort());
  for (const [id, row] of Object.entries(DATASET_GAMES)) {
    for (const g of [...row.on, ...(row.hard || []), ...Object.keys(row.off || {})]) assert.ok(GAMES[g], `${id}: ${g}`);
    for (const g of Object.keys(row.off || {})) assert.ok(!allows(id, g), `${id} is off for ${g} and on`);
    for (const g of Object.keys(GAMES)) if (!allows(id, g)) assert.notEqual(whyOff(id, g), 'Not set up', `${id}: ${g}`);
  }
});

test('the table agrees with the data', () => {
  for (const d of raw.datasets.datasets) {
    assert.equal(allows(d.id, 'combo'), !!d.summable, d.id);
    if (d.rankable === false) assert.ok(!allows(d.id, 'rank') && !allows(d.id, 'top10'), d.id);
    if (allows(d.id, 'bigger')) assert.ok(PHRASES[d.id]?.two, d.id);
    if (allows(d.id, 'odd-one')) assert.ok(PHRASES[d.id].most && PHRASES[d.id].least, d.id);
  }
});

test('every question type is in the overview', () => {
  assert.deepEqual(Object.keys(QUESTION_TYPES).sort(), Object.keys(GENERATORS).sort());
  for (const [id, q] of Object.entries(QUESTION_TYPES)) {
    assert.ok(q.how && q.example, id);
    if (q.from) assert.ok(FULL_GAMES[q.from], id);
    if (GAMES[id]) assert.equal(GAMES[id].label, q.label);
  }
  for (const g of Object.values(GAMES)) if (g.full) assert.ok(FULL_GAMES[g.label], g.label);
});

test('the 18 December daily builds as it did before borders', () => {
  const want = JSON.parse(readFileSync(new URL('./daily-even-mix-snapshot.json', import.meta.url), 'utf8'));
  for (const [day, qs] of Object.entries(want)) assert.deepEqual(daily(day).map((q) => `${q.prompt} | ${q.reveal}`), qs, day);
});

test('exports as a share of GDP is a scale only in the hard quiz', () => {
  const isIt = (q) => q.type === 'slider' && q.dataset === 'export-share-gdp';
  for (const day of days(HARD_ONLY_FROM, 400)) assert.ok(!daily(day).some(isIt), day);
  let hard = 0;
  for (let s = 1; s <= 400; s++) {
    assert.ok(!buildRound({ seed: s, mode: 'easy' }, raw).some(isIt), `easy ${s}`);
    hard += buildRound({ seed: s, mode: 'hard' }, raw).filter(isIt).length;
  }
  assert.ok(hard > 0);
});

test('border questions join the daily on their date', () => {
  const isIt = (q) => q.type === 'neighbour' || q.dataset === 'borders';
  for (const day of days('2026-11-27', 22)) assert.ok(!daily(day).some(isIt), day);
  assert.ok(days(TYPE_FROM.neighbour, 60).some((day) => daily(day).some(isIt)));
});

test('borders agree both ways and name every overseas one', () => {
  const b = raw.borders;
  for (const [c, { neighbours, via = {} }] of Object.entries(b)) {
    for (const n of neighbours) if (b[n]) assert.ok(b[n].neighbours.includes(c), `${c} ${n}`);
    for (const [n, part] of Object.entries(via)) assert.ok(neighbours.includes(n) && b[n].via[c] === part, `${c} ${n}`);
  }
  assert.equal(b.fr.neighbours.length, 11);
  assert.equal(b.de.neighbours.length, 9);
  assert.equal(b.is.neighbours.length, 0);
  for (const { via = {} } of Object.values(b)) assert.ok(!Object.values(via).some((p) => /Akrotiri/.test(p)));
});

test('Western Sahara and Palestine count only while territories are on', () => {
  const count = (territories, c) => new Map(makeQuizData(raw, { territories }).values('borders')).get(c);
  for (const [c, off, on] of [['ma', 2, 3], ['il', 4, 5], ['gb', 2, 2], ['fr', 11, 11], ['eh', undefined, 3]]) {
    assert.equal(count(false, c), off, c);
    assert.equal(count(true, c), on, c);
  }
  const off = makeQuizData(raw);
  for (const { q } of sweep(neighbour.generate, off).out) assert.ok(!/Western Sahara|Gaza/.test(q.reveal), q.reveal);
});

test('neighbour: one option borders it, the rest do not, in every band', () => {
  const qd = makeQuizData(raw);
  const { out, hits } = sweep(neighbour.generate, qd);
  for (const [band, n] of Object.entries(hits)) assert.ok(n > 20, `${band} ${n}`);
  for (const { q } of out) {
    assertShape(assert, q, qd);
    assert.equal(checkQuestion(q, qd), null, q.prompt);
    assert.equal(q.figures[q.answer], 'borders it');
    assert.equal(q.figures.filter((f) => f === 'borders it').length, 1);
  }
});

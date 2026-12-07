import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../../js/quiz/rng.js';
import { makeQuizData } from '../../js/quiz/data.js';
import { BANDS } from '../../js/quiz/bands.js';
import { checkQuestion } from '../../js/quiz/audit.js';
import { generate, nameGivesAway, askable, OPTIONS, MAX_SAME_LANGUAGE } from '../../js/quiz/generators/native.js';
import { loadRaw } from './fixtures.mjs';
import { readFileSync } from 'node:fs';

const raw = loadRaw();
const qd = makeQuizData(raw);

test('a name that is the English name, or holds it, gives the answer away', () => {
  for (const [nat, en] of [['Argentina', 'Argentina'], ['Côte d’Ivoire', "Côte d'Ivoire"], ['Congo-Brazzaville', 'Congo'],
    ['U Rwanda', 'Rwanda'], ['Republica Moldova', 'Moldova'], ['St. Lucia', 'Saint Lucia'], ['Trinidad & Tobago', 'Trinidad and Tobago']]) {
    assert.ok(nameGivesAway(nat, en), `${nat} / ${en}`);
  }
  for (const [nat, en] of [['Sverige', 'Sweden'], ['Italia', 'Italy'], ['Magyarország', 'Hungary'], ['日本', 'Japan'], ['Türkiye', 'Turkey']]) {
    assert.ok(!nameGivesAway(nat, en), `${nat} / ${en}`);
  }
});

test('six options, at most four in the card\'s language, and every question passes the audit', () => {
  let n = 0, nearby = 0, others = 0;
  const sameCounts = new Set();
  for (const band of BANDS) {
    for (let s = 1; s <= 60; s++) {
      const q = generate(makeRng(s * 31 + BANDS.indexOf(band)), band, qd, {});
      if (!q) continue;
      n++;
      assert.equal(q.choices.length, OPTIONS);
      const lang = raw.native[q.codes[q.answer]].lang;
      const same = q.codes.filter((c) => raw.native[c].lang === lang).length;
      assert.ok(same <= MAX_SAME_LANGUAGE, `${q.reveal}: ${same} share ${lang}`);
      sameCounts.add(same);
      const ans = q.codes[q.answer];
      assert.ok(askable(qd, ans), `${q.reveal} gives itself away`);
      assert.ok(q.native.thanks, `${q.reveal} has no thank you`);
      for (const c of q.codes) {
        if (c === ans || raw.native[c].lang === lang) continue;
        others++;
        if (raw.native[c].script === raw.native[ans].script || qd.continent(c) === qd.continent(ans)) nearby++;
      }
      assert.equal(checkQuestion(q, qd), null, q.reveal);
    }
  }
  assert.ok(n > 150, `only ${n} questions`);
  // The mix is real: some cards have no same-language decoy, some have the full four.
  assert.ok(sameCounts.has(1) && sameCounts.has(MAX_SAME_LANGUAGE), [...sameCounts].join());
  // Other-language options come from the answer's script or continent nearly always.
  assert.ok(nearby / others > 0.9, `${nearby}/${others} nearby`);
});

test('every country in the data has all three clues, native and English', () => {
  for (const [code, c] of Object.entries(raw.native)) {
    for (const k of ['native', 'en']) assert.ok(c.name[k] && c.city[k] && c.person[k], `${code} ${k}`);
  }
});

test('every card language is in languages.json, and its thank you is romanised when not Latin', () => {
  const languages = JSON.parse(readFileSync(new URL('../../data/languages.json', import.meta.url), 'utf8')).languages;
  const thanks = JSON.parse(readFileSync(new URL('../../data/thanks.json', import.meta.url), 'utf8')).thanks;
  const cards = Object.values(JSON.parse(readFileSync(new URL('../../data/native.json', import.meta.url), 'utf8')).countries);
  const missing = [], unsaid = [];
  for (const lang of new Set(cards.map((c) => c.lang))) {
    if (!languages[lang] && !languages[lang.split('_')[0]]) missing.push(lang);
    const t = thanks[lang];
    if (t && !/^[\p{Script=Latin}\p{P}\s]+$/u.test(t.text) && !t.roman) unsaid.push(lang);
  }
  assert.deepEqual(missing, []);
  assert.deepEqual(unsaid, []);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRADE_CATEGORIES } from '../js/trade-categories.js';
import { hundred, money } from '../js/trade-charts.js';

const data = JSON.parse(readFileSync(new URL('../data/trade-goods.json', import.meta.url)));

test('the file lists the categories in the order the app draws them', () => {
  assert.deepEqual(data.categories, TRADE_CATEGORIES.map((c) => c.id));
});

test('every country: the categories add up to the total, products sit inside their category', () => {
  for (const [code, c] of Object.entries(data.countries)) {
    for (const dir of ['exports', 'imports']) {
      const s = c[dir];
      if (!s) continue;
      assert.equal(s.cats.reduce((a, b) => a + b, 0), s.total, `${code} ${dir}`);
      for (const [hs4, v] of s.top) {
        const cat = data.products[hs4][1];
        assert.ok(v <= s.cats[cat] + 1, `${code} ${dir} ${hs4} is larger than its category`);
      }
    }
  }
});

test('a hundred squares are always exactly a hundred', () => {
  for (const c of Object.values(data.countries)) {
    for (const s of [c.exports, c.imports]) {
      if (!s?.total) continue;
      assert.equal(hundred(s.cats.map((v) => v / s.total * 100)).reduce((a, b) => a + b, 0), 100);
    }
  }
});

test('money reads in plain units', () => {
  assert.equal(money(7906861), '$7.9B');
  assert.equal(money(3_500_000_000), '$3.5T');
  assert.equal(money(450_000), '$450M');
  assert.equal(money(800), '$800K');
});

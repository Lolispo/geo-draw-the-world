import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { US_STATES, CN_PROVINCES } from '../js/names-regions.js';
import { REGION_SETS } from '../js/regions.js';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const entities = read('data/entities.json').entities;

test('every region set has its file, with an outline and both figures for each region', () => {
  const lists = { us: US_STATES, cn: CN_PROVINCES };
  for (const set of REGION_SETS) {
    const data = read(`data/regions/${set.id}.json`);
    assert.equal(data.parent, set.id);
    assert.deepEqual(data.regions.map((r) => r.name).sort(), lists[set.id].map((x) => x.name).sort());
    for (const r of data.regions) {
      assert.ok(r.polygons.length, `${r.code} outline`);
      assert.ok(r.population > 0 && r.area > 0, `${r.code} figures`);
    }
  }
});

test('regions stay out of the entity registry', () => {
  for (const set of REGION_SETS) {
    for (const r of read(`data/regions/${set.id}.json`).regions) {
      assert.ok(r.code.startsWith(`${set.id}-`), r.code);
      assert.equal(entities[r.code], undefined, `${r.code} is an entity`);
    }
  }
});

// States reach a screen only where a module asks for them by name. Adding one here is
// the decision to show them somewhere new, not something that happens by accident.
test('only the Explorer and the country panel load regions', () => {
  const users = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${f.name}`;
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.js') && /from '[./]*regions\.js'/.test(readFileSync(p, 'utf8'))) users.push(p);
    }
  };
  walk('js');
  assert.deepEqual(users.sort(), ['js/country-panel.js', 'js/data-explorer.js']);
});

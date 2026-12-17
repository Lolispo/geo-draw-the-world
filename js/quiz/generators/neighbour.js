import { pick, sample, shuffle } from '../rng.js';
import { inFamBand } from './fam.js';

const NEAREST = 8;

// Land neighbours, leaving out borders held only through an overseas part: the wrong
// options come from nearby, so a neighbour an ocean away would stand out.
const near = (qd, c) => (qd.raw.borders[c]?.neighbours || []).filter((n) => qd.inPool(n) && !qd.raw.borders[c].via?.[n]);

// Borders to cross from one country to another, or null when there is no way over land.
export function bordersApart(qd, from, to) {
  const dist = new Map([[from, 0]]);
  for (const queue = [from]; queue.length;) {
    const c = queue.shift();
    if (c === to) return dist.get(c);
    for (const n of near(qd, c)) if (!dist.has(n)) { dist.set(n, dist.get(c) + 1); queue.push(n); }
  }
  return null;
}

const apart = (d) => (d === 1 ? 'borders it' : d == null ? 'no land link' : `${d - 1} between`);

export function generate(rng, band, qd, { maxFam } = {}) {
  const borders = qd.raw.borders || {};
  const geo = qd.raw.geo || {};
  const usable = (c) => borders[c] && qd.inPool(c) && (!maxFam || qd.familiar(c, maxFam));
  const cands = inFamBand(qd, qd.pool.filter((c) => usable(c) && near(qd, c).some(usable)), band);
  if (!cands.length) return null;
  const subject = pick(rng, cands);
  const ans = pick(rng, near(qd, subject).filter(usable));

  const wrong = (c) => usable(c) && c !== subject && !borders[subject].neighbours.includes(c);
  const beyond = [...new Set(near(qd, subject).flatMap((n) => near(qd, n)))].filter(wrong);
  const g = geo[subject];
  const nearby = !g ? [] : qd.pool
    .filter((c) => wrong(c) && !beyond.includes(c) && geo[c] && qd.continent(c) === qd.continent(subject))
    .sort((a, b) => Math.hypot(geo[a].x - g.x, geo[a].y - g.y) - Math.hypot(geo[b].x - g.x, geo[b].y - g.y))
    .slice(0, NEAREST);
  const decoys = sample(rng, beyond, Math.min(3, beyond.length));
  decoys.push(...sample(rng, nearby, Math.min(3 - decoys.length, nearby.length)));
  if (decoys.length < 3) return null;
  const codes = shuffle(rng, [ans, ...decoys]);
  return {
    type: 'neighbour',
    prompt: `Which of these borders ${qd.name(subject)}?`,
    choices: codes.map((c) => ({ label: qd.name(c), code: c })),
    answer: codes.indexOf(ans),
    figures: codes.map((c) => apart(bordersApart(qd, subject, c))),
    reveal: `${qd.name(subject)} borders ${borders[subject].neighbours.filter(qd.inPool).map(qd.name).join(', ')}`,
    codes: [subject, ...codes],
    band,
    measure: qd.famRank(subject),
  };
}

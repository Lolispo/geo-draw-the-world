// First-level divisions of a country, as a map of their own: data/regions/<parent>.json.
// They are never entities: the games' country pool must not see a US state.
// Outlines from Natural Earth's admin-1 layer, population and area from Wikidata by
// ISO 3166-2 code.
//
// Usage: node scripts/build-regions.mjs [--write]   (default: dry report)
import { writeFileSync, mkdirSync } from 'node:fs';
import { source } from './lib/sources.mjs';
import { SOURCES } from './lib/provenance.mjs';
import { US_STATES, CN_PROVINCES } from '../js/names-regions.js';

const WRITE = process.argv.includes('--write');

// The world map's projection (build-geometry.mjs), so a region lines up with its country.
const AX = 4.4569, BX = 800.06, AY = -(AX * 180 / Math.PI), BY = 760;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const project = (lon, lat) => [AX * lon + BX, AY * mercY(Math.max(-85, Math.min(85, lat))) + BY];
const DP_EPS = 0.08;
const MIN_RING_AREA = 0.01;

function simplify(pts, eps) {
  if (pts.length < 4) return pts;
  // A closed ring starts and ends on one point, so it is split in two first.
  const mid = pts.length >> 1;
  const keep = new Uint8Array(pts.length); keep[0] = keep[mid] = keep[pts.length - 1] = 1;
  const stack = [[0, mid], [mid, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > eps) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const ringArea = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);
const round = (r) => r.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);

// Outer rings only: the app's polygons are lists of rings drawn with nonzero winding.
function polygonsOf(geom, { dropEast = false } = {}) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const out = [];
  for (const poly of polys) {
    const ring = poly[0];
    // The Aleutians' far end sits past the antimeridian and would draw across the map.
    if (dropEast && ring.every(([lon]) => lon > 0)) continue;
    const pts = round(simplify(ring.map(([lon, lat]) => project(lon, lat)), DP_EPS));
    if (pts.length >= 3 && ringArea(pts) >= MIN_RING_AREA) out.push(pts);
  }
  return out;
}

async function wikidata() {
  const q = `SELECT ?iso ?pop ?popDate ?area ?areaRank WHERE {
    ?item wdt:P300 ?iso . FILTER(STRSTARTS(?iso, "US-") || STRSTARTS(?iso, "CN-"))
    OPTIONAL { ?item p:P1082 ?ps . ?ps psv:P1082/wikibase:quantityAmount ?pop . OPTIONAL { ?ps pq:P585 ?popDate } }
    OPTIONAL { ?item p:P2046 ?as . ?as psn:P2046/wikibase:quantityAmount ?area ; wikibase:rank ?areaRank . }
  }`;
  const r = await fetch(`${SOURCES.wikidata.endpoint}?query=${encodeURIComponent(q)}`, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'geo-draw-build/1.0' },
  });
  if (!r.ok) throw new Error(`wikidata: HTTP ${r.status}`);
  const by = new Map();
  for (const b of (await r.json()).results.bindings) {
    const iso = b.iso.value;
    const e = by.get(iso) || { pop: null, popDate: '', area: null, areaPreferred: false };
    if (b.pop) {
      const date = b.popDate?.value || '';
      if (date > e.popDate || e.pop == null) { e.pop = Math.round(+b.pop.value); e.popDate = date; }
    }
    if (b.area) {
      // A preferred statement wins; among equals the smallest, which is the land figure
      // where a place lists both (Hong Kong).
      const km2 = +b.area.value / 1e6;
      const pref = b.areaRank.value.endsWith('PreferredRank');
      if (e.area == null || (pref && !e.areaPreferred) || (pref === e.areaPreferred && km2 < e.area)) {
        e.area = Math.round(km2); e.areaPreferred = pref;
      }
    }
    by.set(iso, e);
  }
  return by;
}


const boxOf = (rings) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rings) for (const [x, y] of r) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return { minX, minY, maxX, maxY };
};
// Alaska and Hawaii drawn small in the corner under California, the way US maps do, so
// the mainland fills the frame. Returns the boxes the map outlines around them.
function usInsets(regions) {
  const mainland = boxOf(regions.filter((r) => r.code !== 'us-ak' && r.code !== 'us-hi').flatMap((r) => r.polygons));
  const pad = 3;
  const place = (code, scale, left, keep = () => true) => {
    const r = regions.find((x) => x.code === code);
    r.polygons = r.polygons.filter(keep);
    const b = boxOf(r.polygons);
    const top = mainland.maxY - (b.maxY - b.minY) * scale;
    r.polygons = r.polygons.map((ring) => round(ring.map(([x, y]) => [left + (x - b.minX) * scale, top + (y - b.minY) * scale])));
    const nb = boxOf(r.polygons);
    return { x: nb.minX - pad, y: nb.minY - pad, w: nb.maxX - nb.minX + 2 * pad, h: nb.maxY - nb.minY + 2 * pad };
  };
  const ak = place('us-ak', 0.27, mainland.minX - 30);
  // The main islands only: the northwestern chain is specks reaching a third of the way to Asia.
  const hi = place('us-hi', 1, ak.x + ak.w + 8, (ring) => ring.some(([x]) => x > project(-161, 0)[0]));
  return [ak, hi].map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v * 100) / 100])));
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
const NE_NAMES = { xizang: 'Tibet', innermongol: 'Inner Mongolia' };

const admin1 = await source('ne10_admin1.geojson');
const admin0 = await source('ne10.geojson');
const wd = await wikidata();

const PARENTS = [
  { parent: 'us', a3: ['USA'], label: 'United States', noun: 'states', list: US_STATES, skip: ['US-DC'], dropEast: true, insets: usInsets },
  { parent: 'cn', a3: ['CHN', 'MAC'], label: 'China', noun: 'provinces', list: CN_PROVINCES, skip: ['CN-X01~'],
    // Natural Earth splits Hong Kong into its districts; the country layer has it whole.
    extra: [{ iso: 'CN-HK', name: 'Hong Kong', feature: admin0.features.find((f) => f.properties.ISO_A2_EH === 'HK') }] },
];

for (const P of PARENTS) {
  const named = new Map(P.list.map((x) => [norm(x.name), x]));
  const feats = admin1.features
    .filter((f) => P.a3.includes(f.properties.adm0_a3) && !P.skip.includes(f.properties.iso_3166_2))
    .map((f) => {
      const iso = f.properties.iso_3166_2 === 'MO-M' ? 'CN-MO' : f.properties.iso_3166_2;
      return { iso, name: f.properties.name, feature: f };
    })
    .concat(P.extra || []);
  const regions = feats.map(({ iso, name, feature }) => {
    const entry = named.get(norm(NE_NAMES[norm(name)] || name)) || null;
    const d = wd.get(iso) || {};
    return {
      code: iso.toLowerCase(),
      name: entry?.name || name,
      ...(entry?.native ? { native: entry.native } : {}),
      population: d.pop ?? null,
      populationYear: d.popDate ? +d.popDate.slice(0, 4) : null,
      area: d.area ?? null,
      polygons: polygonsOf(feature.geometry, { dropEast: P.dropEast }),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));

  const insets = P.insets ? P.insets(regions) : undefined;
  const unmatched = regions.filter((r) => !named.has(norm(r.name))).map((r) => r.name);
  const missing = P.list.filter((x) => !regions.some((r) => r.name === x.name)).map((x) => x.name);
  const noData = regions.filter((r) => r.population == null || r.area == null).map((r) => r.code);
  console.log(`${P.parent}: ${regions.length} regions; not in the list: ${unmatched.join(', ') || 'none'}; `
    + `list entries without a shape: ${missing.join(', ') || 'none'}; no figures: ${noData.join(', ') || 'none'}`);
  const out = { parent: P.parent, label: P.label, noun: P.noun, ...(insets ? { insets } : {}), regions };
  const json = JSON.stringify(out);
  console.log(`  ${(json.length / 1024).toFixed(0)} KB`);
  if (WRITE) {
    mkdirSync('data/regions', { recursive: true });
    writeFileSync(`data/regions/${P.parent}.json`, json + '\n');
  }
}

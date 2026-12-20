// Goods trade by product category (data/trade-goods.json), drawn four ways. Every shape
// is a real share of a whole the reader can see: a full bar, a full rectangle, a hundred
// squares, or a 0-100% axis. Nothing is stretched to the largest item, and the balance
// is said in neutral words, because goods leave out services and a "deficit" in red
// would make a tourism country look worse than it is.
import { loadJson } from './load-json.js';
import { setTip } from './tip.js';
import { TRADE_CATEGORIES } from './trade-categories.js';

let _data = null;
export async function loadTradeGoods() {
  if (!_data) _data = await loadJson('data/trade-goods.json').catch(() => ({ countries: {} }));
  return _data;
}

const SIDES = {
  exports: { verb: 'sells', of: 'of the goods it sells' },
  imports: { verb: 'buys', of: 'of the goods it buys' },
};

function side(raw, products) {
  if (!raw?.total) return null;
  const cats = raw.cats.map((value, i) => ({ ...TRADE_CATEGORIES[i], index: i, value, share: value / raw.total * 100 }));
  const items = raw.top.map(([hs4, value]) => {
    const [name, cat] = products[hs4] || [hs4, TRADE_CATEGORIES.length - 1];
    return { hs4, name, cat, value, share: value / raw.total * 100 };
  });
  return { total: raw.total, cats, products: items };
}

// One country's trade in the shape every chart takes, or null when the file has none.
export function tradeGoodsFor(code) {
  const c = _data?.countries?.[code];
  if (!c) return null;
  const ex = side(c.exports, _data.products), im = side(c.imports, _data.products);
  return ex || im ? { year: _data.year, exports: ex, imports: im } : null;
}

// Values are thousands of US dollars.
export function money(k) {
  const a = Math.abs(k);
  if (a >= 1e9) return `$${(a / 1e9).toFixed(1)}T`;
  if (a >= 1e6) return `$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}B`;
  if (a >= 1e3) return `$${Math.round(a / 1e3)}M`;
  return `$${Math.round(a)}K`;
}

export function pct(s) {
  if (s < 0.1) return 'under 0.1%';
  return `${s < 10 ? s.toFixed(1) : Math.round(s)}%`;
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function tip(node, title, value, share, dir, extra = []) {
  return setTip(node, () => [[title, 'tc-tip-title'], [`${money(value)} · ${pct(share)} ${SIDES[dir].of}`], ...extra.map((t) => [t, 'tc-tip-dim'])]);
}

// The balance as a sentence, in the same grey whichever way it goes.
export function balanceLine(t) {
  const wrap = el('div', 'tc-balance');
  const ex = t.exports?.total, im = t.imports?.total;
  wrap.append(el('div', 'tc-balance-totals',
    [ex && `Sells ${money(ex)} of goods`, im && `buys ${money(im)}`].filter(Boolean).join(', ')));
  if (ex && im) {
    const gap = ex - im;
    const text = Math.abs(gap) < 0.05 * Math.max(ex, im)
      ? 'Buys about as much in goods as it sells'
      : gap > 0 ? `Sells ${money(gap)} more goods than it buys` : `Buys ${money(-gap)} more goods than it sells`;
    wrap.append(el('div', 'tc-balance-gap', text));
  }
  return wrap;
}

// Categories as one full-width bar, largest first, with the list underneath.
export function splitBar(s, dir) {
  const wrap = el('div', 'tc-split');
  const cats = s.cats.filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  const bar = el('div', 'tc-split-bar');
  for (const c of cats) {
    const seg = el('div', 'tc-seg');
    seg.style.flexBasis = `${c.share}%`;
    seg.style.background = c.color;
    bar.append(tip(seg, c.name, c.value, c.share, dir, topIn(s, c.index)));
  }
  wrap.append(bar, legend(s, dir));
  return wrap;
}

// The colour key every single-side view shares: categories of 1% or more, then the rest as one line.
export function legend(s, dir) {
  const cats = s.cats.filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  const list = el('ul', 'tc-legend');
  for (const c of cats.filter((x) => x.share >= 1)) {
    const li = el('li', 'tc-legend-row');
    const sw = el('span', 'tc-swatch');
    sw.style.background = c.color;
    li.append(sw, el('span', 'tc-legend-name', c.name), el('span', 'tc-legend-val', pct(c.share)));
    list.append(tip(li, c.name, c.value, c.share, dir, topIn(s, c.index)));
  }
  const small = cats.filter((x) => x.share < 1);
  if (small.length) {
    const sum = small.reduce((a, c) => a + c.share, 0);
    const li = el('li', 'tc-legend-row tc-legend-small');
    li.append(el('span', 'tc-swatch'), el('span', 'tc-legend-name', `${small.length} more under 1% each`), el('span', 'tc-legend-val', pct(sum)));
    list.append(setTip(li, () => small.map((c) => [`${c.name}: ${money(c.value)}, ${pct(c.share)}`])));
  }
  return list;
}

function topIn(s, cat) {
  const ps = s.products.filter((p) => p.cat === cat).slice(0, 3);
  return ps.length ? [`Biggest: ${ps.map((p) => `${p.name} ${pct(p.share)}`).join(', ')}`] : [];
}

// ---- treemap -----------------------------------------------------------------

// Squarified layout of values into the rectangle x,y,w,h.
function squarify(items, x, y, w, h) {
  const total = items.reduce((a, it) => a + it.value, 0);
  if (!total) return [];
  const scale = (w * h) / total;
  const rest = items.map((it) => ({ it, area: it.value * scale })).sort((a, b) => b.area - a.area);
  const out = [];
  const worst = (row, side) => {
    const sum = row.reduce((a, r) => a + r.area, 0);
    return Math.max(...row.map((r) => Math.max((side * side * r.area) / (sum * sum), (sum * sum) / (side * side * r.area))));
  };
  while (rest.length) {
    const side = Math.min(w, h);
    const row = [rest.shift()];
    while (rest.length && worst([...row, rest[0]], side) <= worst(row, side)) row.push(rest.shift());
    const sum = row.reduce((a, r) => a + r.area, 0);
    if (w >= h) {
      const rw = sum / h;
      let yy = y;
      for (const r of row) { const rh = r.area / rw; out.push({ ...r.it, x, y: yy, w: rw, h: rh }); yy += rh; }
      x += rw; w -= rw;
    } else {
      const rh = sum / w;
      let xx = x;
      for (const r of row) { const rw = r.area / rh; out.push({ ...r.it, x: xx, y, w: rw, h: rh }); xx += rw; }
      y += rh; h -= rh;
    }
  }
  return out;
}

const SMALL_CAT = 2, SMALL_PRODUCT = 1;
const W = 160, H = 90;

// Categories first, then the top products inside each. What the top list does not name
// stays in the category as "Other …", so every tile still adds up to the whole.
export function treemap(s, dir) {
  const wrap = el('div', 'tc-tree-wrap');
  const tree = el('div', 'tc-tree');
  const big = s.cats.filter((c) => c.share >= SMALL_CAT);
  const small = s.cats.filter((c) => c.value > 0 && c.share < SMALL_CAT);
  const groups = big.map((c) => ({ value: c.value, cat: c }));
  if (small.length) groups.push({ value: small.reduce((a, c) => a + c.value, 0), small });
  for (const g of squarify(groups, 0, 0, W, H)) {
    let tiles;
    if (g.small) {
      const share = g.value / s.total * 100;
      tiles = [{ value: g.value, name: 'Small categories', share, color: '#495057',
        extra: g.small.sort((a, b) => b.value - a.value).map((c) => `${c.name} ${pct(c.share)}`) }];
    } else {
      const c = g.cat;
      const ps = s.products.filter((p) => p.cat === c.index && p.share >= SMALL_PRODUCT);
      const named = ps.reduce((a, p) => a + p.value, 0);
      tiles = ps.map((p) => ({ value: p.value, name: p.name, share: p.share, color: c.color, extra: [c.name] }));
      const left = c.value - named;
      if (left > 0) tiles.push({ value: left, name: ps.length ? `Other ${c.name.toLowerCase()}` : c.name, share: left / s.total * 100, color: c.color, other: ps.length > 0, extra: ps.length ? [c.name] : topIn(s, c.index) });
    }
    for (const t of squarify(tiles, g.x, g.y, g.w, g.h)) {
      const n = el('div', 'tc-tile' + (t.other ? ' tc-tile-other' : ''));
      Object.assign(n.style, { left: `${t.x / W * 100}%`, top: `${t.y / H * 100}%`, width: `${t.w / W * 100}%`, height: `${t.h / H * 100}%`, background: t.color });
      if (t.w > 22 && t.h > 11) n.append(el('span', 'tc-tile-name', t.name));
      if (t.w > 9 && t.h > 6) n.append(el('span', 'tc-tile-pct', pct(t.share)));
      tree.append(tip(n, t.name, t.value, t.share, dir, t.extra));
    }
  }
  wrap.append(tree, legend(s, dir));
  return wrap;
}

// A label that does not fit its tile goes, name first; the hover still has it all.
export function fitLabels(root) {
  const over = (n) => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1;
  for (const t of root.querySelectorAll('.tc-tile')) {
    if (over(t)) t.querySelector('.tc-tile-name')?.remove();
    if (over(t)) t.querySelector('.tc-tile-pct')?.remove();
  }
}

// ---- waffle ------------------------------------------------------------------

// Shares to whole squares that add up to exactly 100 (largest remainder).
export function hundred(shares) {
  const base = shares.map((s) => Math.floor(s));
  let left = 100 - base.reduce((a, b) => a + b, 0);
  const order = shares.map((s, i) => [s - Math.floor(s), i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; base[i]++; left--; }
  return base;
}

// A hundred squares, one per percent. The sentence above is the same for every country:
// the largest category, never a figure picked to sound dramatic.
export function waffle(s, dir, name) {
  const wrap = el('div', 'tc-waffle-wrap');
  const cats = s.cats.filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  const counts = hundred(cats.map((c) => c.share));
  const top = cats[0];
  wrap.append(el('div', 'tc-waffle-head', `Of every $100 of goods ${name} ${SIDES[dir].verb}, $${counts[0]} is ${top.name.toLowerCase()}.`));
  const grid = el('div', 'tc-waffle');
  cats.forEach((c, i) => {
    for (let k = 0; k < counts[i]; k++) {
      const sq = el('div', 'tc-sq');
      sq.style.background = c.color;
      grid.append(tip(sq, c.name, c.value, c.share, dir, topIn(s, c.index)));
    }
  });
  wrap.append(grid, legend(s, dir));
  const hidden = cats.filter((c, i) => !counts[i]);
  if (hidden.length) wrap.append(el('div', 'tc-note', `Too small for a square: ${hidden.map((c) => c.name).join(', ')}`));
  return wrap;
}

// ---- mirror ------------------------------------------------------------------

// Each category's share of what it sells against its share of what it buys, both on the
// same 0-100% axis, so a long bar means a large part of that side and nothing else.
export function mirror(t) {
  const wrap = el('div', 'tc-mirror');
  const head = el('div', 'tc-mirror-row tc-mirror-head');
  head.append(el('span', 'tc-mirror-l', 'Sells'), el('span', 'tc-mirror-name', ''), el('span', 'tc-mirror-r', 'Buys'));
  wrap.append(head);
  const rows = TRADE_CATEGORIES.map((c, i) => ({ c, ex: t.exports?.cats[i], im: t.imports?.cats[i] }))
    .filter((r) => (r.ex?.share || 0) + (r.im?.share || 0) > 0)
    .sort((a, b) => Math.max(b.ex?.share || 0, b.im?.share || 0) - Math.max(a.ex?.share || 0, a.im?.share || 0));
  for (const { c, ex, im } of rows) {
    const row = el('div', 'tc-mirror-row');
    const half = (v, d, cls) => {
      const cell = el('span', cls);
      const bar = el('span', 'tc-mirror-bar');
      bar.style.width = `${v?.share || 0}%`;
      bar.style.background = c.color;
      cell.append(bar, el('span', 'tc-mirror-pct', v ? pct(v.share) : '—'));
      if (v) tip(cell, c.name, v.value, v.share, d, topIn(t[d], c.index));
      return cell;
    };
    row.append(half(ex, 'exports', 'tc-mirror-l'), el('span', 'tc-mirror-name', c.name), half(im, 'imports', 'tc-mirror-r'));
    wrap.append(row);
  }
  wrap.append(el('div', 'tc-note', 'Each bar is that category’s share of all goods sold or bought, on a 0–100% scale.'));
  return wrap;
}

// ---- the country panel's block -------------------------------------------------

const VIEWS = [
  { id: 'overview', label: 'Overview' },
  { id: 'treemap', label: 'Treemap' },
  { id: 'squares', label: 'Squares' },
  { id: 'sides', label: 'Side by side' },
];
// In the address bar the sides read as the buttons do.
const SIDE_PARAM = { exports: 'sells', imports: 'buys' };
const PARAM_SIDE = { sells: 'exports', buys: 'imports' };
const pref = (k, d, ok) => { try { const v = localStorage.getItem(k); return ok(v) ? v : d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

// What a country sells and buys by category, with buttons to switch the view. The view
// and the side are remembered, so walking from country to country compares like for like.
// `want` ({ trade, side } from the address bar) wins over what was remembered; `onChange`
// hears every press, so the panel can keep the address bar in step.
export function goodsBlock(code, name, { want = {}, onChange } = {}) {
  const t = tradeGoodsFor(code);
  if (!t) return null;
  const sides = ['exports', 'imports'].filter((d) => t[d]);
  const isView = (v) => VIEWS.some((x) => x.id === v);
  let view = isView(want.trade) ? want.trade : pref('geo.tradeView', 'overview', isView);
  let dir = sides.includes(PARAM_SIDE[want.side]) ? PARAM_SIDE[want.side] : pref('geo.tradeSide', sides[0], (v) => sides.includes(v));

  const wrap = el('div', 'tc-block');
  const label = el('div', 'cp-section-label', 'What it trades');
  label.append(el('span', 'cp-trade-year', `goods only · ${t.year}`));
  wrap.append(label, balanceLine(t));
  const bar = el('div', 'tc-controls');
  const views = el('div', 'tc-toggle');
  const sideBox = el('div', 'tc-toggle');
  bar.append(views, sideBox);
  const chart = el('div', 'tc-chart');
  wrap.append(bar, chart, el('div', 'tc-note', 'Goods only: services such as tourism, software and shipping are not counted. Data: OEC (BACI by CEPII).'));

  const button = (box, text, on, press) => {
    const b = el('button', 'tc-btn' + (on ? ' is-on' : ''), text);
    b.type = 'button';
    b.setAttribute('aria-pressed', on);
    b.addEventListener('click', press);
    box.append(b);
  };
  const draw = () => {
    views.replaceChildren();
    sideBox.replaceChildren();
    for (const v of VIEWS) button(views, v.label, v.id === view, () => { view = v.id; keep('geo.tradeView', view); draw(); changed(); });
    sideBox.hidden = view === 'sides' || sides.length < 2;
    for (const d of sides) button(sideBox, d === 'exports' ? 'Sells' : 'Buys', d === dir, () => { dir = d; keep('geo.tradeSide', dir); draw(); changed(); });
    const s = t[dir];
    chart.replaceChildren(view === 'sides' ? mirror(t)
      : view === 'treemap' ? treemap(s, dir)
        : view === 'squares' ? waffle(s, dir, name)
          : splitBar(s, dir));
    requestAnimationFrame(() => fitLabels(chart));
  };
  const changed = () => onChange?.({ trade: view, side: view === 'sides' ? null : SIDE_PARAM[dir] });
  draw();
  // A link with a view it cannot show is corrected to the one on screen.
  if (want.trade || want.side) changed();
  return wrap;
}

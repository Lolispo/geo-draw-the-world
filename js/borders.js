// Which countries share a land border (data/borders.json), and the note that explains a
// count: hovering a figure lists the neighbours, and a "?" marks one that includes a
// border held only through an overseas part.
import { loadJson } from './load-json.js';
import { getEntity } from './datasets.js';
import { setTip } from './tip.js';

let _borders = null;

export async function loadBorders() {
  if (_borders) return _borders;
  try { _borders = (await loadJson('data/borders.json')).borders; } catch { _borders = {}; }
  return _borders;
}

const nameOf = (c) => getEntity(c)?.name || c;

// [{ code, name, via, counted }] by name. A neighbour that is itself a territory counts
// only while territories are on.
export function neighboursOf(code, territories) {
  const b = _borders?.[code];
  if (!b) return null;
  return b.neighbours
    .map((c) => ({ code: c, name: nameOf(c), via: b.via?.[c] || null, counted: territories || !getEntity(c)?.optional }))
    .sort((x, y) => x.name.localeCompare(y.name));
}

function note(code, territories) {
  const all = (neighboursOf(code, territories) || []).filter((n) => n.counted);
  if (!all.length) return null;
  const join = (list) => list.map((n) => n.name).join(', ');
  const lines = [[nameOf(code), 'note-tip-head']];
  const near = all.filter((n) => !n.via);
  if (near.length) lines.push([join(near)]);
  const parts = [...new Set(all.filter((n) => n.via).map((n) => n.via))];
  if (parts.length) lines.push(['Also counting', 'note-tip-also']);
  for (const p of parts) lines.push([`${join(all.filter((n) => n.via === p))}, through ${p}`]);
  return lines;
}

export function markBorders(el, code, territories) {
  if (!note(code, territories)) return;
  setTip(el, () => note(code, territories));
  const via = neighboursOf(code, territories).filter((n) => n.via);
  if (!via.length) return;
  const q = document.createElement('span');
  q.className = 'border-why';
  q.textContent = '?';
  q.setAttribute('role', 'img');
  q.setAttribute('aria-label', `Also counting ${via.map((n) => `${n.name} through ${n.via}`).join('; ')}`);
  el.append(q);
}

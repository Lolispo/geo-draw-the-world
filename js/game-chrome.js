// The top bar and the results screen every menu game shares (TODOS #86). A game hands
// in its own stats and its own list; the layout, wording and spacing are decided here.
import { playClick } from './sounds.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// The way out is always top left and says where it goes.
export function gameHeader({ back, title, tag, sub, stats = [] }) {
  const head = el('div', 'game-header');
  const btn = el('button', 'btn btn-tool game-header-back', `← ${back.label}`);
  btn.addEventListener('click', () => { playClick(); back.onClick(); });
  const titles = el('div', 'game-header-titles');
  const h2 = el('h2', 'game-header-title', title);
  if (tag) h2.append(' ', el('span', 'game-header-tag', tag));
  titles.append(h2);
  if (sub) titles.append(el('span', 'game-header-sub', sub));
  head.append(btn, titles);
  if (stats.length) {
    const box = el('div', 'game-header-stats');
    box.append(...stats.filter(Boolean));
    head.append(box);
  }
  return head;
}

export function headerStat(text, cls = '') {
  return el('span', `game-header-stat ${cls}`.trim(), text);
}

export function hearts(lives, max) {
  const box = el('span', 'game-header-lives');
  box.setAttribute('aria-label', `${lives} of ${max} lives left`);
  box.innerHTML = Array.from({ length: max }, (_, i) =>
    `<span class="heart ${i < lives ? '' : 'lost'}">❤</span>`).join('');
  return box;
}

// best: { isNew, prev } where prev is the text after "Best: " — or null for none.
export function bestLine(best) {
  if (!best) return null;
  if (best.isNew) return el('div', 'high-score-note', 'New best!');
  return best.prev ? el('div', 'high-score-note is-prev', `Best: ${best.prev}`) : null;
}

// Results: mode label, the big score block, whatever the game lists, then the buttons.
// Each action is { label, onClick, accent?, id? }; the panel is returned for the
// game to append, and the buttons are reachable by id for games that relabel one.
export function resultsPanel({ className, mode, score, outOf, grade, counted, best, extra = [], body = [], actions = [] }) {
  const panel = el('div', `game-results ${className || ''}`.trim());
  const h2 = el('h2', null, 'Results ');
  if (mode) h2.append(el('span', 'results-mode-label', mode));
  panel.append(h2);

  const summary = el('div', 'score-summary');
  const big = el('div', 'big-score', String(score));
  if (outOf != null) big.append(el('span', 'game-results-outof', ` / ${outOf}`));
  summary.append(big);
  if (grade) summary.append(el('div', 'score-grade', grade));
  if (counted) summary.append(el('div', 'score-counted', counted));
  for (const n of extra) if (n) summary.append(n);
  // A first round that scored nothing still sets a record, but it is not one to celebrate.
  const bl = bestLine(best?.isNew && Number(score) === 0 ? null : best);
  if (bl) summary.append(bl);
  panel.append(summary);

  for (const n of body) if (n) panel.append(n);

  const row = el('div', 'results-actions game-results-actions');
  for (const a of actions) {
    if (!a) continue;
    const b = el('button', `btn ${a.accent ? 'btn-accent' : 'btn-tool'}`, a.label);
    if (a.id) b.id = a.id;
    b.addEventListener('click', () => a.onClick(b));
    row.append(b);
  }
  panel.append(row);
  // The row is sticky on a phone; it only needs a backdrop while list rows pass under it.
  const end = el('div', 'game-results-end');
  panel.append(end);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => row.classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top > 0))
      .observe(end);
  }
  return panel;
}

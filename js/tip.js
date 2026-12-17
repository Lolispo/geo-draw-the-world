// A note shown at once on hover, or on a tap where there is no hover. The browser's own
// title waits a second and never shows on a phone.
const builders = new WeakMap();
let tip = null, owner = null;

// `lines` returns [[text, className?], …] when the note opens, or null for no note.
export function setTip(el, lines) {
  builders.set(el, lines);
  el.dataset.tip = '';
  return el;
}

function hide() { owner = null; if (tip) tip.hidden = true; }

function show(el) {
  const lines = builders.get(el)?.();
  if (!lines?.length) { hide(); return; }
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'note-tip';
    tip.setAttribute('role', 'tooltip');
    document.body.append(tip);
  }
  owner = el;
  tip.replaceChildren(...lines.map(([text, cls = '']) => Object.assign(document.createElement('div'), { textContent: text, className: cls })));
  tip.hidden = false;
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  const x = Math.max(6, Math.min(r.left + r.width / 2 - t.width / 2, document.documentElement.clientWidth - t.width - 6));
  const y = r.top - t.height - 8 >= 6 ? r.top - t.height - 8 : r.bottom + 8;
  tip.style.left = `${Math.round(x)}px`;
  tip.style.top = `${Math.round(y)}px`;
  requestAnimationFrame(watch);
}

// An element removed under a still mouse fires no pointerout.
function watch() {
  if (!owner) return;
  if (!owner.isConnected || !owner.getClientRects().length) hide();
  else requestAnimationFrame(watch);
}

export function initTips() {
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el && el === owner) return;
    if (el) show(el);
    else if (e.pointerType === 'mouse') hide();
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('[data-tip]')) hide(); }, true);
  // Pressing a "?" reads the note; it should not also press the row it sits in.
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('.border-why')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('scroll', hide, true);
}

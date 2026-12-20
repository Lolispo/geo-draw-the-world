// A dropdown that always opens downwards and can show a picture per option. The
// browser's own list on a Mac opens over the button with the current choice under the
// cursor, so it jumped about the screen with whatever was picked, and it cannot show a flag.
//
// options: [{ id, label, icon?: emoji, img?: url, hint?, group? }]

let openOne = null;
document.addEventListener('pointerdown', (e) => {
  if (openOne && !openOne.el.contains(e.target)) openOne.close();
});

function face(opt) {
  const f = document.createElement('span');
  f.className = 'dd-face';
  if (opt.img) {
    const img = document.createElement('img');
    img.className = 'dd-img';
    img.src = opt.img;
    img.alt = '';
    f.appendChild(img);
  } else if (opt.icon) {
    const i = document.createElement('span');
    i.className = 'dd-icon';
    i.textContent = opt.icon;
    f.appendChild(i);
  }
  const l = document.createElement('span');
  l.className = 'dd-label';
  l.textContent = opt.label;
  f.appendChild(l);
  return f;
}

export function createDropdown(options, value, onPick, { className = '' } = {}) {
  const el = document.createElement('div');
  el.className = `dd ${className}`.trim();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  const list = document.createElement('div');
  list.className = 'dd-list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  el.append(btn, list);

  const current = options.find((o) => o.id === value) || options[0];
  btn.append(face(current), Object.assign(document.createElement('span'), { className: 'dd-chevron' }));
  if (current?.hint) btn.title = current.hint;

  let group = null;
  const items = options.map((opt) => {
    if (opt.group && opt.group !== group) {
      const g = document.createElement('div');
      g.className = 'dd-group';
      g.textContent = opt.group;
      list.appendChild(g);
    }
    group = opt.group || null;
    const it = document.createElement('div');
    it.className = 'dd-item' + (opt.group ? ' is-grouped' : '');
    it.setAttribute('role', 'option');
    it.setAttribute('aria-selected', String(opt === current));
    if (opt.hint) it.title = opt.hint;
    it.appendChild(face(opt));
    it.addEventListener('click', () => pick(opt));
    it.addEventListener('pointermove', () => setActive(items.indexOf(it)));
    list.appendChild(it);
    return it;
  });

  let active = -1;
  function setActive(i) {
    if (active >= 0) items[active].classList.remove('is-active');
    active = i;
    if (i < 0) return;
    items[i].classList.add('is-active');
    items[i].scrollIntoView({ block: 'nearest' });
  }
  function open() {
    openOne?.close();
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    // Downwards always; a list taller than the room left scrolls inside itself.
    const room = window.innerHeight - btn.getBoundingClientRect().bottom - 12;
    list.style.maxHeight = `${Math.max(180, room)}px`;
    setActive(options.indexOf(current));
    openOne = api;
  }
  function close() {
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (openOne === api) openOne = null;
  }
  function pick(opt) {
    close();
    btn.focus();
    if (opt !== current) onPick(opt.id);
  }

  btn.addEventListener('click', () => (list.hidden ? open() : close()));
  el.addEventListener('keydown', (e) => {
    if (list.hidden) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); open(); }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Tab') { close(); if (e.key === 'Escape') { e.preventDefault(); btn.focus(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(items.length - 1, active + 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(0, active - 1)); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (active >= 0) pick(options[active]); return; }
    if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const from = active + 1;
      const order = [...options.keys()].map((i) => (from + i) % options.length);
      const hit = order.find((i) => options[i].label.toLowerCase().startsWith(k));
      if (hit != null) setActive(hit);
    }
  });

  const api = { el, close, value: () => current.id };
  return el;
}

// Hovering a small flag or coat of arms with a mouse shows it enlarged beside it, only
// inside a [data-hover-zoom] container: where the picture is what you are looking at, not
// a flag beside a name.

const FLAGS = 'img[src*="flagcdn.com/"], img[src*="assets/flags/"]';
const EMBLEMS = '.cp-emblem, .quiz-emblem img, .is-emblem img, .cov-emblem img';
const MAX_W = 340, MAX_H = 320;
const PAD = 22;      // the box's padding and border, both sides
const GAP = 10;
const MIN_GAIN = 1.4;  // a picture already about this big gains nothing

let box, pic, current = null;

// The same picture at a width that stays sharp enlarged.
function largeUrl(src) {
  if (src.includes('flagcdn.com/')) return src.replace(/\/w\d+\//, '/w640/');
  return src.replace(/([?&]width=)\d+/, '$1500');
}

function hide() {
  current = null;
  if (box) box.hidden = true;
}

function show(img) {
  const r = img.getBoundingClientRect();
  const { naturalWidth: nw, naturalHeight: nh } = img;
  if (!nw || !nh || !r.width) return;
  const k = Math.min(MAX_W / nw, MAX_H / nh);
  const w = Math.round(nw * k), h = Math.round(nh * k);
  // What the picture itself covers, which object-fit can make smaller than its element.
  const shown = Math.min(r.width / nw, r.height / nh) * nw;
  if (w < shown * MIN_GAIN) return;

  if (!box) {
    box = document.createElement('div');
    box.className = 'hover-zoom';
    box.setAttribute('aria-hidden', 'true');
    document.body.append(box);
  }
  current = img;
  // The small file fills the box at once; the sharp one replaces it when it arrives.
  pic = new Image();
  pic.alt = '';
  pic.src = img.currentSrc || img.src;
  pic.style.width = `${w}px`;
  pic.style.height = `${h}px`;
  box.replaceChildren(pic);
  const mine = pic, big = new Image();
  big.onload = () => { mine.src = big.src; };
  big.src = largeUrl(img.src);

  const bw = w + PAD, bh = h + PAD;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const clamp = (v, max) => Math.max(4, Math.min(v, max - 4));
  let x = clamp(r.left + r.width / 2 - bw / 2, vw - bw), y;
  if (r.top - GAP - bh >= 4) y = r.top - GAP - bh;
  else if (r.bottom + GAP + bh <= vh - 4) y = r.bottom + GAP;
  else {
    y = clamp(r.top + r.height / 2 - bh / 2, vh - bh);
    x = r.right + GAP + bw <= vw - 4 ? r.right + GAP : clamp(r.left - GAP - bw, vw - bw);
  }
  box.style.left = `${Math.round(x)}px`;
  box.style.top = `${Math.round(y)}px`;
  box.hidden = false;
  requestAnimationFrame(watch);
}

// A picture removed or hidden under a still mouse fires no pointerout.
function watch() {
  if (!current) return;
  if (!current.isConnected || !current.getClientRects().length) hide();
  else requestAnimationFrame(watch);
}

export function initHoverZoom() {
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const found = e.target.closest?.(`${FLAGS}, ${EMBLEMS}`);
    const img = found?.closest('[data-hover-zoom]') ? found : null;
    if (img === current) return;
    hide();
    if (img) show(img);
  });
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('scroll', hide, true);
  window.addEventListener('blur', hide);
}

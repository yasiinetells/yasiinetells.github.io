{
const { films: LIST, links, motion, preview } = JSON.parse(document.getElementById('data').textContent);
const $ = (s, r = document) => r.querySelector(s);
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const m = $('main'), wheel = $('.wheel'), now = $('.now'), all = $('.all');

// A short list is repeated, so the wheel is always a full circle.
const FILMS = [];
do FILMS.push(...LIST); while (FILMS.length < 14);
const N = FILMS.length, A = 360 / N;

const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const clip = (f) => { const v = make('video', { src: f.clip, poster: f.still, muted: true, loop: true, playsInline: true }); v.setAttribute('playsinline', ''); if (motion.clips && !calm) v.play().catch(() => {}); return v; };

const cards = FILMS.map((f, i) => {
  const b = make('button', { type: 'button' }, make('img', { src: f.still, alt: '', draggable: false }));
  b.setAttribute('aria-label', f.title);
  b.dataset.i = i;
  return b;
});
wheel.append(...cards);

/* Theme button */
const themeButton = $('.theme');
const nameTheme = () => themeButton?.setAttribute('aria-label', root.dataset.theme === 'paper' ? 'Switch to the dark theme' : 'Switch to the light theme');
nameTheme();
themeButton?.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'paper' ? 'signal' : 'paper';
  $('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--ground').trim();
  try { if (!preview) localStorage.setItem('theme', root.dataset.theme); } catch { /* storage is off */ }
  nameTheme();
});

/* The wheel. zoom: 0 = one film, 1 = the whole wheel. */
const opening = motion.opening && !calm && !preview;
let R, W, S, topY, farY, spin = opening ? -3 : 0, aim = 0, zoom = opening ? 1 : 0, zoomTo = zoom, current = -1;
function size() {
  const h = m.clientHeight, w = m.clientWidth, foot = now.offsetHeight, room = h - foot - 84;
  W = Math.min(room * 9 / 16, w * .7);
  R = W * 1.13 / (2 * Math.sin(Math.PI / N)) + W * .35;
  topY = 78 + room / 2;
  wheel.style.setProperty('--w', `${W}px`);
  wheel.style.setProperty('--r', `${R}px`);
  cards.forEach((c, i) => { c.style.transform = `rotate(${i * A}deg) translateY(${-R}px)`; });
  S = Math.min((w - 24) / 2, (h - foot - 76) / 2) / Math.hypot(R + W * 8 / 9, W / 2);
  farY = 72 + (h - foot - 76) / 2;
  draw();
}
function draw() {
  const e = zoom * zoom * (3 - 2 * zoom), s = S ** e;
  wheel.style.transform = `translateY(${(1 - e) * (topY + R * s) + e * farY}px) scale(${s}) rotate(${-spin * A}deg)`;
}
function pick() {
  const i = ((Math.round(aim) % N) + N) % N, f = FILMS[i];
  if (i !== current || !$('video', wheel)) {
    $('h2', now).textContent = f.title;
    $('.txt p', now).textContent = f.text;
  }
  if (i !== current || zoomTo) $('video', wheel)?.remove();
  current = i;
  if (!zoomTo && !$('video', wheel)) cards[i].append(clip(f));
  cards.forEach((c, j) => { c.tabIndex = zoomTo || j === i ? 0 : -1; });
}
function far(on) {
  zoomTo = on ? 1 : 0;
  m.classList.toggle('far', on);
  all.textContent = on ? 'Back to one film' : 'See all films';
  aim = Math.round(aim);
  pick();
}
function go(by) { aim = Math.round(aim) + by; if (zoomTo) far(false); else pick(); }

let last = performance.now();
function tick(t) {
  const d = Math.min((t - last) / 1000, .05); last = t;
  const s0 = spin, z0 = zoom;
  spin += (aim - spin) * (calm ? 1 : 1 - Math.exp(-d * 8));
  zoom += (zoomTo - zoom) * (calm ? 1 : 1 - Math.exp(-d * 3.2));
  if (Math.abs(zoomTo - zoom) < .0005) zoom = zoomTo;
  if (Math.abs(aim - spin) < .0005) spin = aim;
  if (s0 !== spin || z0 !== zoom) draw();
  requestAnimationFrame(tick);
}

document.querySelectorAll('.turn button').forEach((b, i) => b.addEventListener('click', () => go(i ? 1 : -1)));
all.addEventListener('click', () => far(!zoomTo));
addEventListener('keydown', (e) => {
  if (dialog.open) return;
  if (e.key === 'ArrowRight') go(1);
  if (e.key === 'ArrowLeft') go(-1);
  if (e.key === 'Escape' && zoomTo) far(false);
});
let pushed = 0, turnedAt = 0;
m.addEventListener('wheel', (e) => {
  if (e.ctrlKey) return;
  e.preventDefault();
  const t = performance.now();
  if (t - turnedAt < 260) return;
  pushed += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (Math.abs(pushed) > 30) { aim = Math.round(aim) + Math.sign(pushed); pushed = 0; turnedAt = t; pick(); }
}, { passive: false });
let grab = null, moved = false;
m.addEventListener('pointerdown', (e) => { if (!e.target.closest('.now,.tools')) { grab = { x: e.clientX, aim }; moved = false; } });
addEventListener('pointermove', (e) => {
  if (!grab) return;
  const dx = e.clientX - grab.x;
  if (Math.abs(dx) > 6) { moved = true; m.classList.add('drag'); }
  if (moved) aim = grab.aim - dx / (W * (zoomTo ? .35 : 1.15));
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => {
  if (!grab) return;
  const from = grab.aim; grab = null;
  m.classList.remove('drag');
  if (!moved) return;
  let to = Math.round(aim);
  if (to === Math.round(from) && Math.abs(aim - from) > .12) to += Math.sign(aim - from);
  aim = to; pick();
});
wheel.addEventListener('click', (e) => {
  const c = e.target.closest('button');
  if (!c || (moved && e.detail)) return;
  const i = Number(c.dataset.i);
  if (!zoomTo && i === current) return openFilm(FILMS[i]);
  let by = (((i - Math.round(aim)) % N) + N) % N;
  if (by > N / 2) by -= N;
  go(by);
});

if (preview) document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });

/* One film */
const dialog = make('dialog');
document.body.append(dialog);
function openFilm(f) {
  dialog.setAttribute('aria-label', f.title);
  const tx = make('div', { className: 'tx' }, make('h2', { textContent: f.title }));
  if (f.when) tx.append(make('p', { textContent: f.when }));
  tx.append(make('p', { textContent: f.text }));
  const out = make('div', { className: 'go' });
  if (!f.posted) out.append(make('p', { className: 'soon', textContent: 'Coming soon. Follow to catch it.' }));
  if (f.posted && f.link) out.append(make('a', { href: f.link, textContent: 'Watch the film' }));
  else for (const l of links.slice(0, 3)) out.append(make('a', { href: l.url, textContent: f.posted ? `Watch on ${l.label}` : l.label }));
  tx.append(out);
  const x = make('button', { className: 'x', type: 'button', textContent: '×' });
  x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', () => dialog.close());
  dialog.replaceChildren(make('div', { className: 'in' }, clip(f), tx), x);
  dialog.showModal();
}
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => dialog.replaceChildren());

far(opening);
all.textContent = 'See all films';
size();
if (opening) setTimeout(() => { if (zoomTo && !grab) far(false); }, 900);
new ResizeObserver(size).observe(m);
new ResizeObserver(size).observe(now);
document.fonts.ready.then(size);
requestAnimationFrame(tick);
}

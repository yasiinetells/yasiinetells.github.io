// Checks the settings and makes the page. Used by the build, the admin preview and the tests.
import { STACKED, WIDE } from './logo.mjs';

export const THEMES = { signal: 'Signal', paper: 'Paper', device: 'Match the visitor’s device' };
export const SHOWN = { all: 'All films', posted: 'Only posted films' };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CLIP = /^assets\/clips\/[a-z0-9][\w-]*\.mp4$/;
const STILL = /^assets\/clips\/[a-z0-9][\w-]*\.jpg$/;

export function isSafeUrl(url) {
  try { return ['https:', 'http:'].includes(new URL(url).protocol); } catch { return false; }
}

export const visibleFilms = (c) => c.films.filter((f) => !f.hidden && (f.posted || c.filmsShown === 'all'));

/** A list of problems in plain words. Empty means the settings are fine. */
export function check(c) {
  const p = [];
  const text = (v) => typeof v === 'string';
  const flag = (v) => typeof v === 'boolean';
  if (!c || typeof c !== 'object') return ['The settings are empty.'];
  if (!Object.hasOwn(THEMES, c.theme ?? '')) p.push('Choose a theme.');
  if (!Object.hasOwn(SHOWN, c.filmsShown ?? '')) p.push('Choose which films to show.');
  if (!flag(c.visitorSwitch) || !flag(c.motion?.opening) || !flag(c.motion?.clips)) p.push('An on/off setting is missing.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.github?.repository ?? '') || !/^[\w./-]+$/.test(c.github?.branch ?? '')) p.push('The GitHub repository or branch is not valid.');
  if (!c.site?.name?.trim?.()) p.push('Add a name.');
  if (!text(c.site?.tagline) || !text(c.site?.description)) p.push('The tagline or description is missing.');
  if (!isSafeUrl(c.site?.url)) p.push('The website address must start with https://');
  if (!Array.isArray(c.links) || !Array.isArray(c.films)) return [...p, 'The links or films are missing.'];
  c.links.forEach((l, i) => {
    const n = l?.label?.trim?.() ? `“${l.label}”` : `Link ${i + 1}`;
    if (!l?.label?.trim?.()) p.push(`${n} needs text.`);
    if (!isSafeUrl(l?.url)) p.push(`${n} needs an address that starts with https://`);
    if (!flag(l?.hidden)) p.push(`${n} has a missing on/off setting.`);
  });
  c.films.forEach((f, i) => {
    const n = f?.title?.trim?.() ? `“${f.title}”` : `Film ${i + 1}`;
    if (!f?.title?.trim?.()) p.push(`${n} needs a title.`);
    if (!text(f?.text) || !text(f?.when)) p.push(`${n} is missing its text.`);
    if (!CLIP.test(f?.clip ?? '') || !STILL.test(f?.still ?? '')) p.push(`${n} needs a clip.`);
    if (f?.link !== '' && !isSafeUrl(f?.link)) p.push(`The link for ${n} must start with https://`);
    if (!flag(f?.posted) || !flag(f?.hidden)) p.push(`${n} has a missing on/off setting.`);
  });
  if (!p.length && !visibleFilms(c).length) p.push('Show at least one film.');
  return p;
}

const ARROW = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="${d}"/></svg>`;

/** asset() turns a file path into an address. The admin page uses it to show files that aren't published yet. */
export function render(c, { asset = (p) => p, base = '', preview = false, look = '' } = {}) {
  const films = visibleFilms(c).map((f) => ({ title: f.title, when: f.when, text: f.text, clip: asset(f.clip), still: asset(f.still), link: f.link, posted: f.posted }));
  const links = c.links.filter((l) => !l.hidden).map(({ label, url }) => ({ label, url }));
  const data = JSON.stringify({ films, links, motion: c.motion, preview }).replaceAll('<', '\\u003c');
  const share = new URL('assets/share.png', c.site.url).href;
  return `<!doctype html>
<html lang="en" data-setting="${esc(c.theme)}" data-theme="${c.theme === 'paper' ? 'paper' : 'signal'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.site.name)}</title>
<meta name="description" content="${esc(c.site.description)}">
<link rel="canonical" href="${esc(c.site.url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(c.site.name)}"><meta property="og:description" content="${esc(c.site.description)}"><meta property="og:url" content="${esc(c.site.url)}"><meta property="og:image" content="${esc(share)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${c.theme === 'paper' ? '#f1f2f3' : '#0d0e0f'}">
<link rel="icon" href="${base}assets/icons/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/svg+xml" href="${base}assets/icons/favicon.svg">
<link rel="apple-touch-icon" href="${base}assets/icons/icon-180.png"><link rel="manifest" href="${base}site.webmanifest">
<script src="${base}theme.js"></script>
<link rel="stylesheet" href="${base}site.css${look}">
</head>
<body>
<main class="far">
<h1 class="sr">${esc(c.site.name)}</h1>
<header>${WIDE}<div class="tools">${c.visitorSwitch ? '<button class="theme" type="button"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button>' : ''}<button class="all" type="button">See all films</button></div></header>
<div class="wheel"><div class="hub">${STACKED}</div></div>
<div class="now"><div class="txt" aria-live="polite"><h2></h2><p></p></div><p class="tag">${esc(c.site.tagline)}</p>
<div class="turn"><button type="button" aria-label="Previous film">${ARROW('M15 4 7 12l8 8')}</button><button type="button" aria-label="Next film">${ARROW('m9 4 8 8-8 8')}</button></div>
<nav aria-label="Follow">${links.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join('')}</nav></div>
</main>
<noscript><ul class="plain">${films.map((f) => `<li>${esc(f.title)}</li>`).join('')}</ul></noscript>
<script type="application/json" id="data">${data}</script>
<script src="${base}site.js"></script>
</body>
</html>
`;
}

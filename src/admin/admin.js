import { SHOWN, check, esc, render } from './core.mjs';
import { STACKED, WIDE } from './logo.mjs';

const $ = (s, el = document) => el.querySelector(s);
const { repository, branch } = document.documentElement.dataset;
const FILE = 'site.config.json';
const KEY = 'yasiinetells-key';
const AUTHOR = { name: 'yasiinetells', email: 'yasiinetells@users.noreply.github.com' };

let config;            // what is being edited
let saved = '';        // the last published settings, as text
let version = '';      // GitHub's id for the published file
const uploads = {};     // chosen files that are not published yet: path -> { base64, type }
let tab = 'look';
let open = '';         // the row being edited, for example "films.3"
let busy = false;
let store;

/* Saving: on this computer while you run "npm start", otherwise on GitHub. */

const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const localStore = {
  local: true,
  async load() { return { text: await (await fetch('../__local/config')).text(), version: '' }; },
  async upload(path, base64) { await this.put(`../__local/upload?file=${encodeURIComponent(path)}`, fromBase64(base64)); },
  async save(text) { await this.put('../__local/config', text); return ''; },
  async put(url, body) { const r = await fetch(url, { method: 'PUT', body }); if (!r.ok) throw new Error(await r.text()); },
};

function githubStore(key) {
  const call = async (path, body) => {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${repository}/contents/${path}${body ? '' : `?ref=${encodeURIComponent(branch)}`}`, {
        method: body ? 'PUT' : 'GET', cache: 'no-store',
        headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
        body: body && JSON.stringify({ ...body, branch, committer: AUTHOR, author: AUTHOR }),
      });
    } catch { throw new Error('Couldn’t reach GitHub. Check your connection and try again.'); }
    if (r.ok) return r.json();
    throw Object.assign(new Error({
      401: 'GitHub didn’t accept this key. It may have expired. Create a new one and sign in again.',
      403: 'This key isn’t allowed to change the website. It needs “Contents: Read and write” for this repository.',
      404: `This key can’t open ${repository}. Check that the key was made for that repository.`,
      409: 'The page was changed somewhere else since you opened it. Reload to get the newest version. Your unpublished changes will be lost.',
      422: 'GitHub refused the change. Reload the page and try again.',
    }[r.status] ?? `GitHub had a problem (${r.status}). Try again in a minute.`), { status: r.status });
  };
  return {
    async load() {
      const f = await call(FILE);
      return { text: new TextDecoder().decode(fromBase64(f.content.replace(/\s/g, ''))), version: f.sha };
    },
    async upload(path, base64) { await call(path, { message: `Add ${path.split('/').pop()}`, content: base64 }); },
    async save(text, sha) {
      const r = await call(FILE, { message: 'Update the website', content: toBase64(new TextEncoder().encode(text)), sha });
      return r.content.sha;
    },
  };
}

/* Settings are read and written by their path, for example "site.name". */

const get = (path) => path.split('.').reduce((o, k) => o?.[k], config);
const set = (path, value) => { const keys = path.split('.'); const last = keys.pop(); keys.reduce((o, k) => o[k], config)[last] = value; };
const asText = () => `${JSON.stringify(config, null, 2)}\n`;
const sameAsSaved = () => JSON.stringify(config) === JSON.stringify(JSON.parse(saved));

let ids = 0;
const wrap = (label, control) => { const id = `f${ids++}`; return `<div class="field"><label for="${id}">${label}</label>${control(id)}</div>`; };
const textField = (label, path, type = 'text', extra = '') => wrap(label, (id) => `<input id="${id}" type="${type}" data-path="${path}" value="${esc(get(path))}" ${extra}>`);
const area = (label, path) => wrap(label, (id) => `<textarea id="${id}" data-path="${path}">${esc(get(path))}</textarea>`);
const select = (label, path, options) => wrap(label, (id) => `<select id="${id}" data-path="${path}">${Object.entries(options).map(([v, t]) => `<option value="${esc(v)}" ${v === get(path) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`);
const toggle = (label, path) => `<label class="check"><input type="checkbox" data-path="${path}" ${get(path) ? 'checked' : ''}> ${label}</label>`;
const address = (path) => (uploads[path] ? `data:${uploads[path].type};base64,${uploads[path].base64}` : `../${path}`);
const state = (list, x) => (x.hidden ? 'Hidden' : list === 'links' ? '' : x.posted ? 'Posted' : config.filmsShown === 'all' ? 'Coming soon' : 'Not posted, so not shown');

function row(list, x, i) {
  const p = `${list}.${i}`;
  const isOpen = open === p;
  const name = esc(x.title || x.label || 'New link');
  const details = list === 'films'
    ? `${textField('Title', `${p}.title`)}${textField('Place and year (optional)', `${p}.when`)}${area('Short text', `${p}.text`)}${textField('Link to the video (optional)', `${p}.link`, 'url', 'placeholder="https://"')}
<p class="note">Without a link, the buttons open your channels.</p>${toggle('This film is posted', `${p}.posted`)}${toggle('Hide this film', `${p}.hidden`)}
<label class="pick"><input type="file" accept="video/mp4" data-clip="${i}"><span>Change the clip</span></label>`
    : `${textField('Text', `${p}.label`)}${textField('Address', `${p}.url`, 'url', 'placeholder="https://"')}${toggle('Hide this link', `${p}.hidden`)}`;
  return `<li class="${x.hidden || (list === 'films' && !x.posted && config.filmsShown === 'posted') ? 'off' : ''}"><div class="row">${list === 'films' ? `<img src="${address(x.still)}" alt="" loading="lazy">` : ''}
<div class="names"><strong>${name}</strong><small>${state(list, x)}</small></div>
<button type="button" data-move="${p},-1" aria-label="Move ${name} up" ${i === 0 ? 'disabled' : ''}>↑</button>
<button type="button" data-move="${p},1" aria-label="Move ${name} down" ${i === config[list].length - 1 ? 'disabled' : ''}>↓</button>
<button type="button" data-open="${p}" aria-expanded="${isOpen}" aria-label="${isOpen ? 'Close' : 'Edit'} ${name}">${isOpen ? 'Close' : 'Edit'}</button></div>
${isOpen ? `<div class="details">${details}<br><button type="button" class="remove" data-remove="${p}">${list === 'films' ? 'Remove film' : 'Remove link'}</button></div>` : ''}</li>`;
}

const TABS = {
  look: () => `<h2>Theme</h2><div class="themes" role="radiogroup" aria-label="Theme">${[['signal', 'Signal', STACKED], ['paper', 'Paper', STACKED], ['device', 'Match the visitor’s device', '']].map(([k, t, svg]) => `<label><input type="radio" name="theme" value="${k}" data-path="theme" ${config.theme === k ? 'checked' : ''}><span class="swatch ${k}">${svg}</span>${t}</label>`).join('')}</div>
${toggle('Let visitors switch between Signal and Paper', 'visitorSwitch')}
<h2>Movement</h2><p class="note">Visitors who ask their device for less movement never see it.</p>${toggle('Start by showing the whole wheel, then zoom in', 'motion.opening')}${toggle('Play the clip of the film in front', 'motion.clips')}`,
  films: () => `<h2>Films</h2><p class="note">The order here is the order on the wheel.</p>${select('Show on the website', 'filmsShown', SHOWN)}
<ul class="list">${config.films.map((f, i) => row('films', f, i)).join('')}</ul>
<label class="pick"><input type="file" accept="video/mp4" data-clip="new"><span>Add a film</span></label><p class="note">Choose a short, silent, upright MP4 clip under 5 MB. Its first frame becomes the picture.</p>`,
  links: () => `<h2>Links</h2><p class="note">They show at the bottom of the page. The first three also show on each film.</p><ul class="list">${config.links.map((l, i) => row('links', l, i)).join('')}</ul><button type="button" id="add">Add a link</button>`,
  words: () => `<h2>Words</h2>${textField('Name', 'site.name')}${area('Line under the whole wheel', 'site.tagline')}${area('Description for Google and shared links', 'site.description')}`,
};

function draw(keepScroll = true) {
  const form = $('#fields');
  const top = form.scrollTop;
  ids = 0;
  if (TABS[tab]) form.innerHTML = TABS[tab]();
  form.scrollTop = keepScroll ? top : 0;
  $('#editor').dataset.tab = tab;
  for (const b of document.querySelectorAll('.menu button')) b.toggleAttribute('aria-current', b.dataset.tab === tab);
}

/* Preview */

let timer;
let turn = 0;
function preview() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (check(config).length) return;
    const stage = $('#stage');
    const mine = ++turn;
    const frame = document.createElement('iframe');
    frame.title = 'Preview of your website';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin'); // the page's own security policy still applies inside
    frame.srcdoc = render(config, { asset: address, base: '../', preview: true });
    frame.addEventListener('load', () => {
      if (mine !== turn) return frame.remove();
      frame.classList.add('ready');
      for (const old of stage.querySelectorAll('iframe')) if (old !== frame) old.remove();
    });
    stage.append(frame);
    fit();
  }, 250);
}

function fit() {
  const stage = $('#stage');
  const phone = stage.dataset.size === 'phone';
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  const width = phone ? 390 : 1280;
  const scale = phone ? Math.min(1, w / width, h / 700) : Math.min(1, w / width);
  const height = phone ? Math.min(844, h / scale) : Math.min(820, h / scale);
  for (const f of stage.querySelectorAll('iframe')) Object.assign(f.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, marginLeft: `${(-width * scale) / 2}px` });
}

function say(message, bad = false) {
  const el = $('#status');
  el.textContent = message;
  el.classList.toggle('bad', bad);
}

function changed() {
  const dirty = !sameAsSaved();
  const problems = check(config);
  $('#publish').disabled = busy || !dirty || problems.length > 0;
  $('#discard').disabled = busy || !dirty;
  if (!busy) {
    if (problems.length) say(problems.slice(0, 3).join('\n'), true);
    else say(dirty ? `You have changes that aren’t ${store.local ? 'saved' : 'published'} yet.` : 'Everything is saved.');
  }
  preview();
}

async function publish() {
  if (busy || check(config).length) return;
  busy = true;
  $('#fields').inert = true;
  changed();
  const text = asText();
  try {
    say(store.local ? 'Saving…' : 'Publishing…');
    for (const [path, f] of Object.entries(uploads)) {
      // Files stay in memory for the preview until the new site is live, but are sent once.
      if (f.sent || !text.includes(`"${path}"`)) continue;
      await store.upload(path, f.base64);
      f.sent = true;
    }
    version = await store.save(text, version);
    saved = text;
    say(store.local ? 'Saved on this computer. Push to GitHub to publish it.' : 'Published. Your site is updating, which usually takes about a minute.');
    if (!store.local) waitUntilLive(text);
  } catch (e) {
    say(e.message, true);
    busy = false;
    $('#fields').inert = false;
    $('#publish').disabled = false;
    $('#discard').disabled = false;
    return;
  }
  busy = false;
  $('#fields').inert = false;
  $('#publish').disabled = true;
  $('#discard').disabled = true;
}

async function waitUntilLive(text) {
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < 40; i++) {
    await new Promise((ok) => setTimeout(ok, 6000));
    if (saved !== text) return;
    try {
      const live = await (await fetch(`../version.json?t=${Date.now()}`, { cache: 'no-store' })).json();
      if (live.settings === hash) { if (sameAsSaved()) say('Your changes are live.'); return; }
    } catch { /* The site is being replaced. Try again. */ }
  }
  if (sameAsSaved()) say('Your changes are saved, but the site hasn’t updated yet. Check the Actions tab on GitHub.', true);
}

/* Clips */

const event = (el, good) => new Promise((ok, no) => { el.addEventListener(good, ok, { once: true }); el.addEventListener('error', no, { once: true }); });

async function firstFrame(file) {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  const ready = event(v, 'loadeddata');
  v.src = URL.createObjectURL(file);
  try {
    await ready;
    if (v.videoHeight <= v.videoWidth) throw new Error('This clip isn’t upright. Choose a 9:16 clip.');
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = Math.round(480 * v.videoHeight / v.videoWidth);
    canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .85).split(',')[1];
  } finally { URL.revokeObjectURL(v.src); }
}

async function chooseClip(input) {
  const file = input.files[0];
  const which = input.dataset.clip;
  input.value = '';
  if (!file) return;
  if (!/\.mp4$/i.test(file.name)) return say('Choose an MP4 clip.', true);
  if (file.size > 5e6) return say('This clip is over 5 MB. Cut it to about 5 seconds so the page stays fast.', true);
  let still;
  try { still = await firstFrame(file); } catch (e) { return say(e instanceof Error ? e.message : 'This clip couldn’t be opened. Export it again as an H.264 MP4.', true); }
  const name = file.name.slice(0, -4);
  const base = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'film'}-${Date.now().toString(36)}`;
  const clip = `assets/clips/${base}.mp4`;
  uploads[clip] = { base64: toBase64(new Uint8Array(await file.arrayBuffer())), type: 'video/mp4' };
  uploads[`assets/clips/${base}.jpg`] = { base64: still, type: 'image/jpeg' };
  if (which === 'new') {
    config.films.unshift({ id: base, title: name.replace(/[-_]+/g, ' '), when: '', text: '', clip, still: `assets/clips/${base}.jpg`, link: '', posted: false, hidden: false });
    open = 'films.0';
  } else Object.assign(config.films[Number(which)], { clip, still: `assets/clips/${base}.jpg` });
  draw(which !== 'new');
  changed();
}

/* Events */

for (const el of document.querySelectorAll('[data-logo]')) el.insertAdjacentHTML('beforeend', el.dataset.logo === 'wide' ? WIDE : STACKED);
$('#fields').addEventListener('submit', (e) => e.preventDefault());
$('#fields').addEventListener('input', (e) => {
  const el = e.target;
  const { path } = el.dataset;
  if (!path) return;
  set(path, el.type === 'checkbox' ? el.checked : el.value);
  if (/\.(title|label)$/.test(path)) el.closest('li').querySelector('strong').textContent = el.value || 'Untitled';
  if (path === 'filmsShown' || /\.(posted|hidden)$/.test(path)) redrawKeepingFocus(`[data-path="${path}"]`);
  changed();
});
$('#fields').addEventListener('change', (e) => { if (e.target.dataset.clip) chooseClip(e.target); });
function redrawKeepingFocus(selector) { draw(); $(selector, $('#fields'))?.focus({ preventScroll: true }); }

$('#fields').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.move) {
    const [path, step] = b.dataset.move.split(',');
    const [list, n] = path.split('.');
    const i = Number(n), by = Number(step), to = `${list}.${i + by}`;
    const [x] = config[list].splice(i, 1);
    config[list].splice(i + by, 0, x);
    if (open === path) open = to; else if (open === to) open = path;
    redrawKeepingFocus(`[data-move="${to},${by}"]:not(:disabled), [data-move="${to},${-by}"]`);
  } else if (b.dataset.open) {
    open = open === b.dataset.open ? '' : b.dataset.open;
    return redrawKeepingFocus(`[data-open="${b.dataset.open}"]`);
  } else if (b.dataset.remove) {
    const [list, i] = b.dataset.remove.split('.');
    const x = config[list][i];
    if (!confirm(`Remove “${x.title || x.label || 'New link'}”?`)) return;
    config[list].splice(Number(i), 1);
    open = '';
    draw();
  } else if (b.id === 'add') {
    config.links.push({ label: '', url: '', hidden: false });
    open = `links.${config.links.length - 1}`;
    redrawKeepingFocus(`[data-path="${open}.label"]`);
  } else return;
  changed();
});

$('#publish').addEventListener('click', publish);
$('#discard').addEventListener('click', () => {
  if (!confirm('Discard your unpublished changes?')) return;
  config = JSON.parse(saved);
  open = '';
  draw();
  changed();
});
$('.menu').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  tab = b.dataset.tab;
  draw(false);
  fit();
});
for (const b of document.querySelectorAll('.sizes button')) b.addEventListener('click', () => {
  $('#stage').dataset.size = b.dataset.size;
  for (const s of b.parentElement.children) s.setAttribute('aria-pressed', s === b);
  fit();
});
addEventListener('resize', fit);
addEventListener('beforeunload', (e) => { if (config && !sameAsSaved()) e.preventDefault(); });

/* Sign in */

async function start(next) {
  const file = await next.load();
  store = next;
  saved = file.text;
  version = file.version;
  config = JSON.parse(saved);
  $('#sign-in').hidden = true;
  $('#editor').hidden = false;
  if (store.local) { $('#sign-out').hidden = true; $('#history').hidden = true; $('#publish').textContent = 'Save'; }
  draw();
  changed();
}

function forget() { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }
$('#sign-out').addEventListener('click', () => {
  if (!sameAsSaved() && !confirm('Sign out and lose your unpublished changes?')) return;
  config = undefined;
  forget();
  location.reload();
});
$('#sign-in-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const key = $('#key').value.trim();
  const button = $('button', e.target);
  button.disabled = true;
  $('#sign-in-message').textContent = '';
  try {
    await start(githubStore(key));
    ($('#remember').checked ? localStorage : sessionStorage).setItem(KEY, key);
    $('#key').value = '';
  } catch (err) { $('#sign-in-message').textContent = err.message; }
  button.disabled = false;
});

(async () => {
  if (['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('github')) {
    try { return await start(localStore); } catch { /* Not the local editor. Show the sign-in form. */ }
  }
  const key = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
  if (key) {
    try { return await start(githubStore(key)); } catch (err) {
      if (err.status === 401) forget();
      $('#sign-in-message').textContent = err.message;
    }
  }
  $('#sign-in').hidden = false;
})();

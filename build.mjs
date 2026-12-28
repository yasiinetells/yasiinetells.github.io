// Builds the site into dist/. Run "npm start" to edit and preview it on this computer.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, esc, render, visibleFilms } from './src/core.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(root, ...p);
const read = (...p) => readFile(at(...p), 'utf8');

export async function build(out = at('dist'), { everything = false } = {}) {
  const raw = await read('site.config.json');
  let config;
  try { config = JSON.parse(raw); } catch (e) { throw new Error(`site.config.json is not valid JSON: ${e.message}`); }
  const problems = check(config);
  if (!problems.length) for (const f of config.films) for (const file of [f.clip, f.still]) if (!existsSync(at(file))) problems.push(`File not found: ${file}`);
  if (problems.length) throw new Error(`Please fix site.config.json:\n- ${problems.join('\n- ')}`);

  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, 'admin'), { recursive: true });
  await mkdir(path.join(out, 'assets/clips'), { recursive: true });
  const put = (name, body) => writeFile(path.join(out, name), body);
  for (const d of ['fonts', 'icons', 'share.png']) await cp(at('assets', d), path.join(out, 'assets', d), { recursive: true });
  // Clips of hidden films stay off the live site. The local editor needs all of them.
  for (const f of everything ? config.films : visibleFilms(config)) for (const file of [f.clip, f.still]) await cp(at(file), path.join(out, file));
  await put('index.html', render(config));
  for (const f of ['site.css', 'site.js', 'theme.js']) await cp(at('src', f), path.join(out, f));
  await put('404.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | ${esc(config.site.name)}</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;padding:24px;background:#0d0e0f;color:#fff;font:700 24px/1.2 system-ui,sans-serif}a{justify-self:start;padding:14px 22px;background:#ff4625;color:#0d0e0f;text-decoration:none;font-size:18px}</style><p style="margin:0">This page doesn’t exist.</p><a href="/">See the films</a></html>\n`);
  await put('site.webmanifest', JSON.stringify({ name: config.site.name, start_url: '/', display: 'browser', background_color: '#0d0e0f', theme_color: '#0d0e0f', icons: [192, 512].map((n) => ({ src: `assets/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }));
  await put('version.json', JSON.stringify({ settings: createHash('sha256').update(raw).digest('hex') }));
  for (const f of ['admin.css', 'admin.js']) await cp(at('src/admin', f), path.join(out, 'admin', f));
  for (const f of ['core.mjs', 'logo.mjs']) await cp(at('src', f), path.join(out, 'admin', f));
  await put('admin/index.html', (await read('src/admin/index.html'))
    .replaceAll('{{repository}}', esc(config.github.repository)).replaceAll('{{branch}}', esc(config.github.branch))
    .replaceAll('{{owner}}', esc(config.github.repository.split('/')[0])));
  return config;
}

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon', woff2: 'font/woff2', ttf: 'font/ttf', mp4: 'video/mp4' };
const UPLOAD = /^assets\/clips\/[a-z0-9][\w-]*\.(mp4|jpg)$/;

/** A preview server for this computer only. The admin page can save straight to site.config.json. */
export async function serve(port = 4322) {
  const { createServer } = await import('node:http');
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  await build(undefined, { everything: true });
  let turn = Promise.resolve();
  const inTurn = (job) => (turn = turn.then(job, job));
  const server = createServer(async (req, res) => {
    const send = (code, body, type = 'text/plain; charset=utf-8', extra = {}) => res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }).end(body);
    try {
      if (!hosts.has(req.headers.host)) return send(403, 'Forbidden');
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (url.pathname.startsWith('/__local/')) {
        const { origin } = req.headers;
        if (origin && origin !== `http://${req.headers.host}`) return send(403, 'Forbidden');
        if (req.method === 'GET' && url.pathname === '/__local/config') return send(200, await read('site.config.json'), TYPES.json);
        if (req.method !== 'PUT' || !origin) return send(405, 'Not allowed');
        const chunks = []; let size = 0;
        for await (const c of req) { size += c.length; if (size > 8e6) return send(413, 'Too large'); chunks.push(c); }
        const body = Buffer.concat(chunks);
        if (url.pathname === '/__local/config') {
          const problems = check(JSON.parse(body.toString()));
          if (problems.length) return send(422, problems.join('\n'));
          await inTurn(async () => { await writeFile(at('site.config.json'), body); await build(undefined, { everything: true }); });
          return send(200, 'Saved');
        }
        const file = url.searchParams.get('file') ?? '';
        if (url.pathname === '/__local/upload' && UPLOAD.test(file)) { await writeFile(at(file), body); return send(200, 'Saved'); }
        return send(400, 'Unknown request');
      }
      let name = decodeURIComponent(url.pathname);
      if (name === '/admin') return send(302, '', undefined, { location: '/admin/' });
      if (name.endsWith('/')) name += 'index.html';
      await inTurn(async () => {
        if (name === '/index.html' || name === '/admin/index.html') await build(undefined, { everything: true });
        const file = path.join(at('dist'), path.normalize(name));
        if (!file.startsWith(at('dist') + path.sep) || !existsSync(file) || !(await stat(file)).isFile()) return send(404, await read('dist/404.html'), TYPES.html);
        const body = await readFile(file);
        const type = TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream';
        const open = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        if (range && Number(range[1]) < body.length) {
          const from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : Infinity, body.length - 1);
          return send(206, body.subarray(from, to + 1), type, { ...open, 'content-range': `bytes ${from}-${to}/${body.length}` });
        }
        send(200, body, type, open);
      });
    } catch (e) { send(500, e.message); }
  });
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.includes('--serve')) {
      const port = Number(process.env.PORT) || 4322;
      await serve(port);
      console.log(`Website:  http://localhost:${port}\nAdmin:    http://localhost:${port}/admin/\nPress Ctrl+C to stop.`);
    } else {
      const c = await build();
      console.log(`Built dist/ with ${visibleFilms(c).length} films.`);
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}

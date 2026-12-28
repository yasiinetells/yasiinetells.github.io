import assert from 'node:assert/strict';
import test from 'node:test';
import { check, isSafeUrl, render, visibleFilms } from '../src/core.mjs';

const film = (id, more = {}) => ({ id, title: id, when: '', text: 'Text', clip: `assets/clips/${id}.mp4`, still: `assets/clips/${id}.jpg`, link: '', posted: true, hidden: false, ...more });
const make = (change = () => {}) => {
  const c = {
    theme: 'signal', visitorSwitch: true, filmsShown: 'all', github: { repository: 'a/b', branch: 'main' },
    site: { name: 'Site', tagline: 'Line', description: 'About', url: 'https://example.com/' }, motion: { opening: true, clips: true },
    links: [{ label: 'YouTube', url: 'https://example.com/yt', hidden: false }], films: [film('one'), film('two', { posted: false })],
  };
  change(c);
  return c;
};
const films = (html) => JSON.parse(/id="data">(.*?)<\/script>/s.exec(html)[1]).films;

test('the sample settings are valid', () => assert.deepEqual(check(make()), []));
test('each theme is written on the page', () => {
  assert.match(render(make()), /data-setting="signal" data-theme="signal"/);
  assert.match(render(make((c) => { c.theme = 'paper'; })), /data-setting="paper" data-theme="paper"/);
  assert.match(render(make((c) => { c.theme = 'device'; })), /data-setting="device"/);
});
test('the theme button can be turned off', () => {
  assert.match(render(make()), /class="theme"/);
  assert.doesNotMatch(render(make((c) => { c.visitorSwitch = false; })), /class="theme"/);
});
test('films that are hidden or not posted stay off the page', () => {
  assert.equal(films(render(make())).length, 2);
  const c = make((x) => { x.filmsShown = 'posted'; });
  assert.deepEqual(visibleFilms(c).map((f) => f.id), ['one']);
  assert.ok(!render(c).includes('two'));
  assert.ok(!render(make((x) => { x.films[1].hidden = true; })).includes('two'));
});
test('text cannot become code', () => {
  const html = render(make((c) => { c.site.tagline = '<img src=x>'; c.films[0].title = '</script><script>alert(1)</script>'; c.links[0].label = '"><b>'; }));
  assert.ok(!html.includes('<img src=x>') && !html.includes('<script>alert') && !html.includes('"><b>'));
  assert.equal(films(html)[0].title, '</script><script>alert(1)</script>');
});
test('mistakes are caught', () => {
  const wrong = {
    theme: (c) => { c.theme = 'constructor'; }, link: (c) => { c.links[0].url = 'javascript:alert(1)'; }, clip: (c) => { c.films[0].clip = '../secret.mp4'; },
    film: (c) => { c.films[0].link = 'youtube'; }, none: (c) => { c.films = []; }, name: (c) => { c.site.name = ' '; }, motion: (c) => { delete c.motion; },
  };
  for (const [name, change] of Object.entries(wrong)) assert.ok(check(make(change)).length > 0, name);
  assert.ok(check({}).length && check(null).length);
  assert.equal(isSafeUrl('data:text/html,x'), false);
});

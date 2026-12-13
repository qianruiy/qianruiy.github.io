import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const page = readFileSync(new URL('index.html', root), 'utf8');
const cv = readFileSync(new URL('cv.html', root), 'utf8');

test('canonical URLs, social cards and the person profile use the Pages domain', () => {
  const domain = readFileSync(new URL('CNAME', root), 'utf8').trim();
  const home = `https://${domain}/`;
  const person = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(person.url, home);
  assert.equal(person.image, `${home}assets/avatar.jpg`);
  assert.ok(page.includes(`<link rel="canonical" href="${home}">`));
  assert.ok(cv.includes(`<link rel="canonical" href="${home}cv">`));
  const contacts = cv.match(/<address>([\s\S]*?)<\/address>/)[1];
  assert.ok(contacts.includes(`<a href="${home}">${domain}</a>`));
  assert.ok(contacts.includes(`href="${person.email}"`));
  assert.doesNotMatch(contacts, /github\.com/);
  assert.ok(page.includes(`<meta property="og:url" content="${home}">`));
  for (const tag of ['property="og:image"', 'name="twitter:image"']) {
    assert.ok(page.includes(`<meta ${tag} content="${home}assets/share.png">`));
  }
});

test('home and CV share one production-only tracker, excluding queries and fragments', () => {
  const domain = readFileSync(new URL('CNAME', root), 'utf8').trim();
  const ids = [page, cv].map(html => {
    const tags = html.match(/<script\b[^>]*\bdata-website-id="[^"]+"[^>]*>/g);
    assert.equal(tags?.length, 1);
    const [tag] = tags;
    assert.ok(tag.includes('src="https://cloud.umami.is/script.js"'));
    assert.ok(tag.includes(`data-domains="${domain}"`));
    for (const key of ['exclude-search', 'exclude-hash', 'do-not-track']) {
      assert.ok(tag.includes(`data-${key}="true"`));
    }
    return tag.match(/data-website-id="([^"]+)"/)[1];
  });
  assert.equal(ids[0], ids[1]);
});

test('the 404 page resolves its assets and homepage from any missing path', () => {
  const notFound = readFileSync(new URL('404.html', root), 'utf8');
  assert.match(notFound, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(notFound, /data-website-id/);
  const missing = new URL('notes/unknown/page', root);
  const homeLink = notFound.match(/<a href="([^"]+)"/)[1];
  assert.equal(new URL(homeLink, missing).pathname, '/');
  for (const [, href] of notFound.matchAll(/<link [^>]*href="([^"]+)"/g)) {
    assert.ok(href.startsWith('/assets/'));
    assert.ok(readFileSync(new URL(href.slice(1), root)).length > 0);
  }
});

test('robots advertises the sitemap and its URLs match the canonical pages', () => {
  const robots = readFileSync(new URL('robots.txt', root), 'utf8');
  const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
  const canonical = [page, cv].map(html => html.match(/rel="canonical" href="([^"]+)"/)[1]);
  assert.ok(robots.split(/\r?\n/).includes(`Sitemap: ${canonical[0]}sitemap.xml`));
  const locations = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.deepEqual(locations.sort(), canonical.sort());
});

test('only the three sports in Outside Research trigger easter eggs', () => {
  const misc = page.match(/<section id="misc"[^>]*>([\s\S]*?)<\/section>/)[1];
  const triggers = html => Array.from(html.matchAll(/data-egg="([^"]+)"/g), m => m[1]);
  assert.deepEqual(triggers(misc), ['table-tennis', 'workout', 'tennis']);
  assert.deepEqual(triggers(page), triggers(misc));
});

test('the sports entry can cancel a pending game without mounting a late court', async t => {
  const buttons = new Map(Array.from(page.matchAll(/data-egg="[^"]+"/g),
    ([attr]) => [`[${attr}]`, new EventTarget()]));
  const trigger = buttons.get('[data-egg="table-tennis"]');
  trigger.setAttribute = (key, value) => { trigger[key] = value; };
  const section = Object.assign(new EventTarget(), { querySelector: key => buttons.get(key) });
  const stage = { hidden: true, contains: () => false, replaceChildren() {} };
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: id => ({ misc: section, 'egg-stage': stage })[id],
  });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  await import('../assets/easter-eggs.js');
  trigger.dispatchEvent(new Event('click'));
  assert.equal(trigger['aria-expanded'], 'true');
  section.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  await import('../assets/games/table.js');
  assert.equal(trigger['aria-expanded'], 'false');
  assert.equal(stage.hidden, true);
});

test('the published CV matches the homepage and its download and share assets exist', () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--check'], { cwd: root });
  const pdf = cv.match(/href="([^"]+\.pdf)" download/)[1];
  assert.equal(readFileSync(new URL(pdf, root)).toString('ascii', 0, 5), '%PDF-');
  const image = new URL(page.match(/property="og:image" content="([^"]+)"/)[1]);
  const png = readFileSync(new URL(image.pathname.slice(1), root));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

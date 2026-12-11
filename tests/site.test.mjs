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
  assert.ok(page.includes(`<meta property="og:url" content="${home}">`));
  for (const tag of ['property="og:image"', 'name="twitter:image"']) {
    assert.ok(page.includes(`<meta ${tag} content="${home}assets/share.png">`));
  }
});

test('the published CV matches the homepage and its download and share assets exist', () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--check'], { cwd: root });
  const pdf = cv.match(/href="([^"]+\.pdf)" download/)[1];
  assert.equal(readFileSync(new URL(pdf, root)).toString('ascii', 0, 5), '%PDF-');
  const image = new URL(page.match(/property="og:image" content="([^"]+)"/)[1]);
  const png = readFileSync(new URL(image.pathname.slice(1), root));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

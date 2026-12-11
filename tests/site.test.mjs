import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const page = readFileSync(new URL('index.html', root), 'utf8');

test('the published CV matches the homepage and its download and share assets exist', () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--check'], { cwd: root });
  const cv = readFileSync(new URL('cv.html', root), 'utf8');
  const pdf = cv.match(/href="([^"]+\.pdf)" download/)[1];
  assert.equal(readFileSync(new URL(pdf, root)).toString('ascii', 0, 5), '%PDF-');
  const image = new URL(page.match(/property="og:image" content="([^"]+)"/)[1]);
  const png = readFileSync(new URL(image.pathname.slice(1), root));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

// Edit the shared sections in index.html, run `node scripts/build.mjs`, then
// publish the generated files with the site. No server-side rendering needed.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const home = read('index.html');
const profile = JSON.parse(home.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1]);
const homepage = new URL(profile.url);

// Reuse the homepage's four top-level sections verbatim, in résumé order.
const sections = ['education', 'experience', 'publications', 'awards'].map(id => {
  const start = home.indexOf(`<section id="${id}"`);
  const end = home.indexOf('</section>', start);
  if (start < 0 || end < 0) throw Error(`Missing section: ${id}`);
  return home.slice(start, end + '</section>'.length);
});
const content = `
  <!-- Generated from index.html by node scripts/build.mjs. -->
  <header class="masthead">
    <h1>${profile.name}</h1>
    <address>
      <span class="email"><a href="${profile.email}">${profile.email.replace('mailto:', '')}</a></span><br>
      <a href="${homepage.href}">${homepage.host}</a>
    </address>
  </header>

    ${sections.join('\n\n    ')}
`;
const template = read('cv.html');
const main = /(<main class="resume">)[^]*?(<\/main>)/;
if (!main.test(template)) throw Error('Missing résumé container');
const cv = template.replace(main, (_, start, end) => start + content + end);
if (process.argv.includes('--check')) {
  if (cv !== template) throw Error('Stale CV. Run node scripts/build.mjs.');
  process.exit(0);
}

const share = `<!doctype html>
<meta charset="utf-8">
<base href="${root.href}">
<link rel="stylesheet" href="assets/fonts.css">
<style>
  body { margin:0; padding:76px 86px; background:#f8fafc; color:#17212a; font: 28px 'IBM Plex Sans'; }
  header, footer { display:flex; align-items:center; justify-content:space-between; }
  header { color:#365c80; font-weight:500; }
  img { width:80px; }
  h1 { font:600 104px/1.12 'Source Serif 4'; letter-spacing:-3px; margin:78px 0 14px; }
  p { font-size:42px; color:#365c80; margin:0; }
  footer { position:absolute; left:86px; right:86px; bottom:64px; border-top:2px solid #d5dfe7; padding-top:24px; color:#596878; font-size:25px; }
  .tiles { display:grid; grid-template-columns:repeat(4,16px); gap:5px; }
  i { height:16px; background:#d9e4ed; }
  i:nth-child(-n+2),i:nth-child(5),i:nth-child(6) { background:#6388a9; }
</style>
<header><img src="assets/favicon.svg" alt="Q"><div class="tiles">${'<i></i>'.repeat(16)}</div></header>
<h1>${profile.name}</h1>
<p>${profile.knowsAbout[0]}</p>
<footer><span>Computer Science, ${profile.affiliation.name}</span><span>${homepage.host}</span></footer>`;

// Render local files with a disposable profile. Set CHROME to override the executable.
const chrome = process.env.CHROME || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const dir = mkdtempSync(join(tmpdir(), 'qianrui-site-'));
function render(name, html, args) {
  const path = join(dir, name);
  writeFileSync(path, html);
  execFileSync(chrome, [
    '--headless', '--no-first-run', '--disable-background-networking', '--force-device-scale-factor=1',
    `--user-data-dir=${dir}/profile`, '--virtual-time-budget=1000', ...args, pathToFileURL(path).href,
  ], {timeout: 30000});
}
try {
  const pdf = join(dir, 'cv.pdf');
  const png = join(dir, 'share.png');
  // Print the static résumé without loading analytics or interactive controls.
  const printable = cv.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  render('cv.html', printable.replace('<head>', `<head><base href="${root.href}">`), [
    '--no-pdf-header-footer', `--print-to-pdf=${pdf}`,
  ]);
  render('share.html', share, ['--window-size=1200,630', `--screenshot=${png}`]);
  copyFileSync(pdf, new URL('assets/Qianrui-Yang-CV.pdf', root));
  copyFileSync(png, new URL('assets/share.png', root));
  writeFileSync(new URL('cv.html', root), cv);
} finally {
  rmSync(dir, {recursive:true, force:true, maxRetries:3});
}

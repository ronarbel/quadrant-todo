// Guards for the offline app shell: the version shown in Settings must match
// the service worker's cache, and every shipped file must be precached.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { APP_VERSION } from '../src/logic.js';

const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const ls = d => readdirSync(new URL(d, root)).filter(f => !f.startsWith('.')).map(f => d + f);
const sw = read('sw.js');
const SHELL = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));

test('CACHE_VERSION matches the version shown in Settings', () => {
  assert.equal(sw.match(/const CACHE_VERSION = '([^']+)';/)[1], APP_VERSION);
});
test('SHELL lists exactly the shipped files, and they exist', () => {
  assert.deepEqual([...SHELL].sort(), ['./', 'index.html', 'styles.css', 'manifest.webmanifest', ...ls('src/'), ...ls('icons/')].sort());
  for (const p of SHELL) if (p !== './') assert.ok(existsSync(new URL(p, root)), p);
});
test('manifest is standalone with relative URLs and both icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([m.name, m.short_name, m.start_url, m.scope, m.display, m.orientation], ['Quadrant', 'Quadrant', './', './', 'standalone', 'portrait']);
  assert.deepEqual(m.icons.map(i => [i.src, i.sizes, i.type]), [['icons/icon-192.png', '192x192', 'image/png'], ['icons/icon-512.png', '512x512', 'image/png']]);
});
test('index.html links are relative and the head matches SPEC §9', () => {
  const h = read('index.html');
  for (const s of ['viewport-fit=cover', '<link rel="manifest" href="manifest.webmanifest">', '<link rel="apple-touch-icon" href="icons/apple-touch-icon-180.png">',
    '<meta name="apple-mobile-web-app-title" content="Quadrant">', '<script type="module" src="src/main.js"></script>']) assert.ok(h.includes(s), s);
  assert.ok(!/(href|src)="\//.test(h), 'no root-relative URLs');
});
// The "Update ready" banner asks the waiting service worker to take over.
// The waiting one is always the newer sw.js, so every version must keep this.
test('sw.js switches over when the page asks, and only then', () => {
  assert.match(sw, /addEventListener\('message', event => \{\s*if \(event\.data === 'skip-waiting'\) self\.skipWaiting\(\);/);
  assert.equal(sw.match(/skipWaiting\(/g).length, 1, 'skipWaiting only in the message handler');
});
// GitHub Pages' CDN can serve an old file for minutes after a push, even to
// cache: 'reload'. Fetching each file under a URL unique to this version
// (a CDN miss) keeps an old store.js from mixing into a new version.
test('install fetches every file under a version-specific URL and checks logic.js', () => {
  assert.match(sw, /fetch\(new Request\(`\$\{url\}\?v=\$\{CACHE_VERSION\}`, \{ cache: 'reload' \}\)\)/);
  assert.match(sw, /cache\.put\(url, res\)/, 'stored under the plain name the page asks for');
  assert.match(sw, /url === 'src\/logic\.js'[\s\S]*?includes\(`'\$\{CACHE_VERSION\}'`\)/, 'logic.js must carry this version');
});
test('About sheet links go to the three sources, over https, opening outside the app', () => {
  const about = read('index.html').match(/<dialog[^>]*id="about"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  const links = [...about.matchAll(/<a\b([^>]*)>/g)].map(m => m[1]);
  assert.deepEqual(links.map(a => a.match(/href="([^"]+)"/)?.[1]), [
    'https://www.youtube.com/watch?v=oTugjssqOT0',
    'https://www.presidency.ucsb.edu/documents/address-the-second-assembly-the-world-council-churches-evanston-illinois',
    'https://www.franklincovey.com/courses/the-7-habits/habit-3/',
  ]);
  for (const a of links) { assert.match(a, /target="_blank"/); assert.match(a, /rel="noopener"/); }
});

test("About grid has FranklinCovey's four quadrants and examples, word for word", () => {
  const about = read('index.html').match(/<dialog[^>]*id="about"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  const boxes = [...about.matchAll(/<div class="mq q(\d)[^"]*"[^>]*>([\s\S]*?)<\/ul><\/div>/g)];
  assert.deepEqual(boxes.map(([, q, body]) => [q, body.match(/<i class="n">\d<\/i>([^<]+)</)?.[1],
    [...body.matchAll(/<li>([^<]*)<\/li>/g)].map(m => m[1])]), [
    ['1', 'Necessity', ['Crises', 'Emergency meetings', 'Last-minute deadlines', 'Pressing problems', 'Unforeseen events']],
    ['2', 'Effectiveness', ['Proactive work', 'Important goals', 'Creative thinking', 'Planning and prevention', 'Relationship building', 'Learning and renewal', 'Recreation']],
    ['3', 'Distraction', ['Needless interruptions', 'Unnecessary reports', 'Irrelevant meetings', "Other people's minor issues", 'Unimportant email, tasks, phone calls, status posts, etc.']],
    ['4', 'Waste', ['Trivial work', 'Avoidance activities', 'Excessive relaxation, television, gaming, internet', 'Time-wasters', 'Gossip']],
  ]);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { relative } from 'node:path';
import { DOMParser, parseHTML } from 'linkedom';
import { createHash } from 'node:crypto';

const dist = new URL('../dist/', import.meta.url);
const root = new URL('../', import.meta.url);
const files = readdirSync(dist, { recursive: true }).filter((name) => name.endsWith('.html'));
const documents = new Map(files.map((file) => [file, parseHTML(readFileSync(new URL(file, dist), 'utf8')).document]));
const homepage = documents.get('index.html');
const entriesPage = documents.get('entries/index.html');

test('homepage renders the disclosure archive and links to entries', () => {
  assert.equal(homepage.querySelector('main').innerHTML, documents.get('cves/index.html').querySelector('main').innerHTML);
  assert.ok(homepage.querySelector('nav a[href="/"][aria-current="page"]'));
  assert.ok(homepage.querySelector('nav a[href="/entries/"]'));
});

test('all public routes render complete HTML without relying on JavaScript', () => {
  for (const file of ['index.html', 'cves/index.html', 'about/index.html', 'entries/free-boost/index.html', 'entries/geometrydash/index.html', '404.html']) assert.ok(documents.has(file), file);
  for (const [file, doc] of documents) {
    assert.equal(doc.documentElement.lang, 'en', file);
    assert.equal(doc.querySelectorAll('main').length, 1, file);
    assert.equal(doc.querySelectorAll('h1').length, 1, file);
    assert.ok(doc.querySelector('title').textContent.includes('forrof'), file);
    assert.ok(doc.querySelector('meta[name="description"]').content, file);
    assert.ok(doc.querySelector('link[rel="canonical"]').href.startsWith('https://forrof.github.io/'), file);
    assert.equal(doc.querySelectorAll('nav[aria-label="Main navigation"] a[aria-current="page"]').length, 1, file);
    assert.ok(doc.querySelector('a[href="#main"]'), file);
    assert.equal(doc.querySelectorAll('form, [contenteditable], astro-island').length, 0, file);
    const ids = [...doc.querySelectorAll('[id]')].map((element) => element.id);
    assert.equal(new Set(ids).size, ids.length, `${file}: unique IDs`);
  }
  const cves = documents.get('cves/index.html');
  if (!cves.querySelector('.ff-entry')) assert.match(cves.querySelector('main').textContent, /No assigned CVEs yet/);
  assert.ok(documents.has('about/index.html'), 'about page exists');
  assert.equal(documents.has('projects/index.html'), false, 'no standalone projects page');
  assert.equal(documents.get('404.html').querySelector('meta[name="robots"]').content, 'noindex');
});

test('share cards use the page metadata and a local 1200×630 PNG', () => {
  const image = readFileSync(new URL('images/forrof.png', dist));
  assert.equal(image.toString('ascii', 1, 4), 'PNG');
  assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
  for (const [file, doc] of documents) {
    const og = (property) => doc.querySelector(`meta[property="og:${property}"]`).content;
    assert.equal(og('title'), doc.title, file);
    assert.equal(og('description'), doc.querySelector('meta[name="description"]').content, file);
    assert.equal(og('url'), doc.querySelector('link[rel="canonical"]').href, file);
    assert.equal(og('type'), doc.querySelector('main article.ff-article') ? 'article' : 'website', file);
    assert.equal(og('image'), 'https://forrof.github.io/images/forrof.png', file);
    assert.deepEqual([og('image:width'), og('image:height')], ['1200', '630']);
    assert.ok(og('image:alt'));
    assert.equal(doc.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
  }
});

const readXml = (name) => new DOMParser().parseFromString(readFileSync(new URL(name, dist), 'utf8'), 'application/xml');

test('RSS lists exactly the visible entries and disclosures, newest first', () => {
  const feed = readXml('rss.xml');
  assert.equal(feed.documentElement.getAttribute('version'), '2.0');
  const items = [...feed.querySelectorAll('channel > item')];
  const expected = [homepage, entriesPage].flatMap(doc => [...doc.querySelectorAll('.ff-entry :is(h2,h3) a')]
    .map(a => new URL(a.getAttribute('href'), 'https://forrof.github.io').href));
  assert.deepEqual(items.map(item => item.querySelector('link').textContent).sort(), expected.sort());
  let previous = Infinity;
  for (const item of items) {
    const link = item.querySelector('link').textContent;
    const doc = documents.get(new URL(link).pathname.slice(1) + 'index.html');
    assert.equal(item.querySelector('guid').textContent, link);
    assert.equal(item.querySelector('description').textContent, doc.querySelector('meta[name="description"]').content);
    const date = Date.parse(item.querySelector('pubDate').textContent);
    assert.ok(date <= previous, link);
    previous = date;
  }
  for (const doc of documents.values()) {
    assert.equal(doc.querySelector('link[rel="alternate"][type="application/rss+xml"]').href, 'https://forrof.github.io/rss.xml');
    assert.ok(doc.querySelector('footer a[href="/rss.xml"]'));
  }
});

test('sitemap lists each indexable canonical URL exactly once', () => {
  const index = readXml('sitemap-index.xml');
  assert.equal(index.querySelector('sitemap loc').textContent, 'https://forrof.github.io/sitemap-0.xml');
  assert.ok(readFileSync(new URL('robots.txt', dist), 'utf8').includes('Sitemap: https://forrof.github.io/sitemap-index.xml'));
  const canonical = new Set();
  for (const doc of documents.values()) {
    assert.equal(doc.querySelector('link[rel="sitemap"]').getAttribute('href'), '/sitemap-index.xml');
    if (!doc.querySelector('meta[name="robots"][content="noindex"]')) canonical.add(doc.querySelector('link[rel="canonical"]').href);
  }
  const locations = [...readXml('sitemap-0.xml').querySelectorAll('url loc')].map(loc => loc.textContent);
  assert.deepEqual(locations.sort(), [...canonical].sort());
});

test('about is an empty shell with no introduction or project list', () => {
  const document = documents.get('about/index.html');
  assert.match(document.querySelector('.ff-section-head h1').textContent, /about/);
  const body = document.querySelector('main .ff-about');
  assert.ok(body, 'the prose container exists for writing');
  assert.equal(body.getAttribute('aria-empty'), 'true', 'marked empty until written');
  assert.equal(body.textContent.trim(), '', 'no introduction text');
  assert.equal(document.querySelectorAll('main .ff-entry, main .ff-about-projects').length, 0, 'no project rows');
  assert.equal(document.querySelector('nav a[href="/about/"][aria-current="page"]') !== null, true, 'nav marks About as current');
  assert.equal(document.querySelector('nav a[href="/projects/"]'), null, 'no projects nav link');
});

test('the entries page lists the new article while keeping removed posts and CVEs out', () => {
  const links = [...entriesPage.querySelectorAll('.ff-entry h2 a')];
  assert.deepEqual(links.map((link) => link.getAttribute('href')), ['/entries/is-freezing-ram-a-thing/']);
  assert.equal(links[0].textContent, 'Is freezing RAM a thing?????');
  assert.equal(entriesPage.querySelector('main .ff-empty'), null);
  for (const id of ['free-boost', 'geometrydash']) {
    assert.equal(entriesPage.querySelector(`a[href="/entries/${id}/"]`), null);
    assert.ok(documents.get(`entries/${id}/index.html`).querySelector('.ff-prose'));
  }
  assert.equal(entriesPage.querySelector('main a[href^="/cves/"], main .ff-status'), null);
  assert.ok(entriesPage.querySelector('nav a[href="/"]'));
  assert.ok(entriesPage.querySelector('.ff-disclosure-counter'));
});

test('the freezing-RAM entry preserves the updated writing and renders its images, math, and references', () => {
  const id = 'is-freezing-ram-a-thing';
  const document = documents.get(`entries/${id}/index.html`);
  assert.ok(document);
  assert.equal(document.querySelector('h1').textContent, 'Is freezing RAM a thing?????');
  assert.equal(document.querySelector('.ff-byline time').getAttribute('datetime'), '2026-09-15');
  const markdown = readFileSync(new URL(`src/content/entries/${id}.md`, root), 'utf8').split('---\n').slice(2).join('---\n').trim();
  // Author text is unchanged apart from title metadata, image/caption markup, and disclaimer labels.
  assert.equal(createHash('sha256').update(markdown).digest('hex'), '8bfb90b841e5230ffaa94d6de074fb9389bb3bd9b54327d74db6b9f6ac60c320');
  assert.equal(document.querySelector('.ff-image-caption').textContent, '^|me fr');
  assert.ok(document.querySelector('.ff-prose').textContent.includes('Photos of the real experiment (Obviously not real):'));
  const expectedMath = [...markdown.matchAll(/\$\$([\s\S]*?)\$\$|\$([^$\n]+)\$/g)].map((match) => (match[1] ?? match[2]).trim());
  const renderedMath = [...document.querySelectorAll('.katex annotation[encoding="application/x-tex"]')].map((element) => element.textContent.trim());
  assert.deepEqual(renderedMath, expectedMath);
  assert.equal(document.querySelectorAll('.katex-display').length, 4);
  assert.equal(document.querySelector('.katex-error, .ff-prose script'), null);
  assert.equal(document.querySelectorAll('.ff-prose table').length, 3);
  assert.equal(document.querySelectorAll('[data-footnotes] ol > li').length, 6);
  assert.ok(document.getElementById('8-but-modern-memory-encryption-changes-the-game'));
  assert.ok(document.querySelector('a[href="https://ro.ecu.edu.au/adf/162/"]'));
  const images = [
    ['FrozonoHacker.png', 1254, 1254, '388cfa3b6c46eea3784b80246a63099cf86ff3dc2c9a1f5b4ed56f46e580bf03'],
    ['BrainBoom.jpg', 1000, 562, '3278b5f3cb9409b0fd6b04c0eaaca8ac25b39f485ad04745adcc11d007bde35b'],
    ['capa.jpg', 550, 481, '8f9fee62791fd4cf49b9521044983c6e86ae51d5cd3c0790787300a899c14fcc'],
    ['Luigui.jpg', 800, 774, '766b4adaf372ae3c8dc752c6efb03621f1c35fa00f22452143db7c4bfe226e4c'],
    ['CoolRam.jpg', 750, 751, '95d6072f628792e39fad6f7dbc53180374fd2940bf6c87ff6f38b035c1115269'],
    ['fancoool.png', 1448, 1086, '18accd2c4c43e072fc9e8602b96ea92cbec4563ce0e0ba4e99f2eea23610aa86'],
  ];
  assert.deepEqual([...document.querySelectorAll('.ff-prose img')].map((image) => image.getAttribute('src')), images.map(([name]) => `/images/${id}/${name}`));
  for (const [name, width, height, digest] of images) {
    const path = `images/${id}/${name}`;
    const image = document.querySelector(`.ff-prose img[src="/${path}"]`);
    assert.equal(Number(image.getAttribute('width')), width);
    assert.equal(Number(image.getAttribute('height')), height);
    assert.equal(image.getAttribute('loading'), 'lazy');
    assert.equal(image.getAttribute('decoding'), 'async');
    assert.equal(image.parentElement.getAttribute('href'), `/${path}`);
    assert.equal(createHash('sha256').update(readFileSync(new URL(`public/${path}`, root))).digest('hex'), digest);
    assert.deepEqual(readFileSync(new URL(path, dist)), readFileSync(new URL(`public/${path}`, root)));
  }
  assert.ok(readFileSync(new URL('sitemap-0.xml', dist), 'utf8').includes(`https://forrof.github.io/entries/${id}/`));
});

test('every internal page, asset, and heading link resolves in the build', () => {
  for (const [file, doc] of documents) {
    const base = new URL(file === 'index.html' ? '/' : file.replace(/index\.html$/, ''), 'https://forrof.github.io/');
    for (const element of doc.querySelectorAll('[href], [src]')) {
      const value = element.getAttribute('href') ?? element.getAttribute('src');
      const url = new URL(value, base);
      if (url.origin !== base.origin) continue;
      // Órbita is a separate Pages deployment on the same host, verified live on 2026-10-26.
      // Exempt only its explicit project action; all archive routes/assets remain checked.
      if (element.matches('.ff-project-links a') && url.href === 'https://forrof.github.io/orbita/') continue;
      const path = decodeURIComponent(url.pathname).replace(/^\//, '');
      let target = new URL(path || 'index.html', dist);
      if (existsSync(target) && statSync(target).isDirectory()) target = new URL('index.html', target.href.endsWith('/') ? target : `${target.href}/`);
      assert.ok(existsSync(target), `${file}: missing ${value}`);
      if (url.hash && target.pathname.endsWith('.html')) {
        const targetFile = relative(dist.pathname, target.pathname);
        assert.ok(documents.get(targetFile)?.getElementById(decodeURIComponent(url.hash.slice(1))), `${file}: missing anchor ${value}`);
      }
    }
  }
});

test('only the freezing-RAM opening image is reduced by 25 percent and centered', () => {
  const css = readFileSync(new URL('src/styles/site.css', root), 'utf8');
  const selector = '.site .ff-prose img[src="/images/is-freezing-ram-a-thing/FrozonoHacker.png"]';
  const rule = css.slice(css.indexOf(selector) + selector.length).match(/^\s*\{([^}]+)\}/)?.[1];
  assert.ok(rule, 'The image-specific sizing rule exists');
  assert.match(rule, /width:\s*75%;/);
  assert.match(rule, /margin-inline:\s*auto;/);
  assert.match(css, /\.site \.ff-prose img\s*\{[^}]*max-width:\s*100%;[^}]*height:\s*auto;/);
  const matches = [...documents.entries()].flatMap(([file, document]) => [...document.querySelectorAll(selector)].map((image) => ({ file, image })));
  assert.equal(matches.length, 1, 'Other article images keep their original sizing');
  assert.equal(matches[0].file, 'entries/is-freezing-ram-a-thing/index.html');
  assert.equal(matches[0].image, documents.get(matches[0].file).querySelector('.ff-prose img'));
});

test('all original evidence images and raw Markdown remain byte-identical', () => {
  const assets = readdirSync(new URL('public/writeups/', root), { recursive: true });
  let images = 0;
  for (const asset of assets) {
    const source = new URL(`public/writeups/${asset}`, root);
    if (!statSync(source).isFile()) continue;
    assert.deepEqual(readFileSync(new URL(`writeups/${asset}`, dist)), readFileSync(source), asset);
    if (asset.endsWith('.png')) images++;
  }
  assert.ok(images >= 10);
  for (const name of ['free-boost', 'geometrydash']) {
    const doc = documents.get(`entries/${name}/index.html`);
    assert.ok(doc.querySelectorAll('.ff-prose img').length > 0);
    for (const image of doc.querySelectorAll('.ff-prose img')) {
      assert.ok(Number(image.getAttribute('width')) > 0);
      assert.ok(Number(image.getAttribute('height')) > 0);
      assert.equal(image.getAttribute('loading'), 'lazy');
      assert.equal(image.parentElement.getAttribute('href'), image.getAttribute('src'));
    }
    for (const heading of doc.querySelectorAll('.ff-prose h2, .ff-prose h3')) assert.equal(heading.querySelector('a').getAttribute('href'), `#${heading.id}`);
    assert.equal(doc.querySelectorAll('.ff-masthead').length, 0);
  }
});

test('migration preserves the original writing and code, apart from moved metadata and heading levels', () => {
  const boost = readFileSync(new URL('public/writeups/htb-free-boost.md', root), 'utf8');
  const migratedBoost = readFileSync(new URL('src/content/entries/free-boost.md', root), 'utf8').split('---\n').slice(2).join('---\n').trim();
  assert.equal(migratedBoost, boost.slice(boost.indexOf('## Challenge Description')).trim());
  const geometry = readFileSync(new URL('public/writeups/geometrydash.md', root), 'utf8');
  const migratedGeometry = readFileSync(new URL('src/content/entries/geometrydash.md', root), 'utf8').split('---\n').slice(2).join('---\n').trim();
  assert.equal(migratedGeometry, geometry.replace(/^# /gm, '## ').trim());
  const doc = documents.get('entries/free-boost/index.html');
  const originalCode = [...boost.matchAll(/```powershell\n([\s\S]*?)```/g)].map((match) => match[1].trim());
  const renderedCode = [...doc.querySelectorAll('.ff-prose pre code')].map((block) => block.textContent.trim());
  assert.deepEqual(renderedCode, originalCode);
});

test('approved artwork is server-rendered, decorative, and contains no rejected symbols', () => {
  for (const [selector, rows, columns] of [['[data-iris]', 25, 57], ['[data-knot]', 24, 56]]) {
    const art = homepage.querySelector(selector);
    const lines = art.textContent.split('\n');
    assert.equal(lines.length, rows);
    assert.ok(lines.every((line) => line.length === columns));
    assert.ok(art.closest('[aria-hidden="true"]'));
  }
  for (const doc of documents.values()) {
    for (const art of doc.querySelectorAll('.ff-ascii')) assert.doesNotMatch(art.textContent, /[01\u4e00-\u9fff]/);
    assert.equal(doc.querySelector('[data-motion-toggle]').hidden, true);
  }
});

test('artwork counters are accessible, server-rendered, and match the public archive', () => {
  const rows = [...documents.get('cves/index.html').querySelectorAll('.ff-entry')];
  const assigned = rows.filter((row) => row.querySelector('.ff-status').textContent.endsWith('CVE assigned')).length;
  const expected = { assigned, pending: rows.length - assigned, published: rows.length };
  for (const [file, document] of documents) {
    const masthead = document.querySelector('.ff-masthead');
    if (!masthead) {
      assert.equal(document.querySelector('.ff-disclosure-counter'), null, `${file}: reading pages stay uncluttered`);
      continue;
    }
    const counter = masthead.querySelector('.ff-disclosure-counter');
    assert.ok(counter, file);
    assert.equal(counter.getAttribute('role'), 'group');
    assert.equal(counter.getAttribute('aria-label'), 'Public disclosure counts');
    assert.equal(counter.closest('[aria-hidden="true"], [hidden]'), null, `${file}: counts must not be decorative`);
    assert.deepEqual([...counter.querySelectorAll('dt')].map((term) => term.textContent), ['CVEs assigned', 'advisoriespending CVE']);
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(counter.querySelector(`[data-count="${key}"]`).textContent, String(value).padStart(2, '0'), `${file}: ${key}`);
    }
    for (const art of masthead.querySelectorAll('.ff-ascii, .ff-masthead-foot')) assert.equal(art.getAttribute('aria-hidden'), 'true');
  }
});

test('published output contains no source templates or private configuration', () => {
  for (const path of ['src', 'docs', 'tests', '.git', '.env', 'package.json', 'node_modules']) assert.equal(existsSync(new URL(path, dist)), false, path);
  const styles = readdirSync(new URL('_astro/', dist)).filter((file) => file.endsWith('.css')).map((file) => readFileSync(new URL(`_astro/${file}`, dist), 'utf8')).join('');
  assert.ok(styles.includes('.woff2'));
  assert.doesNotMatch(styles, /fonts\.googleapis|fonts\.gstatic/);
});

test('the original eight public advisories retain their credited details and visible CVE status', () => {
  const verified = [
    ['goshs-labs/goshs', 'GHSA-2q29-798w-6qcp'],
    ['patriksimek/vm2', 'GHSA-98xx-8mx4-x7cm'],
    ['patriksimek/vm2', 'GHSA-h85j-hv3c-qfgq'],
    ['patriksimek/vm2', 'GHSA-46pr-c5wc-xffx'],
    ['patriksimek/vm2', 'GHSA-6w8r-xxw2-g3hx'],
    ['doobidoo/mcp-memory-service', 'GHSA-5p27-64mv-pr73'],
    ['flytohub/flyto-core', 'GHSA-wmwj-g59x-c8px'],
    ['seaweedfs/seaweedfs', 'GHSA-3j72-rgq3-c2j7'],
  ];
  const sitemap = readFileSync(new URL('sitemap-0.xml', dist), 'utf8');
  for (const [repository, identifier] of verified) {
    const route = `/cves/${identifier.toLowerCase()}/`;
    const detail = documents.get(`${route.slice(1)}index.html`);
    assert.ok(detail, identifier);
    const source = `https://github.com/${repository}/security/advisories/${identifier}`;
    assert.ok(detail.querySelector(`.ff-facts a[href="${source}"]`), identifier);
    assert.ok(detail.querySelector(`.ff-reference-list a[href="${source}"]`), identifier);
    assert.ok(detail.querySelector('.ff-byline').textContent.includes('forrof'), identifier);
    assert.ok(detail.querySelector('.ff-facts time'), identifier);
    const title = detail.querySelector('h1').textContent;
    assert.doesNotMatch(title, /GHSA-|CVE-\d/);
    assert.ok(detail.querySelector('title').textContent.startsWith(title));
    assert.doesNotMatch(detail.querySelector('title').textContent, /GHSA-/);
    for (const heading of ['description', 'impact']) assert.ok(detail.getElementById(heading), `${identifier}: ${heading}`);
    const sections = [...detail.querySelectorAll('.ff-prose h2, .ff-prose h3')].map((heading) => heading.id);
    assert.equal(detail.getElementById('description').tagName, 'H2');
    assert.equal(detail.getElementById('impact').tagName, 'H3');
    assert.ok(sections.indexOf('impact') > sections.indexOf('description'));
    assert.ok(detail.querySelector(`.ff-prose blockquote a[href="${source}"]`));
    assert.match(detail.querySelector('.ff-prose blockquote').textContent, /reproduced verbatim.*Exploit and reproduction details are omitted/);
    assert.equal(detail.querySelector('#poc'), null);
    if (repository !== 'doobidoo/mcp-memory-service') {
      assert.equal(detail.getElementById('summary').tagName, 'H3');
      assert.equal(detail.getElementById('details').tagName, 'H3');
    }
    const assigned = [...detail.querySelectorAll('.ff-facts dt')].some((term) => term.textContent === 'CVE');
    const status = assigned ? 'Confirmed, published, CVE assigned' : 'Confirmed, published, waiting for CVE';
    assert.ok(detail.querySelector('.ff-facts').textContent.includes(status), identifier);
    const row = documents.get('cves/index.html').querySelector(`a[href="${route}"]`)?.closest('.ff-entry');
    assert.equal(row?.querySelector('h3')?.textContent, title, `CVE archive: title for ${identifier}`);
    assert.equal(row?.querySelector('.ff-status')?.textContent, `Status: ${status}`, `CVE archive: ${identifier}`);
    assert.equal(entriesPage.querySelector(`a[href="${route}"]`), null, `Entries exclude ${identifier}`);
    assert.ok(sitemap.includes(`https://forrof.github.io${route}`), identifier);
  }
  assert.ok(documents.get('cves/ghsa-2q29-798w-6qcp/index.html').querySelector('#version-note'));
  assert.ok(documents.get('cves/ghsa-2q29-798w-6qcp/index.html').querySelector('#severity-note'));
  const oauth = documents.get('cves/ghsa-5p27-64mv-pr73/index.html');
  assert.ok(oauth.querySelector('#workarounds'));
  assert.match(oauth.querySelector('.ff-prose').textContent, /OAuth is off by default/);
  assert.ok(oauth.querySelector('#patches'));
  assert.ok(oauth.querySelector('#precondition-and-what-it-means-for-severity'));
});

test('NIST assignments map to the existing vm2 URLs and update all disclosure counters', () => {
  // Original NVD mappings were checked on 2026-09-20; public GitHub assignments rechecked 2026-10-26.
  const assignments = [
    ['CVE-2026-92938', 'ghsa-6w8r-xxw2-g3hx'],
    ['CVE-2026-92939', 'ghsa-46pr-c5wc-xffx'],
    ['CVE-2026-92940', 'ghsa-h85j-hv3c-qfgq'],
    ['CVE-2026-92941', 'ghsa-98xx-8mx4-x7cm'],
  ];
  const archive = documents.get('cves/index.html');
  assert.equal(archive.querySelectorAll('.ff-entry').length, 13);
  assert.equal(archive.querySelectorAll('.ff-cve-id').length, 7);
  for (const [cve, id] of assignments) {
    const detail = documents.get(`cves/${id}/index.html`);
    const source = `https://nvd.nist.gov/vuln/detail/${cve}`;
    assert.equal(detail.querySelector(`.ff-facts a[href="${source}"]`).textContent, `${cve} ↗`);
    assert.ok(detail.querySelector(`.ff-reference-list a[href="${source}"]`));
    assert.ok(detail.querySelector('.ff-facts time[datetime="2026-10-26"]'));
    assert.match(detail.querySelector('.ff-facts').textContent, /Confirmed, published, CVE assigned/);
    const row = archive.querySelector(`a[href="/cves/${id}/"]`).closest('.ff-entry');
    assert.equal(row.querySelector('.ff-cve-id').getAttribute('href'), source);
    const link = row.querySelector('.ff-cve-id');
    assert.equal(link.firstChild.textContent, cve, 'the identifier text is exact');
    assert.match(link.textContent, /^CVE-\d{4}-\d+\S$/, 'a single new-window glyph follows it');
    assert.equal(row.querySelector('.ff-status').textContent, 'Status: Confirmed, published, CVE assigned');
    assert.doesNotMatch(row.querySelector('h3').textContent, /CVE-|GHSA-/);
  }
  const seaweed = documents.get('cves/ghsa-3j72-rgq3-c2j7/index.html');
  assert.match(seaweed.querySelector('.ff-facts').textContent, /Confirmed, published, waiting for CVE/);
  assert.match(seaweed.querySelector('.ff-facts').textContent, /4\.24 through 4\.42/);
  assert.match(seaweed.querySelector('.ff-facts').textContent, /Not specified in the published advisory/);
  assert.match(seaweed.querySelector('.ff-facts').textContent, /Critical · 9\.3/);
  assert.equal(seaweed.querySelector('.ff-byline time').getAttribute('datetime'), '2026-09-18');
  for (const route of ['index.html', 'cves/index.html', 'about/index.html']) {
    const counter = documents.get(route).querySelector('.ff-disclosure-counter');
    for (const [key, expected] of Object.entries({ assigned: '07', pending: '06', published: '13' })) {
      assert.equal(counter.querySelector(`[data-count="${key}"]`).textContent, expected, `${route}: ${key}`);
    }
  }
});

test('CVEs and unassigned advisories have separate accessible sections without duplicate disclosures', () => {
  const archive = documents.get('cves/index.html');
  const groups = [
    ['assigned-cves', 7, '[cve]'],
    ['advisories', 6, '[advisory]'],
  ];
  const links = [];
  assert.equal(archive.querySelector('nav[aria-label="Disclosure categories"]'), null);
  assert.equal(archive.querySelector('section[aria-labelledby="assigned-cves"] header p'), null);
  for (const [id, count, type] of groups) {
    const section = archive.querySelector(`section[aria-labelledby="${id}"]`);
    assert.ok(section);
    assert.equal(section.querySelector(`#${id}`).tagName, 'H2');
    assert.equal(section.querySelectorAll('.ff-entry').length, count);
    assert.ok(section.querySelector('h2').textContent.includes(`[${String(count).padStart(2, '0')}]`));
    for (const row of section.querySelectorAll('.ff-entry')) {
      const link = row.querySelector('h3 a');
      assert.ok(link);
      links.push(link.getAttribute('href'));
      assert.equal(row.querySelector('.ff-type').textContent, type);
      assert.equal(Boolean(row.querySelector('.ff-cve-id')), id === 'assigned-cves');
      const detail = documents.get(`${link.getAttribute('href').slice(1)}index.html`);
      assert.ok(detail.querySelector('.ff-byline').textContent.includes(type));
      const verified = link.getAttribute('href') === '/cves/ghsa-mfgm-4p7x-3ccr/' ? '2026-11-26' : '2026-10-26';
      assert.ok(detail.querySelector(`.ff-facts time[datetime="${verified}"]`));
    }
    const dates = [...section.querySelectorAll('.ff-title-row time')].map((time) => time.getAttribute('datetime'));
    assert.deepEqual(dates, [...dates].sort().reverse());
  }
  assert.equal(links.length, 13);
  assert.equal(new Set(links).size, 13);
});

test('the newly published Argo CD advisory has verified credit, versions, and pending status', () => {
  const id = 'ghsa-mfgm-4p7x-3ccr';
  const route = `/cves/${id}/`;
  const source = 'https://github.com/argoproj/argo-cd/security/advisories/GHSA-mfgm-4p7x-3ccr';
  const detail = documents.get(`cves/${id}/index.html`);
  assert.ok(detail);
  assert.match(detail.querySelector('h1').textContent, /^Repository create with upsert/);
  assert.doesNotMatch(detail.querySelector('h1').textContent, /GHSA-|CVE-/);
  assert.equal(detail.querySelector('.ff-byline time').getAttribute('datetime'), '2026-11-24');
  assert.ok(detail.querySelector('.ff-facts time[datetime="2026-11-26"]'));
  for (const selector of ['.ff-facts', '.ff-reference-list', '.ff-prose blockquote']) {
    assert.ok(detail.querySelector(`${selector} a[href="${source}"]`));
  }
  assert.match(detail.querySelector('.ff-prose blockquote').textContent, /credits forrof alongside other researchers.*not a verbatim copy/);
  const facts = detail.querySelector('.ff-facts').textContent;
  assert.match(facts, /Confirmed, published, waiting for CVE/);
  assert.match(facts, /v2: >= 2\.14\.0; v3: >= 3\.0\.0, < 3\.4\.15 \|\| >= 3\.5\.0, < 3\.5\.9 \|\| >= 3\.6\.0, < 3\.6\.3/);
  assert.match(facts, /3\.4\.15, 3\.5\.9, 3\.6\.3; no v2 patch listed/);
  assert.match(facts, /High · 7\.7/);
  assert.equal(detail.querySelector('.ff-facts a[href^="https://nvd.nist.gov/"]'), null);
  for (const heading of ['description', 'impact', 'patches', 'workarounds']) assert.ok(detail.getElementById(heading));
  assert.match(detail.querySelector('.ff-prose').textContent, /built-in read-only role is not sufficient/);
  assert.match(detail.querySelector('.ff-prose').textContent, /source hydrator and a successful connection test/);
  const archive = documents.get('cves/index.html');
  const section = archive.querySelector('section[aria-labelledby="advisories"]');
  assert.equal(section.querySelector('h3 a').getAttribute('href'), route);
  assert.equal(archive.querySelectorAll(`h3 a[href="${route}"]`).length, 1);
  assert.equal(entriesPage.querySelector(`main a[href="${route}"]`), null);
  assert.ok(readFileSync(new URL('sitemap-0.xml', dist), 'utf8').includes(`https://forrof.github.io${route}`));
  assert.equal(documents.has('cves/ghsa-j329-jw7j-rxjm/index.html'), false, 'Do not list an advisory without verified public forrof credit');
});

test('new Mautic and Yamcs records match their public reporter credits and assignments', () => {
  // Anonymous repository API responses verified on 2026-10-26, including shared reporter credits.
  const records = [
    ['mautic/mautic', 'GHSA-mxjf-pghx-h299', 'CVE-2026-115188', '2026-10-26', 'Remote Code Execution in Campaign Import', '7.2.2'],
    ['mautic/mautic', 'GHSA-h7pm-79gc-8867', 'CVE-2026-115189', '2026-10-26', 'Twig Sandbox Escape in Theme Templates', '5.2.12, 6.0.10, 7.2.2'],
    ['mautic/mautic', 'GHSA-wfhm-289v-79vp', 'CVE-2026-115194', '2026-10-26', 'Arbitrary File Read via Path Traversal in Asset API', '5.2.12, 6.0.10, 7.2.2'],
    ['yamcs/yamcs', 'GHSA-wqq5-5w4p-m569', null, '2026-10-01', 'Instance reconfiguration allows YAML structure injection through template arguments', '5.13.6'],
  ];
  const sitemap = readFileSync(new URL('sitemap-0.xml', dist), 'utf8');
  for (const [repository, identifier, cve, published, title, fixed] of records) {
    const route = `/cves/${identifier.toLowerCase()}/`;
    const detail = documents.get(`${route.slice(1)}index.html`);
    const source = `https://github.com/${repository}/security/advisories/${identifier}`;
    assert.equal(detail.querySelector('h1').textContent, title);
    assert.equal(detail.querySelector('.ff-byline time').getAttribute('datetime'), published);
    assert.ok(detail.querySelector(`.ff-facts a[href="${source}"]`));
    assert.ok(detail.querySelector(`.ff-reference-list a[href="${source}"]`));
    assert.ok(detail.querySelector(`.ff-prose blockquote a[href="${source}"]`));
    assert.match(detail.querySelector('.ff-prose blockquote').textContent, /credits forrof alongside other researchers.*not a verbatim copy/);
    assert.ok(detail.querySelector('.ff-facts').textContent.includes(fixed));
    assert.equal(detail.querySelector('.ff-facts a[href^="https://nvd.nist.gov/"]')?.textContent ?? null, cve ? `${cve} ↗` : null);
    for (const heading of ['description', 'summary', 'impact']) assert.ok(detail.getElementById(heading));
    assert.equal(detail.querySelector('#poc, .ff-prose script'), null);
    assert.equal(entriesPage.querySelector(`main a[href="${route}"]`), null);
    assert.ok(sitemap.includes(`https://forrof.github.io${route}`));
  }
  const yamcs = documents.get('cves/ghsa-wqq5-5w4p-m569/index.html');
  assert.match(yamcs.querySelector('.ff-prose').textContent, /Code-execution impact depends on available templates and installed services/);
  assert.doesNotMatch(yamcs.querySelector('.ff-facts').textContent, /CVE-2026-55559/);
});

test('source explanation and remediation snippets render intact as static code', () => {
  for (const file of readdirSync(new URL('src/content/cves/', root)).filter((file) => file.endsWith('.md'))) {
    const source = readFileSync(new URL(`src/content/cves/${file}`, root), 'utf8');
    const expected = [...source.matchAll(/```\w+\n([\s\S]*?)```/g)].map((match) => match[1].trim());
    const document = documents.get(`cves/${file.replace('.md', '')}/index.html`);
    const actual = [...document.querySelectorAll('.ff-prose pre code')].map((block) => block.textContent.trim());
    assert.deepEqual(actual, expected, file);
    assert.equal(document.querySelector('.ff-prose script'), null, file);
    assert.equal(document.querySelector('#defensive-configuration-example'), null, 'No added examples presented as source text');
  }
  const flyto = documents.get('cves/ghsa-wmwj-g59x-c8px/index.html');
  assert.ok(flyto.getElementById('suggested-remediation'));
  assert.equal(flyto.querySelector('.ff-prose pre code').textContent.trim(), 'return await instance.run()');
});


test('approved verbatim Description excerpts retain their verified wording', () => {
  // Original seven checked against the public API on 2026-09-15; SeaweedFS on 2026-09-20.
  // These snapshots cover selected safe passages, not the omitted full descriptions.
  const verified = [
    [
      "ghsa-3j72-rgq3-c2j7",
      "e7b3bb30a3341a0f439878cbebbb9bcdb8288b595abd33c72f3009ddd66fa07c"
    ],
    [
      "ghsa-2q29-798w-6qcp",
      "2e87dbfddaabbe11d3137619d195ef1bef491132e8f41aab193b943f0d1ae20d"
    ],
    [
      "ghsa-46pr-c5wc-xffx",
      "93cd574241fd57e7e514a4b33497dcad600ba8473d3d8695099dbf13232f428a"
    ],
    [
      "ghsa-5p27-64mv-pr73",
      "93898fbd88196540ead08a77f506c6feb58fc6c4032832d5474da2fe59f24a68"
    ],
    [
      "ghsa-6w8r-xxw2-g3hx",
      "4f25b42729463a3ffde8afa3572b31af2c083cccf5fb3f731c7e4555320bc410"
    ],
    [
      "ghsa-98xx-8mx4-x7cm",
      "793ec8485eb22a4ae65ab7bbcaf3bb86aa53dbb8307668de822835e4f4a95633"
    ],
    [
      "ghsa-h85j-hv3c-qfgq",
      "e03154e54493446bb2f1f72bd67a7949b3469233a0893e65ff41010072bb2396"
    ],
    [
      "ghsa-wmwj-g59x-c8px",
      "271c9f3fe94bdc8ebeba134cc695f30b9b2a681cb9f6287b362d5601e2155d74"
    ]
  ];
  for (const [id, digest] of verified) {
    const markdown = readFileSync(new URL('src/content/cves/' + id + '.md', root), 'utf8');
    const description = markdown.slice(markdown.indexOf('## Description')).split('\n## Version note')[0].trim();
    assert.equal(createHash('sha256').update(description).digest('hex'), digest, id);
  }
});

test('CVE typography uses the archive monospace without changing regular blog posts', () => {
  for (const [file, document] of documents) {
    assert.equal(Boolean(document.querySelector('article.ff-advisory')), /^cves\/[^/]+\/index\.html$/.test(file), file);
  }
  const css = readFileSync(new URL('src/styles/site.css', root), 'utf8');
  assert.match(css, /--ff-reading:\s*"Literata Variable"/);
  assert.match(css, /\.site \.ff-advisory\s*\{\s*--ff-reading:\s*var\(--ff-mono\)/);
  assert.match(css, /\.site \.ff-advisory \.ff-prose\s*\{[^}]*font-size:\s*1\.0625rem;\s*line-height:\s*1\.85/);
  assert.match(css, /\.site \.ff-advisory h1\s*\{[^}]*font-size:\s*clamp\(1\.5rem, 3cqw, 2rem\)/);
  for (const face of ['400-italic', '700', '700-italic']) assert.ok(css.includes(`@fontsource/ibm-plex-mono/latin-${face}.css`));
  let bundledFonts = 0;
  for (const filename of readdirSync(new URL('_astro/', dist)).filter((file) => file.endsWith('.css'))) {
    const stylesheet = new URL(`_astro/${filename}`, dist);
    for (const match of readFileSync(stylesheet, 'utf8').matchAll(/url\(([^)]+\.woff2)\)/g)) {
      const font = match[1].startsWith('/') ? new URL(match[1].slice(1), dist) : new URL(match[1], stylesheet);
      assert.ok(existsSync(font), `${filename}: font ${match[1]}`);
      assert.equal(readFileSync(font).subarray(0, 4).toString(), 'wOF2');
      bundledFonts++;
    }
  }
  assert.ok(bundledFonts > 0, 'Font asset checks must run against the build');
});

test('article section colors remain distinct and readable on the dark background', () => {
  const css = readFileSync(new URL('src/styles/site.css', root), 'utf8');
  const token = (name) => css.match(new RegExp(`--ff-${name}:\\s*(#[a-fA-F0-9]{6})`))[1];
  const luminance = (hex) => {
    const channels = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255).map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  const background = luminance(token('bg'));
  for (const name of ['accent', 'subheading']) assert.ok((luminance(token(name)) + .05) / (background + .05) >= 4.5, name);
  assert.notEqual(token('accent'), token('subheading'));
  assert.match(css, /\.ff-prose h2\s*\{[^}]*color:\s*var\(--ff-accent\)/);
  assert.match(css, /\.ff-prose h3\s*\{[^}]*color:\s*var\(--ff-subheading\)/);
  assert.match(css, /\.ff-prose strong\s*\{[^}]*font-weight:\s*650;[^}]*color:\s*var\(--ff-subheading\)/);
});

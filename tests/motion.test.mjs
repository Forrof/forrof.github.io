import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { initArt } from '../src/scripts/art.ts';

test('navigation underlines on hover and cross-fades viewport snapshots between pages', () => {
  const { document } = parseHTML(readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'));
  assert.ok(document.querySelector('meta[name="astro-view-transitions-enabled"][content="true"]'));
  assert.equal(document.querySelector('main[data-astro-transition-scope]'), null, 'main stays in the viewport snapshot across scroll resets');
  const css = readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8');
  assert.match(css, /::view-transition-group\(root\)\s*\{[^}]*animation-duration: 260ms/);
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*::view-transition-group[^}]*animation: none !important/);
  assert.equal(document.querySelector('[data-astro-transition-persist="forrof-radio"]') !== null, true, 'radio persists across swaps');
  const hover = css.match(/\.ff-nav a::after\s*\{[^}]*\}/)?.[0];
  assert.ok(hover, 'nav links draw an ::after rule');
  assert.match(hover, /transform: scaleX\(0\)/, 'rule is hidden at rest');
  assert.match(css, /\.ff-nav a:hover::after[^\{]*\{\s*transform: scaleX\(1\)/, 'rule grows on hover');
  assert.match(css, /\.ff-nav a\[aria-current="page"\]::after\s*\{[^}]*transform: scaleX\(1\)/, 'current page keeps the rule');
  assert.doesNotMatch(css, /\.ff-nav a\[aria-current="page"\]\s*\{[^}]*text-decoration: underline/, 'no legacy text underline');
});

test('CVE identifier links show a centered new-window mark and open in a new tab', () => {
  const { document } = parseHTML(readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'));
  const links = [...document.querySelectorAll('.ff-tags .ff-cve-id')];
  assert.ok(links.length >= 7);
  for (const link of links) {
    assert.equal(link.getAttribute('target'), '_blank');
    assert.match(link.getAttribute('rel'), /noopener/);
    assert.match(link.getAttribute('rel'), /noreferrer/);
    // The link is a flex row: the identifier text, then the new-window mark.
    assert.equal(link.childNodes.length, 2, 'identifier text + mark span');
    assert.equal(link.firstChild.nodeType, 3);
    assert.match(link.firstChild.textContent, /^CVE-\d{4}-\d+$/, 'identifier is the first child');
    const mark = link.querySelector('.ff-new-window');
    assert.ok(mark, 'a new-window mark follows the identifier');
    assert.equal(mark.getAttribute('aria-hidden'), 'true', 'the mark is decorative');
    assert.match(link.textContent, /^CVE-\d{4}-\d+\S$/, 'mark is a single non-space glyph');
  }
  const css = readFileSync(new URL('../src/styles/site.css', import.meta.url), 'utf8');
  const row = css.match(/\.ff-tags\s*\{[^}]*\}/)?.[0];
  assert.match(row, /align-items: center/, 'tag items are centered on the row, not hung from the baseline');
  assert.match(row, /font-size: 0\.875rem/, 'the row sets one primary size');
  // A shared baseline only reads as aligned when the primary items are the same size.
  const type = css.match(/\.ff-tags \.ff-type\s*\{[^}]*\}/)?.[0];
  const status = css.match(/\.ff-tags \.ff-status\s*\{[^}]*\}/)?.[0];
  assert.doesNotMatch(type, /font-size/, 'the [cve] label inherits the row size');
  assert.doesNotMatch(status, /font-size/, 'the status inherits the row size');
  const link = css.match(/\.ff-tags \.ff-cve-id\s*\{[^}]*\}/)?.[0];
  assert.doesNotMatch(link, /font-size/, 'the identifier link inherits the row size');
  assert.match(link, /white-space: nowrap/, 'identifier never wraps');
  assert.match(link, /display: inline-flex[^}]*align-items: center/, 'the mark is centered on the identifier with flexbox');
  assert.match(css, /\.ff-new-window\s*\{[^}]*line-height: 1/, 'the mark uses line-height 1 like the heading count');
  assert.match(css, /\.ff-disclosure-heading h2\s*\{[^}]*display: flex[^}]*align-items: center/, 'the heading centers its title and count with flexbox');
  assert.match(css, /\.ff-tags > span:not\(\.ff-type\):not\(\.ff-status\)\s*\{[^}]*font-size: 0\.75rem/, 'secondary tags stay smaller');
});

function harness({ reduced = false, stored = null, storageBlocked = false } = {}) {
  const { window, document } = parseHTML(readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'));
  const jobs = new Map();
  const observers = [];
  const changes = [];
  const media = { matches: reduced, addEventListener: (_event, callback) => changes.push(callback) };
  const storage = new Map(stored ? [['forrof:motion', stored]] : []);
  let serial = 0;
  globalThis.window = window;
  globalThis.document = document;
  window.matchMedia = () => media;
  Object.defineProperty(document, 'hidden', { value: false, writable: true });
  globalThis.localStorage = {
    getItem(key) { if (storageBlocked) throw new Error('Blocked'); return storage.get(key) ?? null; },
    setItem(key, value) { if (storageBlocked) throw new Error('Blocked'); storage.set(key, value); },
  };
  globalThis.requestAnimationFrame = (callback) => { jobs.set(++serial, callback); return serial; };
  globalThis.cancelAnimationFrame = (id) => jobs.delete(id);
  globalThis.IntersectionObserver = class {
    targets = [];
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target) { this.targets.push(target); }
    disconnect() { this.targets = []; }
    emit(isIntersecting) { this.callback(this.targets.map((target) => ({ target, isIntersecting }))); }
  };
  const root = document.getElementById('forrof-site');
  const cleanup = initArt(root);
  const button = root.querySelector('[data-motion-toggle]');
  return {
    root, button, jobs, storage, document, cleanup,
    visible(value) { observers[0].emit(value); },
    reduce(value) { media.matches = value; changes.forEach((callback) => callback()); },
    tick(time) { const pending = [...jobs.values()]; jobs.clear(); pending.forEach((callback) => callback(time)); },
    text() { return root.querySelector('[data-iris]').textContent; },
    hide(value) { document.hidden = value; document.dispatchEvent(new window.Event('visibilitychange')); },
  };
}

test('the real controller animates, pauses, persists, resumes, and suspends offscreen', () => {
  const page = harness();
  assert.equal(page.button.hidden, false);
  page.visible(true);
  const initial = page.text();
  page.tick(1000); page.tick(1200); page.tick(1400);
  assert.notEqual(page.text(), initial);
  page.button.click();
  assert.equal(page.root.dataset.motion, 'off');
  assert.equal(page.button.getAttribute('aria-pressed'), 'false');
  assert.equal(page.storage.get('forrof:motion'), 'off');
  assert.equal(page.jobs.size, 0);
  const paused = page.text();
  page.tick(3000);
  assert.equal(page.text(), paused);
  page.button.click(); page.tick(4000); page.tick(4200); page.tick(4400);
  assert.notEqual(page.text(), paused);
  page.hide(true);
  assert.equal(page.jobs.size, 0);
  page.hide(false);
  assert.equal(page.jobs.size, 1);
  page.visible(false);
  assert.equal(page.jobs.size, 0);
  page.visible(true);
  assert.equal(page.jobs.size, 1);
  page.cleanup();
  assert.equal(page.jobs.size, 0);
});

test('system reduced motion overrides animation and live preference changes', () => {
  const page = harness({ reduced: true });
  page.visible(true);
  assert.equal(page.jobs.size, 0);
  assert.equal(page.root.dataset.motion, 'off');
  assert.equal(page.button.disabled, true);
  page.reduce(false);
  assert.equal(page.jobs.size, 1);
  page.reduce(true);
  assert.equal(page.jobs.size, 0);
  page.cleanup();
});

test('a saved pause survives navigation and blocked storage remains usable', () => {
  const saved = harness({ stored: 'off' });
  saved.visible(true);
  assert.equal(saved.jobs.size, 0);
  assert.equal(saved.root.dataset.motion, 'off');
  saved.cleanup();
  const blocked = harness({ storageBlocked: true });
  blocked.visible(true);
  assert.equal(blocked.jobs.size, 1);
  assert.doesNotThrow(() => blocked.button.click());
  assert.equal(blocked.jobs.size, 0);
  blocked.cleanup();
});

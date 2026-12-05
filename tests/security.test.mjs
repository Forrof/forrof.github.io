import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import evidenceImages from '../src/lib/rehype-images.mjs';

test('evidence image paths cannot follow a symlink outside public', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, 'public');
  mkdirSync(directory);
  writeFileSync(join(root, 'outside.png'), 'fixture');
  symlinkSync(join(root, 'outside.png'), join(directory, 'image.png'));
  const tree = { children: [{type: 'element', tagName: 'img', properties: {src: '/image.png'}}] };
  assert.throws(() => evidenceImages({directory})(tree), /inside public/);
});

test('every published HTML page sets CSP before scripts and ships only local bundled scripts', () => {
  const dist = new URL('../dist/', import.meta.url);
  const pages = readdirSync(dist, {recursive:true}).filter(p => p.endsWith('.html'));
  assert.ok(pages.length);
  for (const page of pages) {
    const html = readFileSync(new URL(page, dist), 'utf8');
    const {document} = parseHTML(html);
    const policy = document.head.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content;
    assert.ok(policy?.split('; ').includes("script-src 'self'"), page);
    assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), page);
    for (const script of document.querySelectorAll('script')) {
      assert.match(script.getAttribute('src') ?? '', /^\/_astro\/[\w.-]+\.js$/, page);
      assert.equal(script.textContent.trim(), '', page);
    }
  }
});

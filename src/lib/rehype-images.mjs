import { closeSync, fstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';

// Keep the original evidence files and URLs; reserve space and link to full size.
export default function evidenceImages({ directory = 'public' } = {}) {
  const publicDirectory = realpathSync(directory);
  function walk(node) {
    if (!node.children) return;
    node.children = node.children.map((child) => {
      if (child.type !== 'element' || child.tagName !== 'img') { walk(child); return child; }
      const source = child.properties?.src;
      if (typeof source !== 'string' || !source.startsWith('/') || source.startsWith('//')) return child;
      const file = resolve(publicDirectory, `.${decodeURIComponent(source.split(/[?#]/)[0])}`);
      if (!file.startsWith(publicDirectory + sep)) throw new Error('Image path must stay inside public/.');
      const physical = realpathSync(file);
      if (!physical.startsWith(publicDirectory + sep)) throw new Error('Image path must stay inside public/.');
      const fd = openSync(physical, 'r');
      try {
        if (!fstatSync(fd).isFile()) throw new Error('Image must be a regular file.');
        const bytes = Buffer.alloc(24);
        if (readSync(fd, bytes, 0, bytes.length, 0) === 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
          child.properties.width = bytes.readUInt32BE(16);
          child.properties.height = bytes.readUInt32BE(20);
        }
      } finally { closeSync(fd); }
      child.properties.loading = 'lazy';
      child.properties.decoding = 'async';
      if (node.tagName === 'a') return child;
      return {
        type: 'element', tagName: 'a',
        properties: { href: source, target: '_blank', rel: ['noopener', 'noreferrer'], className: ['ff-image-link'], ariaLabel: `Open full-size image: ${child.properties.alt || 'article figure'}` },
        children: [child],
      };
    });
  }
  return walk;
}

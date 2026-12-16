import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { assignedCve } from '../lib/advisories';
import { publishedCves, publishedEntries } from '../lib/content';

export const GET: APIRoute = async ({ site }) => {
  if (!site) throw new Error('RSS requires a configured site URL.');
  const [entries, disclosures] = await Promise.all([publishedEntries(), publishedCves()]);
  const items = [
    ...entries.filter(({ data }) => data.showInIndex).map(({ id, data }) => ({
      title: data.title,
      link: `/entries/${id}/`,
      description: data.summary,
      pubDate: new Date(data.published),
      categories: [data.type, ...data.tags],
    })),
    ...disclosures.map(({ data }) => ({
      title: `${assignedCve(data) ?? data.identifier}: ${data.title}`,
      // A later CVE assignment must not change the item's permalink or GUID.
      link: `/cves/${data.identifier.toLowerCase()}/`,
      description: data.summary,
      pubDate: new Date(data.published),
      categories: ['advisory', ...data.tags],
    })),
  ].sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime() || a.link.localeCompare(b.link));

  return rss({
    site,
    title: 'forrof',
    description: 'Security advisories, technical articles, and writeups by forrof.',
    xmlns: { atom: 'http://www.w3.org/2005/Atom' },
    customData: `<language>en</language><atom:link href="${new URL('/rss.xml', site)}" rel="self" type="application/rss+xml" />`,
    items,
  });
};

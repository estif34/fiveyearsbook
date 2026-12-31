import { MAIN_ORIGIN } from './urls';

export interface DocMeta {
  slug: string;
  filename: string;
  title: string;
  description: string;
  body: string;
}

const rawDocs = import.meta.glob('../../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function extractDescription(body: string): string {
  const lines = body.split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('>') || line.startsWith('|') || line.startsWith('```')) continue;
    const clean = line
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*/g, '');
    if (clean.length < 30) continue;
    return clean.length > 155 ? clean.slice(0, 152).replace(/\s+\S*$/, '') + '…' : clean;
  }
  return 'Fiveyearsbook documentation — a local-first five-year journal diary.';
}

let cachedList: DocMeta[] | null = null;

export function getDocList(): DocMeta[] {
  if (cachedList) return cachedList;
  cachedList = Object.entries(rawDocs)
    .map(([path, body]) => {
      const filename = path.split('/').pop() || path;
      const slug = filename.replace(/\.md$/, '');
      const headingMatch = body.match(/^#\s+(.+)$/m);
      const title = headingMatch ? headingMatch[1].replace(/[*_`]/g, '').trim() : slug;
      return { slug, filename, title, description: extractDescription(body), body };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));
  return cachedList;
}

export const LANDING_SEO = {
  title: 'Fiveyearsbook — Free Five-Year Journal & Diary App',
  description:
    'Free, open-source five-year journal and diary app. Write a line a day, see five years on one page, with AES-256 encryption and SQLite backups.',
  path: '/',
  canonical: `${MAIN_ORIGIN}/`,
};

export function canonicalForDoc(slug: string): string {
  return `${MAIN_ORIGIN}/docs/${slug}`;
}

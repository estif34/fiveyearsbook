import { describe, it, expect } from 'vitest';
import { LANDING_SEO, canonicalForDoc, getDocList } from '../src/lib/docMeta';

describe('SEO metadata', () => {
  it('landing title and description target five-year journal and diary keywords', () => {
    expect(LANDING_SEO.title).toContain('Fiveyearsbook');
    expect(LANDING_SEO.title).toMatch(/Five-Year Journal/i);
    expect(LANDING_SEO.title).toMatch(/Diary/i);
    expect(LANDING_SEO.description.length).toBeGreaterThan(100);
    expect(LANDING_SEO.description.length).toBeLessThanOrEqual(165);
    expect(LANDING_SEO.canonical).toBe('https://fiveyearsbook.com/');
  });

  it('exposes 9 docs chapters with clean slugs, titles, and meta descriptions under 160 chars', () => {
    const docs = getDocList();
    expect(docs.length).toBe(9);
    for (const d of docs) {
      expect(d.slug).toMatch(/^\d{2}-[a-z0-9-]+$/);
      expect(d.title.length).toBeGreaterThan(3);
      expect(d.description.length).toBeGreaterThan(20);
      expect(d.description.length).toBeLessThanOrEqual(160);
      expect(canonicalForDoc(d.slug)).toBe(`https://fiveyearsbook.com/docs/${d.slug}`);
    }
  });
});

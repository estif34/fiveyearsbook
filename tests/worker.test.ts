import { describe, it, expect } from 'vitest';
import worker from '../src/worker';

describe('Cloudflare edge Worker robots header guard', () => {
  it('marks app.* subdomain HTML responses noindex without affecting main domain', async () => {
    const fakeHtml = '<html><head><meta name="robots" content="index, follow" /></head><body>hi</body></html>';
    const env = {
      ASSETS: {
        async fetch() {
          return new Response(fakeHtml, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
        },
      },
    };

    const appRes = await worker.fetch(new Request('https://app.fiveyearsbook.com/'), env);
    expect(appRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await appRes.text()).toContain('content="noindex, nofollow"');

    const mainRes = await worker.fetch(new Request('https://fiveyearsbook.com/'), env);
    expect(mainRes.headers.get('x-robots-tag')).toBeNull();
  });
});

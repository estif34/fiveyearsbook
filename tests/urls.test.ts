import { describe, it, expect, afterEach } from 'vitest';
import { appTarget, docsTarget, homeTarget, isAppSubdomain } from '../src/lib/urls';

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) {
    // @ts-expect-error cleanup mock
    delete globalThis.window;
  } else {
    globalThis.window = originalWindow;
  }
});

function mockHost(host: string) {
  globalThis.window = { location: { hostname: host } } as unknown as Window & typeof globalThis;
}

describe('host & subdomain URL routing', () => {
  it('routes between fiveyearsbook.com and app.fiveyearsbook.com on production root host', () => {
    mockHost('fiveyearsbook.com');
    expect(isAppSubdomain()).toBe(false);
    expect(appTarget()).toEqual({ href: 'https://app.fiveyearsbook.com/', external: true });
    expect(appTarget('/settings')).toEqual({ href: 'https://app.fiveyearsbook.com/settings', external: true });
    expect(appTarget('?date=2031-01-01')).toEqual({ href: 'https://app.fiveyearsbook.com/?date=2031-01-01', external: true });
    expect(docsTarget()).toEqual({ href: '/docs', external: false });
    expect(docsTarget('05-backups-and-data')).toEqual({ href: '/docs/05-backups-and-data', external: false });
    expect(homeTarget()).toEqual({ href: '/', external: false });
  });

  it('serves the app at root on app.fiveyearsbook.com and links out to main domain for landing & docs', () => {
    mockHost('app.fiveyearsbook.com');
    expect(isAppSubdomain()).toBe(true);
    expect(appTarget()).toEqual({ href: '/', external: false });
    expect(appTarget('?date=2026-05-01')).toEqual({ href: '/?date=2026-05-01', external: false });
    expect(appTarget('/insights')).toEqual({ href: '/insights', external: false });
    expect(homeTarget()).toEqual({ href: 'https://fiveyearsbook.com/', external: true });
    expect(docsTarget()).toEqual({ href: 'https://fiveyearsbook.com/docs', external: true });
    expect(docsTarget('07-architecture')).toEqual({ href: 'https://fiveyearsbook.com/docs/07-architecture', external: true });
  });

  it('serves /app on localhost and www.fiveyearsbook.com', () => {
    mockHost('localhost');
    expect(isAppSubdomain()).toBe(false);
    expect(appTarget()).toEqual({ href: '/app', external: false });
    expect(appTarget('?date=2026-05-01')).toEqual({ href: '/app?date=2026-05-01', external: false });
    expect(appTarget('/settings')).toEqual({ href: '/app/settings', external: false });

    mockHost('www.fiveyearsbook.com');
    expect(appTarget()).toEqual({ href: 'https://app.fiveyearsbook.com/', external: true });
  });
});

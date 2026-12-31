/**
 * Lightweight pass-through entry for Cloudflare Workers Static Assets.
 *
 * Static files and SPA fallback are served by env.ASSETS. This Worker only adds
 * host-aware search-engine headers so the private app subdomain is never indexed,
 * even by crawlers that never execute JavaScript:
 *   - app.* subdomains get X-Robots-Tag: noindex, nofollow and robots meta rewritten to noindex.
 */

interface AssetEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: AssetEnv): Promise<Response> {
    const url = new URL(request.url);
    const response = await env.ASSETS.fetch(request);

    if (!url.hostname.startsWith('app.')) return response;

    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');

    const contentType = headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      let html = await response.text();
      html = html.replace(
        /<meta name="robots" content="[^"]*"\s*\/?>/,
        '<meta name="robots" content="noindex, nofollow" />',
      );
      headers.delete('content-length');
      return new Response(html, { status: response.status, headers });
    }

    return new Response(response.body, { status: response.status, headers });
  },
};

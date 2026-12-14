// Cloudflare Worker for cardsenal.com: serves the product page, /privacy and /support from the
// production API on Cloud Run, so the site lives on our own domain without a Google load balancer.
// Set up by hand in the Cloudflare dashboard (see README.md next to this file); keep this file in
// step with what is deployed there.
//
// Only the public pages are passed through. The app keeps calling the run.app URL for the API,
// so sign-in rate limits still see the user's own IP rather than Cloudflare's.

const ORIGIN = 'https://cardsenal-api-jkasqhfdnq-de.a.run.app';
const PAGES = /^\/(?:|guide\/?|privacy\/?|support\/?|site\/[A-Za-z0-9.-]+)$/;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    // One address: www.cardsenal.com → cardsenal.com
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    // Crawlers (X's above all) read robots.txt before fetching a page for its share card;
    // answering it with a redirect to the home page can cost the card.
    if (url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nAllow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (!PAGES.test(url.pathname)) return Response.redirect(`${url.origin}/`, 302);

    const upstream = await fetch(`${ORIGIN}${url.pathname}${url.search}`, {
      method: request.method,
      headers: {
        'Accept-Language': request.headers.get('Accept-Language') ?? '',
        Accept: request.headers.get('Accept') ?? '*/*',
      },
      // Screenshots and the icon change only with a deploy: let Cloudflare keep them a day.
      cf: url.pathname.startsWith('/site/') ? { cacheEverything: true, cacheTtl: 86400 } : undefined,
    });
    const headers = new Headers(upstream.headers);
    // The page is in Chinese or English depending on Accept-Language (when there's no ?lang=).
    if (!url.pathname.startsWith('/site/')) headers.set('Vary', 'Accept-Language');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};

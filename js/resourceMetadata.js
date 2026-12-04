import { parseYouTubeResource } from './youtube.js';

const cleanTitle = value => String(value || '').replace(/\s+/g, ' ').trim();

function titleFromHtml(html) {
  const metaTitle = html.match(/<meta[^>]+(?:property|name)=["'](?:og:title|twitter:title)["'][^>]+content=["']([^"']+)/i)?.[1]
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:title|twitter:title)["']/i)?.[1];
  const pageTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return cleanTitle((metaTitle || pageTitle || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}

export async function resolveResourceName({ customName = '', file = null, url = '' } = {}) {
  const custom = cleanTitle(customName);
  if (custom) return custom;
  if (file?.name) return cleanTitle(file.name);

  const parsed = parseYouTubeResource(url);
  if (parsed?.playlistId) {
    try {
      const endpoint = new URL('https://www.youtube.com/oembed');
      endpoint.searchParams.set('url', `https://www.youtube.com/playlist?list=${parsed.playlistId}`);
      endpoint.searchParams.set('format', 'json');
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(2200) });
      if (response.ok) {
        const title = cleanTitle((await response.json()).title);
        if (title && !/^youtube playlist(?:\s*[·-].*)?$/i.test(title)) return title;
      }
    } catch { /* Try the fallback metadata provider next. */ }
    try {
      const endpoint = new URL('https://noembed.com/embed');
      endpoint.searchParams.set('url', `https://www.youtube.com/playlist?list=${parsed.playlistId}`);
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(2200) });
      if (response.ok) {
        const title = cleanTitle((await response.json()).title);
        if (title && !/^youtube playlist(?:\s*[·-].*)?$/i.test(title)) return title;
      }
    } catch { /* Private or restricted playlists may not publish metadata. */ }
  }
  if (parsed?.videoId) {
    try {
      const endpoint = new URL('https://www.youtube.com/oembed');
      endpoint.searchParams.set('url', parsed.url);
      endpoint.searchParams.set('format', 'json');
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(1800) });
      if (response.ok) {
        const title = cleanTitle((await response.json()).title);
        if (title) return title;
      }
    } catch { /* Use the page or URL name if YouTube metadata is unavailable. */ }
  }

  if (url) {
    try {
      const safeUrl = new URL(url);
      const response = await fetch(safeUrl, { signal: AbortSignal.timeout(1800) });
      if (response.ok) {
        const title = titleFromHtml(await response.text());
        if (title) return title;
      }
      const segment = decodeURIComponent(safeUrl.pathname.split('/').filter(Boolean).pop() || '');
      if (segment && segment.includes('.')) return cleanTitle(segment.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' '));
      if (parsed?.playlistId) return 'YouTube Playlist';
      return safeUrl.hostname.replace(/^www\./, '');
    } catch { /* Fall through to a friendly resource type name. */ }
  }
  if (parsed?.playlistId) return 'YouTube Playlist';
  return 'Study Resource';
}

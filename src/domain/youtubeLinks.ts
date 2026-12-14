import { MAX_YOUTUBE_LINKS, VIDEO_EDITOR_EMAIL } from './constants.js';

/**
 * Video YouTube della partita.
 *
 * Solo Antonio può scrivere `youtubeLinks`; la stessa email è imposta
 * nelle regole Firestore. Tutti gli altri membri, admin incluso,
 * possono solo vedere/aprire i video.
 */

export function canEditYoutubeLinks(email: string | null | undefined): boolean {
  return email?.trim().toLowerCase() === VIDEO_EDITOR_EMAIL;
}

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function extractYoutubeVideoId(rawUrl: string): string | null {
  const value = rawUrl.trim();
  if (!value) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let videoId: string | null = null;

  if (host === 'youtu.be') {
    videoId = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      videoId = url.searchParams.get('v');
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (['shorts', 'live', 'embed', 'v'].includes(parts[0] ?? '')) {
        videoId = parts[1] ?? null;
      }
    }
  }

  return videoId && VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}

export function normalizeYoutubeLink(rawUrl: string): string | null {
  const videoId = extractYoutubeVideoId(rawUrl);
  return videoId ? `https://www.youtube.com/watch?v=${videoId}` : null;
}

export function youtubeEmbedUrl(link: string): string | null {
  const videoId = extractYoutubeVideoId(link);
  return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
}

export type ParsedYoutubeLinks =
  | { ok: true; links: string[] }
  | { ok: false; error: string };

/**
 * Accetta uno o più link incollati separati da spazi, virgole o a capo.
 * Normalizza a URL watch canonici e rimuove duplicati preservando l'ordine.
 */
export function parseYoutubeLinksInput(
  input: string,
  existingLinks: readonly string[] = [],
): ParsedYoutubeLinks {
  const candidates = input
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  if (candidates.length === 0) {
    return { ok: false, error: 'Incolla almeno un link YouTube.' };
  }

  const normalized: string[] = [];
  for (const candidate of candidates) {
    const link = normalizeYoutubeLink(candidate);
    if (!link) {
      return {
        ok: false,
        error: `Link YouTube non valido: ${candidate}`,
      };
    }
    if (!normalized.includes(link)) normalized.push(link);
  }

  const merged = [...existingLinks];
  normalized.forEach((link) => {
    if (!merged.includes(link)) merged.push(link);
  });
  if (merged.length > MAX_YOUTUBE_LINKS) {
    return {
      ok: false,
      error: `Puoi inserire al massimo ${MAX_YOUTUBE_LINKS} video per partita.`,
    };
  }
  return { ok: true, links: merged };
}

export function sanitizeYoutubeLinks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const links: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeYoutubeLink(item);
    if (normalized && !links.includes(normalized)) links.push(normalized);
    if (links.length >= MAX_YOUTUBE_LINKS) break;
  }
  return links;
}

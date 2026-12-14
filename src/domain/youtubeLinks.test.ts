import { describe, expect, it } from 'vitest';
import { VIDEO_EDITOR_EMAIL } from './constants';
import {
  canEditYoutubeLinks,
  extractYoutubeVideoId,
  normalizeYoutubeLink,
  parseYoutubeLinksInput,
  sanitizeYoutubeLinks,
  youtubeEmbedUrl,
} from './youtubeLinks';

const id = 'dQw4w9WgXcQ';

describe('video YouTube partita', () => {
  it('solo Antonio può modificare i link, admin incluso escluso', () => {
    expect(canEditYoutubeLinks(VIDEO_EDITOR_EMAIL)).toBe(true);
    expect(canEditYoutubeLinks(` ${VIDEO_EDITOR_EMAIL.toUpperCase()} `)).toBe(true);
    expect(canEditYoutubeLinks('domenico.colandrea007@gmail.com')).toBe(false);
    expect(canEditYoutubeLinks(null)).toBe(false);
  });

  it('valida e normalizza watch, youtu.be, shorts, live ed embed', () => {
    const urls = [
      `https://www.youtube.com/watch?v=${id}&t=30s`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/live/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://m.youtube.com/watch?v=${id}`,
    ];
    urls.forEach((url) => {
      expect(extractYoutubeVideoId(url)).toBe(id);
      expect(normalizeYoutubeLink(url)).toBe(`https://www.youtube.com/watch?v=${id}`);
    });
    expect(youtubeEmbedUrl(urls[0])).toBe(`https://www.youtube-nocookie.com/embed/${id}`);
  });

  it('rifiuta domini, id e protocolli non validi', () => {
    expect(normalizeYoutubeLink(`https://example.com/watch?v=${id}`)).toBeNull();
    expect(normalizeYoutubeLink('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(normalizeYoutubeLink(`javascript:alert(${id})`)).toBeNull();
    expect(normalizeYoutubeLink('non un link')).toBeNull();
  });

  it('incolla più link, deduplica e rispetta limite', () => {
    const other = '9bZkp7q19f0';
    expect(
      parseYoutubeLinksInput(
        `https://youtu.be/${id}\nhttps://www.youtube.com/watch?v=${id}, https://www.youtube.com/shorts/${other}`,
      ),
    ).toEqual({
      ok: true,
      links: [
        `https://www.youtube.com/watch?v=${id}`,
        `https://www.youtube.com/watch?v=${other}`,
      ],
    });
    expect(parseYoutubeLinksInput('https://example.com/video').ok).toBe(false);
    const existing = Array.from({ length: 10 }, (_, index) =>
      `https://www.youtube.com/watch?v=${String(index).padStart(11, 'a')}`,
    );
    expect(parseYoutubeLinksInput(`https://youtu.be/${id}`, existing).ok).toBe(false);
  });

  it('sanitizza dati Firestore legacy', () => {
    expect(
      sanitizeYoutubeLinks([
        `https://youtu.be/${id}`,
        'https://example.com/x',
        `https://www.youtube.com/watch?v=${id}`,
        42,
      ]),
    ).toEqual([`https://www.youtube.com/watch?v=${id}`]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildGennaroBookingMessage,
  gennaroWhatsappUrl,
  isInnaroLocation,
} from './whatsappBooking';

describe('prenotazione WhatsApp Gennaro / Innaro', () => {
  it('riconosce Innaro case-insensitive, anche dentro il nome del campo', () => {
    expect(isInnaroLocation('Innaro')).toBe(true);
    expect(isInnaroLocation('innaro')).toBe(true);
    expect(isInnaroLocation('  Campo INNARO  ')).toBe(true);
    expect(isInnaroLocation('Innaro - Monte di Procida')).toBe(true);
    expect(isInnaroLocation('Campetti Via Roma')).toBe(false);
    expect(isInnaroLocation('')).toBe(false);
    expect(isInnaroLocation(null)).toBe(false);
  });

  it('partita oggi in serata: messaggio con «stasera»', () => {
    const now = new Date(2026, 11, 18, 15, 0);
    expect(buildGennaroBookingMessage({ isoDate: '2026-12-18', time: '21:00' }, now)).toBe(
      'Ciao Gennaro, vorrei prenotare il campo per stasera alle 21:00. È disponibile?',
    );
  });

  it('partita oggi non serale: messaggio con «oggi»', () => {
    const now = new Date(2026, 11, 18, 8, 0);
    expect(buildGennaroBookingMessage({ isoDate: '2026-12-18', time: '10:00' }, now)).toContain(
      'per oggi alle 10:00',
    );
  });

  it('altro giorno: giorno della settimana italiano e data', () => {
    const now = new Date(2026, 11, 14, 22, 0); // lunedì 14 dicembre 2026
    expect(buildGennaroBookingMessage({ isoDate: '2026-12-18', time: '21:00' }, now)).toBe(
      'Ciao Gennaro, vorrei prenotare il campo per venerdì 18 dicembre alle 21:00. È disponibile?',
    );
  });

  it('senza numero Gennaro non produce link rotti; con numero crea wa.me', () => {
    const match = { isoDate: '2026-12-18', time: '21:00', location: 'INNARO' };
    const now = new Date(2026, 11, 18, 15, 0);
    expect(gennaroWhatsappUrl(match, now, '')).toBeNull();
    const url = gennaroWhatsappUrl(match, now, '+39 333 123 4567');
    expect(url).toContain('https://wa.me/393331234567?text=');
    expect(decodeURIComponent(url ?? '')).toContain('stasera alle 21:00');
    expect(
      gennaroWhatsappUrl({ ...match, location: 'Altro campo' }, now, '393331234567'),
    ).toBeNull();
  });
});

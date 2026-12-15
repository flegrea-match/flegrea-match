import { describe, expect, it } from 'vitest';
import { buildGoogleCalendarUrl, buildMatchIcs, matchStartUtcMs } from './calendar';
import type { MatchRecord } from './types';

const match: MatchRecord = {
  id: 'match-1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-18',
  dateLabel: 'Venerdì 18 dicembre',
  time: '21:00',
  location: 'Innaro, Monte di Procida',
  createdBy: 'a',
  createdByName: 'Domenico',
  status: 'scheduled',
  attendance: { in: ['a'], maybe: [], out: [] },
  guestCount: 0,
  score: { teamA: 0, teamB: 0 },
  goalsByUser: {},
  finalMatchVotes: {},
};

describe('calendario partita', () => {
  it('converte Europe/Rome in UTC in inverno e in estate', () => {
    expect(new Date(matchStartUtcMs(match) ?? 0).toISOString()).toBe('2026-12-18T20:00:00.000Z');
    expect(
      new Date(matchStartUtcMs({ isoDate: '2026-07-18', time: '21:00' }) ?? 0).toISOString(),
    ).toBe('2026-07-18T19:00:00.000Z');
  });

  it('genera ICS di un’ora con luogo e convocati', () => {
    const ics = buildMatchIcs({
      match,
      confirmedNames: ['Domenico', 'Antonio'],
      now: new Date('2026-12-15T08:00:00Z'),
    });
    expect(ics).toContain('DTSTART:20261218T200000Z');
    expect(ics).toContain('DTEND:20261218T210000Z');
    expect(ics).toContain('SUMMARY:FlegreaMatch 5v5 Brotherhood');
    expect(ics).toContain('LOCATION:Innaro\\, Monte di Procida');
    expect(ics.replace(/\r\n /g, '')).toContain('Quota: 6€ a persona');
    expect(ics.replace(/\r\n /g, '')).toContain('Convocati: Domenico\\, Antonio');
  });

  it('genera link Google Calendar con fuso Europe/Rome', () => {
    const url = new URL(buildGoogleCalendarUrl({ match, confirmedNames: ['Domenico'] }));
    expect(url.hostname).toBe('calendar.google.com');
    expect(url.searchParams.get('dates')).toBe('20261218T200000Z/20261218T210000Z');
    expect(url.searchParams.get('ctz')).toBe('Europe/Rome');
    expect(url.searchParams.get('location')).toBe('Innaro, Monte di Procida');
  });
});

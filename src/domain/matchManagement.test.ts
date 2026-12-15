import { describe, expect, it } from 'vitest';
import { ADMIN_EMAIL } from './constants';
import {
  canCorrectAllGoals,
  canDeleteMatch,
  canEditMatch,
  canEnterResult,
  canManageMatchOperations,
  canManageVoting,
  canMoveRegisteredPlayer,
  formatMatchDateLabel,
  isAdminEmail,
  validateMatchEdit,
} from './matchManagement';

const match = { createdBy: 'andrea', status: 'scheduled' as const };
const completed = { createdBy: 'andrea', status: 'completed' as const };

describe('admin e permessi gestione partita', () => {
  it('riconosce solo email admin, ignorando maiuscole e spazi', () => {
    expect(isAdminEmail(ADMIN_EMAIL)).toBe(true);
    expect(isAdminEmail(` ${ADMIN_EMAIL.toUpperCase()} `)).toBe(true);
    expect(isAdminEmail('andrea@example.com')).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
  });

  it('creatore gestisce la propria, admin gestisce qualsiasi partita', () => {
    expect(canManageMatchOperations(match, 'andrea', 'andrea@example.com')).toBe(true);
    expect(canManageMatchOperations(match, 'marco', 'marco@example.com')).toBe(false);
    expect(canManageMatchOperations(match, 'domenico', ADMIN_EMAIL)).toBe(true);
  });

  it('modifica: creatore non su conclusa, admin sempre', () => {
    expect(canEditMatch(match, 'andrea', 'andrea@example.com')).toBe(true);
    expect(canEditMatch(completed, 'andrea', 'andrea@example.com')).toBe(false);
    expect(canEditMatch(completed, 'domenico', ADMIN_EMAIL)).toBe(true);
    expect(canEditMatch(match, 'marco', 'marco@example.com')).toBe(false);
  });

  it('risultato creatore o admin; pagelle e correzione gol tutti solo admin', () => {
    expect(canEnterResult(match, 'andrea', 'andrea@example.com')).toBe(true);
    expect(canEnterResult(match, 'domenico', ADMIN_EMAIL)).toBe(true);
    expect(canEnterResult(match, 'marco', 'marco@example.com')).toBe(false);
    expect(canManageVoting(ADMIN_EMAIL)).toBe(true);
    expect(canManageVoting('andrea@example.com')).toBe(false);
    expect(canCorrectAllGoals(ADMIN_EMAIL)).toBe(true);
    expect(canCorrectAllGoals('andrea@example.com')).toBe(false);
  });

  it('eliminazione solo admin e spostamento giocatori coerente', () => {
    expect(canDeleteMatch(ADMIN_EMAIL)).toBe(true);
    expect(canDeleteMatch('andrea@example.com')).toBe(false);
    expect(canMoveRegisteredPlayer(match, 'andrea', 'andrea', 'andrea@example.com')).toBe(true);
    expect(canMoveRegisteredPlayer(match, 'marco', 'andrea', 'andrea@example.com')).toBe(true);
    expect(canMoveRegisteredPlayer(match, 'andrea', 'marco', 'marco@example.com')).toBe(true);
    expect(canMoveRegisteredPlayer(match, 'andrea', null, null)).toBe(false);
    expect(canMoveRegisteredPlayer(match, 'marco', 'domenico', ADMIN_EMAIL)).toBe(true);
  });
});

describe('modifica giorno, orario e campo', () => {
  it('normalizza input e aggiorna dateLabel', () => {
    expect(
      validateMatchEdit({ isoDate: '2026-12-18', time: '21:00', location: '  Innaro   Monte ' }),
    ).toEqual({
      ok: true,
      value: {
        isoDate: '2026-12-18',
        time: '21:00',
        location: 'Innaro Monte',
        dateLabel: 'Venerdì 18 dicembre',
      },
    });
    expect(formatMatchDateLabel('2026-12-18')).toBe('Venerdì 18 dicembre');
  });

  it('rifiuta data inesistente, orario e campo non validi', () => {
    expect(validateMatchEdit({ isoDate: '2026-02-30', time: '21:00', location: 'Innaro' }).ok).toBe(false);
    expect(validateMatchEdit({ isoDate: '2026-12-18', time: '24:00', location: 'Innaro' }).ok).toBe(false);
    expect(validateMatchEdit({ isoDate: '2026-12-18', time: '21:00', location: '   ' }).ok).toBe(false);
  });
});

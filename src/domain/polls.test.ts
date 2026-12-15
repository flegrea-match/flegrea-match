import { describe, expect, it } from 'vitest';
import { deterministicPollId, effectivePollStatus, getPollResults, getWinningPollOption, isPollExpired, selectCanonicalPolls, validateCarpoolPollInput, validatePollInput, validateYesNoPollInput, buildPollDocumentData } from './polls';
import type { MatchPoll } from './types';

describe('sondaggio prossima partita', () => {
  it('valida 2-6 opzioni e assegna id stabili', () => {
    const result = validatePollInput('  Quando   giochiamo? ', [
      { isoDate: '2026-12-18', time: '21:00', location: ' Innaro ' },
      { isoDate: '2026-12-19', time: '20:30', location: '' },
    ]);
    expect(result).toEqual({
      ok: true,
      value: {
        question: 'Quando giochiamo?',
        options: [
          { id: 'option-1', isoDate: '2026-12-18', time: '21:00', location: 'Innaro' },
          { id: 'option-2', isoDate: '2026-12-19', time: '20:30', location: '' },
        ],
      },
    });
  });

  it('rifiuta opzioni insufficienti, duplicate o non valide', () => {
    expect(validatePollInput('', [{ isoDate: '2026-12-18', time: '21:00', location: '' }]).ok).toBe(false);
    expect(
      validatePollInput('', [
        { isoDate: '2026-02-30', time: '21:00', location: '' },
        { isoDate: '2026-12-19', time: '20:30', location: '' },
      ]).ok,
    ).toBe(false);
    expect(
      validatePollInput('', [
        { isoDate: '2026-12-18', time: '21:00', location: 'Innaro' },
        { isoDate: '2026-12-18', time: '21:00', location: 'innaro' },
      ]).ok,
    ).toBe(false);
  });

  it('conteggia voti e vincente con pareggio alla prima opzione', () => {
    const poll: MatchPoll = {
      id: 'poll-1',
      groupId: 'brotherhood',
      question: 'Quando?',
      createdBy: 'admin',
      createdByName: 'Domenico',
      status: 'open',
      options: [
        { id: 'option-1', isoDate: '2026-12-18', time: '21:00', location: 'Innaro' },
        { id: 'option-2', isoDate: '2026-12-19', time: '21:00', location: 'Innaro' },
      ],
      votes: { a: 'option-2', b: 'option-1', c: 'option-2', d: 'option-1' },
    };
    expect(getPollResults(poll).map((result) => result.votes)).toEqual([2, 2]);
    expect(getWinningPollOption(poll)?.option.id).toBe('option-1');
  });

  it('preset doccia Sì/No con opzioni etichettate', () => {
    expect(validateYesNoPollInput('')).toEqual({
      ok: true,
      value: {
        question: 'Chi si fa la doccia nello spogliatoio?',
        options: [
          { id: 'option-1', isoDate: '', time: '', location: '', label: 'Sì' },
          { id: 'option-2', isoDate: '', time: '', location: '', label: 'No' },
        ],
      },
    });
  });
});


describe('sondaggio passaggi in auto', () => {
  it('non richiede opzioni né numero posti', () => {
    expect(validateCarpoolPollInput('')).toEqual({
      ok: true,
      value: { question: 'Chi viene in auto e quanti posti ha?', options: [] },
    });
  });
});

describe('payload createPoll compatibile con firestore.rules', () => {
  it('schedule: chiavi esatte, label vuota, nessun undefined/null', () => {
    const payload = buildPollDocumentData({
      groupId: 'brotherhood', question: ' Quando? ', createdBy: 'admin-uid',
      createdByName: ' Domenico ', kind: 'schedule', linkedMatchId: undefined,
      options: [
        { id: 'option-1', isoDate: '2026-12-18', time: '21:00', location: 'Innaro' },
        { id: 'option-2', isoDate: '2026-12-19', time: '21:00', location: 'Innaro' },
      ],
    });
    expect(Object.keys(payload).sort()).toEqual([
      'createdBy','createdByName','groupId','kind','notificationVersion',
      'options','question','status','votes',
    ]);
    expect(payload.options[0]).toEqual({
      id: 'option-1', isoDate: '2026-12-18', time: '21:00', location: 'Innaro', label: '',
    });
    expect(JSON.stringify(payload)).not.toContain('null');
  });

  it('yesNo e carpool: linkedMatchId solo se presente', () => {
    const yesNo = buildPollDocumentData({
      groupId: 'brotherhood', question: 'Doccia?', createdBy: 'admin-uid',
      createdByName: 'Domenico', kind: 'yesNo', linkedMatchId: 'match-1',
      options: [
        { id: 'option-1', isoDate: '', time: '', location: '', label: 'Sì' },
        { id: 'option-2', isoDate: '', time: '', location: '', label: 'No' },
      ],
    });
    expect(yesNo.linkedMatchId).toBe('match-1');
    const carpool = buildPollDocumentData({
      groupId: 'brotherhood', question: 'Auto?', createdBy: 'admin-uid',
      createdByName: 'Domenico', kind: 'carpool', options: [],
    });
    expect(carpool).not.toHaveProperty('linkedMatchId');
    expect(carpool.options).toEqual([]);
    expect(carpool.votes).toEqual({});
  });
});


describe('uno solo per tipo e prossima partita', () => {
  const base: MatchPoll = {
    id: 'x', groupId: 'brotherhood', question: 'Q?', createdBy: 'admin',
    createdByName: 'Domenico', status: 'open', options: [], votes: {},
  };

  it('id deterministico per partita e schedule senza partita', () => {
    expect(deterministicPollId('yesNo', 'match-1')).toBe('next-match-1-yesNo');
    expect(deterministicPollId('carpool', 'match-1')).toBe('next-match-1-carpool');
    expect(deterministicPollId('schedule', 'match-1')).toBe('next-match-1-schedule');
    expect(deterministicPollId('schedule')).toBe('next-schedule-unlinked');
  });

  it('con partita fissata nasconde schedule e mostra solo doccia/auto collegati', () => {
    const polls: MatchPoll[] = [
      { ...base, id: 'doccia-vecchia', kind: 'yesNo', linkedMatchId: 'match-1', createdAtMs: 1 },
      { ...base, id: 'next-match-1-yesNo', kind: 'yesNo', linkedMatchId: 'match-1', createdAtMs: 2 },
      { ...base, id: 'doccia-altra-partita', kind: 'yesNo', linkedMatchId: 'match-0', createdAtMs: 3 },
      { ...base, id: 'auto-senza-link', kind: 'carpool', createdAtMs: 4 },
      { ...base, id: 'next-match-1-carpool', kind: 'carpool', linkedMatchId: 'match-1', createdAtMs: 5 },
      { ...base, id: 'schedule-senza-link', kind: 'schedule', createdAtMs: 6 },
    ];
    const selection = selectCanonicalPolls(polls, 'match-1');
    expect(selection.polls.map((poll) => poll.id)).toEqual([
      'next-match-1-yesNo',
      'next-match-1-carpool',
    ]);
    expect(selection.duplicates.map((poll) => poll.id).sort()).toEqual([
      'auto-senza-link',
      'doccia-altra-partita',
      'doccia-vecchia',
      'schedule-senza-link',
    ]);
  });

  it('senza prossima partita mostra solo schedule separato; aperto vince su chiuso', () => {
    const polls: MatchPoll[] = [
      { ...base, id: 'next-schedule-unlinked', kind: 'schedule', createdAtMs: 10 },
      { ...base, id: 'next-match-1-schedule', kind: 'schedule', linkedMatchId: 'match-1', status: 'closed', createdAtMs: 1 },
      { ...base, id: 'doccia-chiusa-nuova', kind: 'yesNo', linkedMatchId: 'match-1', status: 'closed', createdAtMs: 10 },
      { ...base, id: 'doccia-aperta-vecchia', kind: 'yesNo', linkedMatchId: 'match-1', createdAtMs: 1 },
    ];
    const selection = selectCanonicalPolls(polls);
    expect(selection.byKind.schedule?.id).toBe('next-schedule-unlinked');
    expect(selection.byKind.yesNo).toBeUndefined();
    const withMatch = selectCanonicalPolls(polls, 'match-1');
    expect(withMatch.byKind.schedule).toBeUndefined();
    expect(withMatch.byKind.yesNo?.id).toBe('doccia-aperta-vecchia');
  });

  it('doccia/auto scadono al calcio d’inizio; schedule chiuso con partita fissata', () => {
    const upcoming = { id: 'match-1', isoDate: '2026-12-18', time: '21:00' };
    const start = new Date(2026, 11, 18, 21, 0).getTime();
    const shower = { ...base, id: 'next-match-1-yesNo', kind: 'yesNo' as const, linkedMatchId: 'match-1' };
    const carpool = { ...base, id: 'next-match-1-carpool', kind: 'carpool' as const, linkedMatchId: 'match-1' };
    const schedule = { ...base, id: 'next-schedule-unlinked', kind: 'schedule' as const };
    expect(isPollExpired(shower, upcoming, start - 1)).toBe(false);
    expect(isPollExpired(shower, upcoming, start)).toBe(true);
    expect(effectivePollStatus(carpool, upcoming, start)).toBe('closed');
    expect(isPollExpired(schedule, upcoming, start - 1)).toBe(true);
    const selection = selectCanonicalPolls([shower, carpool, schedule], 'match-1', upcoming, start);
    expect(selection.polls.map((poll) => poll.status)).toEqual(['closed', 'closed']);
  });
});

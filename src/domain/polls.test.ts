import { describe, expect, it } from 'vitest';
import { getPollResults, getWinningPollOption, validateCarpoolPollInput, validatePollInput, validateYesNoPollInput, buildPollDocumentData } from './polls';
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

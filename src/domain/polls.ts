import type { MatchPoll, PollKind, PollOption } from './types.js';

/** Sondaggio prossima partita: validazione e conteggi puri. */

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 6;

export interface PollOptionInput {
  isoDate: string;
  time: string;
  location: string;
  label?: string;
}

export type ValidatedPoll = {
  ok: true;
  value: { question: string; options: PollOption[] };
} | { ok: false; error: string };

function isRealIsoDate(isoDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return false;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day), 12);
  return (
    parsed.getFullYear() === Number(year) &&
    parsed.getMonth() === Number(month) - 1 &&
    parsed.getDate() === Number(day)
  );
}

export function validatePollInput(
  questionInput: string,
  optionInputs: readonly PollOptionInput[],
): ValidatedPoll {
  const question = questionInput.trim().replace(/\s+/g, ' ') || 'Quando giochiamo la prossima partita?';
  if (question.length > 120) {
    return { ok: false, error: 'La domanda del sondaggio è troppo lunga (massimo 120 caratteri).' };
  }
  if (optionInputs.length < MIN_POLL_OPTIONS || optionInputs.length > MAX_POLL_OPTIONS) {
    return { ok: false, error: `Inserisci da ${MIN_POLL_OPTIONS} a ${MAX_POLL_OPTIONS} opzioni.` };
  }
  const options: PollOption[] = [];
  const seen = new Set<string>();
  for (const [index, input] of optionInputs.entries()) {
    const isoDate = input.isoDate.trim();
    const time = input.time.trim();
    const location = input.location.trim().replace(/\s+/g, ' ');
    if (!isRealIsoDate(isoDate)) {
      return { ok: false, error: `Scegli una data valida per l’opzione ${index + 1}.` };
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return { ok: false, error: `Scegli un orario valido per l’opzione ${index + 1}.` };
    }
    if (location.length > 120) {
      return { ok: false, error: `Il luogo dell’opzione ${index + 1} è troppo lungo.` };
    }
    const key = `${isoDate}T${time}|${location.toLowerCase()}`;
    if (seen.has(key)) {
      return { ok: false, error: 'Due opzioni del sondaggio sono identiche: cambiane una.' };
    }
    seen.add(key);
    options.push({ id: `option-${index + 1}`, isoDate, time, location });
  }
  return { ok: true, value: { question, options } };
}

export interface PollOptionResult {
  option: PollOption;
  votes: number;
  voterIds: string[];
}

export function getPollResults(poll: Pick<MatchPoll, 'options' | 'votes'>): PollOptionResult[] {
  return poll.options.map((option) => {
    const voterIds = Object.entries(poll.votes)
      .filter(([, optionId]) => optionId === option.id)
      .map(([uid]) => uid)
      .sort();
    return { option, votes: voterIds.length, voterIds };
  });
}

/** Vincente: più voti; a parità resta prima l'opzione proposta prima. */
export function getWinningPollOption(
  poll: Pick<MatchPoll, 'options' | 'votes'>,
): PollOptionResult | null {
  const results = getPollResults(poll);
  if (results.length === 0) return null;
  return [...results].sort((a, b) => b.votes - a.votes)[0];
}

export const SHOWER_POLL_QUESTION = 'Chi si fa la doccia nello spogliatoio?';
export const CARPOOL_POLL_QUESTION = 'Chi viene in auto e quanti posti ha?';

export function validateCarpoolPollInput(questionInput: string): ValidatedPoll {
  const question = questionInput.trim().replace(/\s+/g, ' ') || CARPOOL_POLL_QUESTION;
  if (question.length > 120) {
    return { ok: false, error: 'La domanda del sondaggio è troppo lunga (massimo 120 caratteri).' };
  }
  return { ok: true, value: { question, options: [] } };
}

export function validateYesNoPollInput(questionInput: string): ValidatedPoll {
  const question =
    questionInput.trim().replace(/\s+/g, ' ') || SHOWER_POLL_QUESTION;
  if (question.length > 120) {
    return { ok: false, error: 'La domanda del sondaggio è troppo lunga (massimo 120 caratteri).' };
  }
  return {
    ok: true,
    value: {
      question,
      options: [
        { id: 'option-1', isoDate: '', time: '', location: '', label: 'Sì' },
        { id: 'option-2', isoDate: '', time: '', location: '', label: 'No' },
      ],
    },
  };
}


/**
 * Payload Firestore esatto per createPoll, senza timestamp sentinel.
 * Ogni opzione ha sempre label (vuota per giorno/orario): niente campi
 * undefined/null e nessuna chiave extra rispetto a validPoll nelle regole.
 */
export function buildPollDocumentData(input: {
  groupId: string;
  question: string;
  createdBy: string;
  createdByName: string;
  kind: PollKind;
  linkedMatchId?: string;
  options: PollOption[];
}) {
  const linkedMatchId = input.linkedMatchId?.trim();
  return {
    groupId: input.groupId,
    question: input.question.trim().replace(/\s+/g, ' ').slice(0, 120),
    createdBy: input.createdBy,
    createdByName: input.createdByName.trim().replace(/\s+/g, ' ').slice(0, 60) || 'Admin',
    status: 'open' as const,
    kind: input.kind,
    ...(linkedMatchId ? { linkedMatchId } : {}),
    options: input.options.map((option) => ({
      id: option.id,
      isoDate: option.isoDate,
      time: option.time,
      location: option.location,
      label: option.label ?? '',
    })),
    votes: {} as Record<string, string>,
    notificationVersion: 0,
  };
}

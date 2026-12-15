import { getMatchStartTime } from './matchState.js';
import type { MatchPoll, MatchRecord, PollKind, PollOption } from './types.js';

/** Sondaggi: schedule separato; doccia/auto prossima partita. */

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

/**
 * Un solo sondaggio per tipo e prossima partita. L'id deterministico
 * rende impossibile creare due doccia/auto/schedule per lo stesso match:
 * una seconda create trova il documento esistente. Lo schedule senza
 * partita (serve proprio a scegliere la prossima) ha un id unico dedicato.
 */
export function deterministicPollId(kind: PollKind, linkedMatchId?: string): string {
  const matchId = linkedMatchId?.trim();
  return matchId ? `next-${matchId}-${kind}` : 'next-schedule-unlinked';
}

export function pollKindOf(poll: Pick<MatchPoll, 'kind'>): PollKind {
  return poll.kind ?? 'schedule';
}

/** Duplicato legacy: stesso tipo e stessa partita (schedule: anche senza link). */
export function isSamePollSlot(
  poll: Pick<MatchPoll, 'kind' | 'linkedMatchId'>,
  kind: PollKind,
  linkedMatchId?: string,
): boolean {
  if (pollKindOf(poll) !== kind) return false;
  if (kind === 'schedule' && !linkedMatchId) return true;
  return Boolean(linkedMatchId) && poll.linkedMatchId === linkedMatchId;
}

function canonicalPollRank(poll: MatchPoll, upcomingMatchId?: string): number {
  const deterministic =
    poll.id === deterministicPollId(pollKindOf(poll), poll.linkedMatchId) ||
    (pollKindOf(poll) === 'schedule' && poll.id === deterministicPollId('schedule'));
  return (
    (upcomingMatchId && poll.linkedMatchId === upcomingMatchId ? 8 : 0) +
    (poll.status === 'open' ? 4 : 0) +
    (deterministic ? 1 : 0)
  );
}

export interface CanonicalPollSelection {
  /** Massimo tre card: schedule, doccia, auto della prossima partita. */
  polls: MatchPoll[];
  /** Duplicati legacy nascosti (stesso tipo/partita o non più prossima). */
  duplicates: MatchPoll[];
  byKind: Partial<Record<PollKind, MatchPoll>>;
}

/**
 * Vista Home/Admin: schedule solo senza prossima partita; con partita
 * fissata solo doccia/auto collegati, uno per tipo, chiusi in derivata
 * dal calcio d'inizio.
 * Tra duplicati vince: collegato alla prossima, aperto, id deterministico, più recente.
 */
export function selectCanonicalPolls(
  polls: readonly MatchPoll[],
  upcomingMatchId?: string,
  upcomingMatch?: Pick<MatchRecord, 'id' | 'isoDate' | 'time'> | null,
  nowMs: number = Date.now(),
): CanonicalPollSelection {
  const kinds: PollKind[] = ['schedule', 'yesNo', 'carpool'];
  const byKind: Partial<Record<PollKind, MatchPoll>> = {};
  const duplicates: MatchPoll[] = [];

  for (const kind of kinds) {
    const candidates = polls.filter((poll) => {
      if (pollKindOf(poll) !== kind) return false;
      // Schedule separato: solo finché non esiste la prossima partita.
      if (kind === 'schedule') return !upcomingMatchId && !poll.linkedMatchId;
      if (!upcomingMatchId || poll.linkedMatchId !== upcomingMatchId) return false;
      // Doccia/auto scadono all'inizio: restano card chiuse, non votabili.
      return true;
    }).map((poll) =>
      upcomingMatch
        ? { ...poll, status: effectivePollStatus(poll, upcomingMatch, nowMs) }
        : poll,
    );
    const sorted = [...candidates].sort(
      (a, b) =>
        canonicalPollRank(b, upcomingMatchId) - canonicalPollRank(a, upcomingMatchId) ||
        (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0) ||
        b.id.localeCompare(a.id),
    );
    const [main, ...rest] = sorted;
    if (main) byKind[kind] = main;
    duplicates.push(...rest);
  }

  // Sondaggi collegati a partite non più prossime o doccia/auto legacy
  // senza link: non in Home, ma segnalati come duplicati da ripulire.
  const shownIds = new Set(Object.values(byKind).map((poll) => poll.id));
  const duplicateIds = new Set(duplicates.map((poll) => poll.id));
  for (const poll of polls) {
    if (!shownIds.has(poll.id) && !duplicateIds.has(poll.id)) duplicates.push(poll);
  }

  return {
    polls: kinds.flatMap((kind) => (byKind[kind] ? [byKind[kind] as MatchPoll] : [])),
    duplicates,
    byKind,
  };
}


/**
 * Doccia/auto scadono al calcio d'inizio della partita collegata.
 * Lo schedule serve solo a scegliere la prossima partita: quando una
 * partita futura esiste, è chiuso in derivata (separato da doccia/auto).
 */
export function isPollExpired(
  poll: Pick<MatchPoll, 'kind' | 'linkedMatchId' | 'status'>,
  upcomingMatch: Pick<MatchRecord, 'id' | 'isoDate' | 'time'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (poll.status === 'closed') return true;
  const kind = pollKindOf(poll);
  if (kind === 'schedule') return Boolean(upcomingMatch);
  if (!upcomingMatch || poll.linkedMatchId !== upcomingMatch.id) return true;
  const start = getMatchStartTime(upcomingMatch);
  return Number.isFinite(start) && nowMs >= start;
}

export function effectivePollStatus(
  poll: MatchPoll,
  upcomingMatch: Pick<MatchRecord, 'id' | 'isoDate' | 'time'> | null | undefined,
  nowMs: number = Date.now(),
): MatchPoll['status'] {
  return isPollExpired(poll, upcomingMatch, nowMs) ? 'closed' : poll.status;
}

import {
  DEFAULT_VOTE,
  VOTING_DEADLINE_MAX_HOURS,
  VOTING_DEADLINE_MIN_HOURS,
} from './constants.js';
import type { MatchRecord, MatchVote } from './types.js';

/** Logica pura pagelle Beta 0.9: scadenza, segretezza e finalizzazione. */

export function isValidVotingDurationHours(hours: number): boolean {
  return (
    Number.isInteger(hours) &&
    hours >= VOTING_DEADLINE_MIN_HOURS &&
    hours <= VOTING_DEADLINE_MAX_HOURS
  );
}

export function votingDeadlineFromHours(nowMs: number, hours: number): number {
  if (!isValidVotingDurationHours(hours)) {
    throw new Error('La scadenza pagelle deve essere tra 3 e 12 ore.');
  }
  return nowMs + hours * 60 * 60 * 1000;
}

export function isVotingExpired(
  match: Pick<MatchRecord, 'status' | 'votingDeadlineAtMs'>,
  nowMs: number,
): boolean {
  return (
    match.status === 'voting' &&
    typeof match.votingDeadlineAtMs === 'number' &&
    match.votingDeadlineAtMs <= nowMs
  );
}

export function isVotingOpen(
  match: Pick<MatchRecord, 'status' | 'votingDeadlineAtMs'>,
  nowMs: number,
): boolean {
  return match.status === 'voting' && !isVotingExpired(match, nowMs);
}

/**
 * Conclusa effettiva: status completed oppure pagelle scadute.
 * La scadenza finalizza in derivata anche prima che un client persista
 * status=completed su Firestore; legacy senza deadline restano voting.
 */
export function isEffectivelyCompleted(
  match: Pick<MatchRecord, 'status' | 'votingDeadlineAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  return match.status === 'completed' || isVotingExpired(match, nowMs);
}

export interface VotingCoverage {
  explicitVoterIds: string[];
  completeVoterIds: string[];
  missingVoterIds: string[];
  explicitVotes: number;
  implicitVotes: number;
  totalVotes: number;
}

/** Copertura esplicita: chi ha davvero votato e quanti 6 impliciti entrano. */
export function getVotingCoverage(
  playedPlayerIds: string[],
  votes: MatchVote[],
): VotingCoverage {
  const played = [...new Set(playedPlayerIds)];
  const explicit = submittedVoterIds(played, votes);
  const complete = completeVoterIdsFromVotes(played, votes);
  const validKeys = new Set<string>();
  for (const vote of votes) {
    if (
      played.includes(vote.voterUid) &&
      played.includes(vote.targetUid) &&
      vote.voterUid !== vote.targetUid &&
      Number.isFinite(vote.vote) &&
      vote.vote >= 4 &&
      vote.vote <= 10
    ) {
      validKeys.add(`${vote.voterUid}_${vote.targetUid}`);
    }
  }
  const totalVotes = played.length * Math.max(0, played.length - 1);
  return {
    explicitVoterIds: explicit,
    completeVoterIds: complete,
    missingVoterIds: played.filter((id) => !explicit.includes(id)),
    explicitVotes: validKeys.size,
    implicitVotes: Math.max(0, totalVotes - validKeys.size),
    totalVotes,
  };
}

/**
 * Pagelle da mostrare in Home: solo voting non scadute, ordinate per
 * scadenza più vicina. Legacy senza scadenza in fondo, più recenti prima.
 */
export function getOpenVotingMatches(
  matches: readonly MatchRecord[],
  nowMs: number,
): MatchRecord[] {
  return matches
    .filter((match) => isVotingOpen(match, nowMs))
    .sort((a, b) => {
      const aDeadline = a.votingDeadlineAtMs ?? Number.POSITIVE_INFINITY;
      const bDeadline = b.votingDeadlineAtMs ?? Number.POSITIVE_INFINITY;
      return (
        aDeadline - bDeadline ||
        `${b.isoDate}T${b.time}`.localeCompare(`${a.isoDate}T${a.time}`) ||
        b.id.localeCompare(a.id)
      );
    });
}

export function formatVotingCountdown(deadlineMs: number, nowMs: number): string {
  const remainingMs = deadlineMs - nowMs;
  if (remainingMs <= 0) return 'Scadenza raggiunta';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} min rimasti`;
  if (minutes === 0) return `${hours} ${hours === 1 ? 'ora rimasta' : 'ore rimaste'}`;
  return `${hours}h ${minutes}m rimasti`;
}

export function formatVotingDeadline(deadlineMs: number): string {
  return new Date(deadlineMs).toLocaleString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Medie finali alla chiusura: voti espliciti + 6 implicito per ogni
 * voto mancante. Durante pagelle aperte finalMatchVotes resta vuoto nel
 * documento, così le medie non si leggono prima di chiusura/scadenza.
 */
export function computeFinalMatchVotes(
  playedPlayerIds: string[],
  votes: MatchVote[],
): Record<string, number> {
  const played = [...new Set(playedPlayerIds)];
  if (played.length === 0) return {};
  const explicit = new Map<string, number>();
  for (const vote of votes) {
    if (!played.includes(vote.voterUid) || !played.includes(vote.targetUid)) continue;
    if (vote.voterUid === vote.targetUid) continue;
    if (!Number.isFinite(vote.vote) || vote.vote < 4 || vote.vote > 10) continue;
    explicit.set(`${vote.voterUid}_${vote.targetUid}`, vote.vote);
  }
  // Decisione Domenico: voto mancante alla chiusura = 6 implicito.
  // Se nessuno vota, ogni giocante ha media base 6.
  // La media viene arrotondata al mezzo voto più vicino (6, 6.5, 7…):
  // 6.61 diventa 6.5, 6.76 diventa 7.
  return Object.fromEntries(
    played.map((targetUid) => {
      const voters = played.filter((voterUid) => voterUid !== targetUid);
      if (voters.length === 0) return [targetUid, DEFAULT_VOTE];
      const sum = voters.reduce(
        (acc, voterUid) =>
          acc + (explicit.get(`${voterUid}_${targetUid}`) ?? DEFAULT_VOTE),
        0,
      );
      return [targetUid, Math.round((sum / voters.length) * 2) / 2];
    }),
  );
}

export function submittedVoterIds(playedPlayerIds: string[], votes: MatchVote[]): string[] {
  const played = new Set(playedPlayerIds);
  return [
    ...new Set(
      votes
        .filter(
          (vote) =>
            played.has(vote.voterUid) &&
            played.has(vote.targetUid) &&
            vote.voterUid !== vote.targetUid &&
            Number.isFinite(vote.vote) &&
            vote.vote >= 4 &&
            vote.vote <= 10,
        )
        .map((vote) => vote.voterUid),
    ),
  ];
}


/** Votanti che hanno votato tutti gli altri giocanti (niente autovoti). */
export function completeVoterIdsFromVotes(
  playedPlayerIds: string[],
  votes: MatchVote[],
): string[] {
  const played = [...new Set(playedPlayerIds)];
  if (played.length < 2) return [];
  const targetsByVoter = new Map<string, Set<string>>(
    played.map((voterUid) => [voterUid, new Set<string>()]),
  );
  for (const vote of votes) {
    if (!targetsByVoter.has(vote.voterUid)) continue;
    if (!played.includes(vote.targetUid) || vote.targetUid === vote.voterUid) continue;
    if (!Number.isFinite(vote.vote) || vote.vote < 4 || vote.vote > 10) continue;
    targetsByVoter.get(vote.voterUid)?.add(vote.targetUid);
  }
  return played.filter(
    (voterUid) => (targetsByVoter.get(voterUid)?.size ?? 0) === played.length - 1,
  );
}

/** true solo se ogni giocante ha votato tutti gli altri giocanti. */
export function isVotingComplete(
  playedPlayerIds: string[],
  votes: MatchVote[],
): boolean {
  const played = [...new Set(playedPlayerIds)];
  return (
    played.length >= 2 &&
    completeVoterIdsFromVotes(played, votes).length === played.length
  );
}

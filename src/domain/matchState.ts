import { getPlayedPlayerIds } from './selection.js';
import type { MatchRecord, Player } from './types.js';

/**
 * Stato temporale derivato di una partita.
 *
 * Firestore conserva solo scheduled/voting/completed: una partita
 * scheduled diventa automaticamente «Terminata» un'ora dopo l'inizio,
 * senza cron o scritture aggiuntive. isoDate+time sono interpretati
 * nell'ora locale del browser (Europe/Rome per il gruppo).
 */

export const MATCH_DURATION_MS = 60 * 60 * 1000;

export type DerivedMatchStateKind =
  | 'scheduled'
  | 'inProgress'
  | 'ended'
  | 'voting'
  | 'completed';

export interface DerivedMatchState {
  kind: DerivedMatchStateKind;
  label: string;
  /** true da inizio+1h in poi, incluse pagelle aperte e conclusa. */
  isEnded: boolean;
  startTime: number;
  endTime: number;
}

type MatchTimeSource = Pick<MatchRecord, 'isoDate' | 'time'>;
type MatchStateSource = Pick<MatchRecord, 'isoDate' | 'time' | 'status'>;

export function getMatchStartTime(match: MatchTimeSource): number {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(match.isoDate);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(match.time || '00:00');
  if (!dateMatch || !timeMatch) return Number.NaN;
  const [, year, month, day] = dateMatch;
  const [, hour, minute] = timeMatch;
  return new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    0,
    0,
  ).getTime();
}

export function getDerivedMatchState(
  match: MatchStateSource,
  now: number | Date = Date.now(),
): DerivedMatchState {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const startTime = getMatchStartTime(match);
  const endTime = startTime + MATCH_DURATION_MS;

  if (match.status === 'completed') {
    return { kind: 'completed', label: 'Conclusa', isEnded: true, startTime, endTime };
  }
  if (match.status === 'voting') {
    return {
      kind: 'voting',
      label: 'Terminata · Pagelle aperte',
      isEnded: true,
      startTime,
      endTime,
    };
  }
  if (Number.isFinite(endTime) && nowMs >= endTime) {
    return { kind: 'ended', label: 'Terminata', isEnded: true, startTime, endTime };
  }
  if (Number.isFinite(startTime) && nowMs >= startTime) {
    return { kind: 'inProgress', label: 'In corso', isEnded: false, startTime, endTime };
  }
  return { kind: 'scheduled', label: 'Programmata', isEnded: false, startTime, endTime };
}

export function isMatchEnded(
  match: MatchStateSource,
  now: number | Date = Date.now(),
): boolean {
  return getDerivedMatchState(match, now).isEnded;
}

/**
 * Elenco Partite: data+ora decrescente, la più recente in alto.
 * A parità di orario l'id dà un criterio stabile e deterministico.
 */
export function sortMatchesDescending<T extends MatchTimeSource & { id: string }>(
  matches: readonly T[],
): T[] {
  return [...matches].sort((a, b) => {
    const aTime = getMatchStartTime(a);
    const bTime = getMatchStartTime(b);
    const safeA = Number.isFinite(aTime) ? aTime : Number.NEGATIVE_INFINITY;
    const safeB = Number.isFinite(bTime) ? bTime : Number.NEGATIVE_INFINITY;
    return safeB - safeA || a.id.localeCompare(b.id, 'it');
  });
}

export function canVoteInMatch(
  match: Pick<MatchRecord, 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
  currentUserId: string | null | undefined,
): boolean {
  return Boolean(currentUserId && getPlayedPlayerIds(match).includes(currentUserId));
}

/**
 * Giocatori votabili: solo membri registrati che hanno giocato.
 * Esterni temporanei (non presenti tra i Player registrati), sé stesso
 * e chi non ha giocato sono sempre esclusi; chi non ha giocato non vota.
 */
export function getVotingTargets(
  match: Pick<MatchRecord, 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
  registeredPlayers: readonly Player[],
  currentUserId: string | null | undefined,
): Player[] {
  if (!canVoteInMatch(match, currentUserId)) return [];
  const played = new Set(getPlayedPlayerIds(match));
  return registeredPlayers.filter(
    (player) => player.id !== currentUserId && played.has(player.id),
  );
}

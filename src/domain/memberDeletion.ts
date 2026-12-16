import { ADMIN_EMAIL } from './constants.js';
import { getDerivedMatchState } from './matchState.js';
import { adminRemoveAttendance, selectedFromAttendance, uniqueIds } from './selection.js';
import type { MatchPoll, MatchRecord, RideRequest } from './types.js';

/**
 * Eliminazione membro dall'app (solo admin Domenico).
 *
 * La pulizia riguarda profilo e riferimenti attivi/futuri: avatar,
 * valutazioni carta, push, gruppo, convocazioni future e sondaggi
 * aperti/passaggi. Partite terminate/concluse, tabellini e voti
 * pagelle storici non vengono mai riscritti: restano come fotografia
 * della partita giocata, anche se il profilo non esiste più.
 */

export function canAdminDeleteMember(input: {
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
}): boolean {
  return (
    input.actorEmail.trim().toLowerCase() === ADMIN_EMAIL &&
    Boolean(input.targetUid) &&
    input.actorUid !== input.targetUid &&
    input.targetEmail.trim().toLowerCase() !== ADMIN_EMAIL
  );
}

function withoutKey<T>(record: Record<string, T> | undefined, uid: string): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record ?? {}).filter(([key]) => key !== uid),
  );
}

export interface FutureMatchCleanup {
  attendance: MatchRecord['attendance'];
  selectedPlayerIds: string[];
  slotOverrides: Record<string, string>;
  roleOverrides: NonNullable<MatchRecord['roleOverrides']>;
  teamAssignments: NonNullable<MatchRecord['teamAssignments']>;
}

/**
 * Rimuove il membro solo da una partita non ancora terminata.
 * La lista d'attesa sale automaticamente ricalcolando i convocati
 * dalla coda attendance.in rimasta.
 */
export function cleanFutureMatchForDeletedMember(
  match: MatchRecord,
  uid: string,
  now: number | Date = Date.now(),
): FutureMatchCleanup | null {
  if (match.status !== 'scheduled') return null;
  if (getDerivedMatchState(match, now).isEnded) return null;

  const attendance = adminRemoveAttendance(match.attendance, uid);
  const cleanup: FutureMatchCleanup = {
    attendance,
    selectedPlayerIds: selectedFromAttendance(match.mode, match.guestCount, attendance),
    slotOverrides: withoutKey(match.slotOverrides, uid),
    roleOverrides: withoutKey(match.roleOverrides, uid),
    teamAssignments: withoutKey(match.teamAssignments, uid),
  };

  const changed =
    JSON.stringify(cleanup.attendance) !== JSON.stringify(match.attendance) ||
    JSON.stringify(cleanup.selectedPlayerIds) !==
      JSON.stringify(match.selectedPlayerIds ?? []) ||
    JSON.stringify(cleanup.slotOverrides) !== JSON.stringify(match.slotOverrides ?? {}) ||
    JSON.stringify(cleanup.roleOverrides) !== JSON.stringify(match.roleOverrides ?? {}) ||
    JSON.stringify(cleanup.teamAssignments) !==
      JSON.stringify(match.teamAssignments ?? {});

  return changed ? cleanup : null;
}

/** Solo sondaggi aperti: i risultati chiusi restano storici. */
export function cleanOpenPollVotesForDeletedMember(
  poll: Pick<MatchPoll, 'status' | 'votes'>,
  uid: string,
): Record<string, string> | null {
  if (poll.status !== 'open' || !(uid in poll.votes)) return null;
  return withoutKey(poll.votes, uid);
}

export type RideRequestCleanup =
  | { action: 'delete' }
  | {
      action: 'update';
      driverUid: string;
      status: RideRequest['status'];
      responses: NonNullable<RideRequest['responses']>;
      version: number;
    }
  | null;

/**
 * Passaggi di un sondaggio auto aperto:
 * - richiesta del membro eliminato: cancellata;
 * - autista diretto eliminato: richiesta cancellata, il passeggero
 *   potrà richiederne un altro;
 * - offerta broadcast eliminata: risposta rimossa; se era l'autista
 *   scelto, la richiesta torna in attesa senza autista.
 */
export function cleanRideRequestForDeletedMember(
  request: RideRequest,
  uid: string,
): RideRequestCleanup {
  if (request.passengerUid === uid) return { action: 'delete' };

  const responses = withoutKey(request.responses, uid);
  const hadResponse = Boolean(request.responses?.[uid]);
  const wasDriver = request.driverUid === uid;
  if (!hadResponse && !wasDriver) return null;

  if (wasDriver && request.mode !== 'broadcast') return { action: 'delete' };

  return {
    action: 'update',
    driverUid: wasDriver ? '' : request.driverUid,
    status: wasDriver ? 'pending' : request.status,
    responses,
    version: request.version + 1,
  };
}

export function cleanGroupMemberIds(memberIds: readonly string[], uid: string): string[] {
  return uniqueIds(memberIds.filter((id) => id !== uid));
}

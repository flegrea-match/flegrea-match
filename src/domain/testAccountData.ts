import type { MatchAwardVote } from './awardVotes.js';
import type { AvatarClaim } from './avatars.js';
import type { CardRating } from './playerCard.js';
import type { SimulationRoom } from './simulationRooms.js';
import type { StoredSimulationResult } from './simulationStats.js';
import type { SimulationTournament } from './simulationTournaments.js';
import type {
  CarpoolState,
  MatchPoll,
  MatchRecord,
  MatchVote,
} from './types.js';

/**
 * Pulizia in sola lettura di eventuali dati legacy con l'UID
 * dell'account test. Non scrive nulla su Firestore: impedisce che
 * FlegreaTester compaia come giocatore in partite, carte, sondaggi,
 * pagelle/premi, classifiche e simulatore anche se in passato fosse
 * stato inserito prima di questa protezione.
 */

function withoutIds(ids: readonly string[] | undefined, excluded: ReadonlySet<string>): string[] {
  return (ids ?? []).filter((id) => !excluded.has(id));
}

function withoutRecordKeys<T>(
  record: Record<string, T> | undefined,
  excluded: ReadonlySet<string>,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record ?? {}).filter(([id]) => !excluded.has(id)),
  ) as Record<string, T>;
}

export function sanitizeMatchForTestAccounts(
  match: MatchRecord,
  testAccountIds: ReadonlySet<string>,
): MatchRecord {
  if (testAccountIds.size === 0) return match;
  const createdByTest = testAccountIds.has(match.createdBy);
  return {
    ...match,
    createdBy: createdByTest ? '' : match.createdBy,
    createdByName: createdByTest ? 'Account test' : match.createdByName,
    attendance: {
      in: withoutIds(match.attendance.in, testAccountIds),
      maybe: withoutIds(match.attendance.maybe, testAccountIds),
      out: withoutIds(match.attendance.out, testAccountIds),
    },
    playedPlayerIds: match.playedPlayerIds
      ? withoutIds(match.playedPlayerIds, testAccountIds)
      : undefined,
    selectedPlayerIds: match.selectedPlayerIds
      ? withoutIds(match.selectedPlayerIds, testAccountIds)
      : undefined,
    roleOverrides: match.roleOverrides
      ? withoutRecordKeys(match.roleOverrides, testAccountIds)
      : undefined,
    slotOverrides: match.slotOverrides
      ? withoutRecordKeys(match.slotOverrides, testAccountIds)
      : undefined,
    goalDeclarationPlayerIds: match.goalDeclarationPlayerIds
      ? withoutIds(match.goalDeclarationPlayerIds, testAccountIds)
      : undefined,
    goalsByUser: withoutRecordKeys(match.goalsByUser, testAccountIds),
    ownGoalsByUser: match.ownGoalsByUser
      ? withoutRecordKeys(match.ownGoalsByUser, testAccountIds)
      : undefined,
    savesByUser: match.savesByUser
      ? withoutRecordKeys(match.savesByUser, testAccountIds)
      : undefined,
    penaltySavesByUser: match.penaltySavesByUser
      ? withoutRecordKeys(match.penaltySavesByUser, testAccountIds)
      : undefined,
    teamAssignments: match.teamAssignments
      ? withoutRecordKeys(match.teamAssignments, testAccountIds)
      : undefined,
    finalMatchVotes: withoutRecordKeys(match.finalMatchVotes, testAccountIds),
    votedPlayerIds: match.votedPlayerIds
      ? withoutIds(match.votedPlayerIds, testAccountIds)
      : undefined,
    completeVoterIds: match.completeVoterIds
      ? withoutIds(match.completeVoterIds, testAccountIds)
      : undefined,
  };
}

export function sanitizePollForTestAccounts(
  poll: MatchPoll,
  testAccountIds: ReadonlySet<string>,
): MatchPoll {
  if (testAccountIds.size === 0) return poll;
  const createdByTest = testAccountIds.has(poll.createdBy);
  return {
    ...poll,
    createdBy: createdByTest ? '' : poll.createdBy,
    createdByName: createdByTest ? 'Account test' : poll.createdByName,
    votes: withoutRecordKeys(poll.votes, testAccountIds),
  };
}

export function sanitizeCarpoolForTestAccounts(
  state: CarpoolState,
  testAccountIds: ReadonlySet<string>,
): CarpoolState {
  if (testAccountIds.size === 0) return state;
  return {
    drivers: state.drivers.filter((driver) => !testAccountIds.has(driver.uid)),
    requests: state.requests
      .filter((request) => !testAccountIds.has(request.passengerUid))
      .map((request) => {
        const driverIsTest = testAccountIds.has(request.driverUid);
        return {
          ...request,
          driverUid: driverIsTest ? '' : request.driverUid,
          status: driverIsTest ? ('pending' as const) : request.status,
          mode: driverIsTest ? ('broadcast' as const) : request.mode,
          responses: request.responses
            ? withoutRecordKeys(request.responses, testAccountIds)
            : undefined,
        };
      }),
  };
}

export function sanitizeCardRatingsForTestAccounts(
  ratings: readonly CardRating[],
  testAccountIds: ReadonlySet<string>,
): CardRating[] {
  if (testAccountIds.size === 0) return [...ratings];
  return ratings.filter(
    (rating) => !testAccountIds.has(rating.voterUid) && !testAccountIds.has(rating.targetUid),
  );
}

export function sanitizeMatchVotesForTestAccounts(
  votes: readonly MatchVote[],
  testAccountIds: ReadonlySet<string>,
): MatchVote[] {
  if (testAccountIds.size === 0) return [...votes];
  return votes.filter(
    (vote) => !testAccountIds.has(vote.voterUid) && !testAccountIds.has(vote.targetUid),
  );
}

export function sanitizeAwardVotesForTestAccounts(
  votes: readonly MatchAwardVote[],
  testAccountIds: ReadonlySet<string>,
): MatchAwardVote[] {
  if (testAccountIds.size === 0) return [...votes];
  return votes
    .filter((vote) => !testAccountIds.has(vote.voterUid))
    .map((vote) => ({
      ...vote,
      choices: Object.fromEntries(
        Object.entries(vote.choices).filter(([, targetUid]) => !targetUid || !testAccountIds.has(targetUid)),
      ) as MatchAwardVote['choices'],
    }));
}

export function sanitizeAvatarClaimsForTestAccounts(
  claims: readonly AvatarClaim[],
  testAccountIds: ReadonlySet<string>,
): AvatarClaim[] {
  if (testAccountIds.size === 0) return [...claims];
  return claims.filter((claim) => !testAccountIds.has(claim.uid));
}

function simulationResultTouchesTestAccount(
  result: StoredSimulationResult,
  testAccountIds: ReadonlySet<string>,
): boolean {
  return [result.creatorUid, result.hostUid, result.guestUid, result.winnerUid, result.mvpPlayerId]
    .some((uid) => testAccountIds.has(uid)) ||
    result.playerIds.some((uid) => testAccountIds.has(uid));
}

export function sanitizeSimulationResultsForTestAccounts(
  results: readonly StoredSimulationResult[],
  testAccountIds: ReadonlySet<string>,
): StoredSimulationResult[] {
  if (testAccountIds.size === 0) return [...results];
  // Un risultato con la carta/partecipazione tester non deve alimentare
  // neppure le statistiche degli altri: viene escluso interamente.
  return results.filter((result) => !simulationResultTouchesTestAccount(result, testAccountIds));
}

export function sanitizeSimulationRoomsForTestAccounts(
  rooms: readonly SimulationRoom[],
  testAccountIds: ReadonlySet<string>,
): SimulationRoom[] {
  if (testAccountIds.size === 0) return [...rooms];
  return rooms.filter(
    (room) =>
      !testAccountIds.has(room.hostUid) &&
      !testAccountIds.has(room.guestUid) &&
      !room.participantIds.some((uid) => testAccountIds.has(uid)) &&
      !room.poolPlayerIds.some((uid) => testAccountIds.has(uid)) &&
      !room.picks.some(
        (pick) => testAccountIds.has(pick.uid) || testAccountIds.has(pick.playerId),
      ),
  );
}

export function sanitizeSimulationTournamentsForTestAccounts(
  tournaments: readonly SimulationTournament[],
  testAccountIds: ReadonlySet<string>,
): SimulationTournament[] {
  if (testAccountIds.size === 0) return [...tournaments];
  return tournaments.filter(
    (tournament) =>
      !testAccountIds.has(tournament.hostUid) &&
      !testAccountIds.has(tournament.championUid) &&
      !tournament.participantIds.some((uid) => testAccountIds.has(uid)) &&
      !tournament.poolPlayerIds.some((uid) => testAccountIds.has(uid)) &&
      !tournament.matches.some((match) =>
        [match.playerAUid, match.playerBUid, match.winnerUid, match.loserUid].some((uid) =>
          testAccountIds.has(uid),
        ),
      ),
  );
}

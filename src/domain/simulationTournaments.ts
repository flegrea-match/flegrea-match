import type { SimulatorPlayer } from './matchSimulator.js';
import type { SimulationRoom } from './simulationRooms.js';

/**
 * Torneo online da 8 del Simulatore draft (Beta 1.1).
 * Logica pura: lobby, sorteggio, tabellone, avanzamento, forfait e
 * rigori deterministici. Firestore/transazioni stanno nel repository;
 * ogni sfida usa una normale stanza online draft/simulazione.
 */

export const SIMULATION_TOURNAMENT_SIZE = 8;
export const SIMULATION_TOURNAMENT_LOBBY_TTL_MS = 30 * 60 * 1000;
export const SIMULATION_TOURNAMENT_ACTIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type SimulationTournamentStatus =
  | 'lobby'
  | 'active'
  | 'finished'
  | 'cancelled'
  | 'expired';

export type SimulationTournamentStage = 'quarter' | 'semi' | 'final';

export type SimulationTournamentMatchStatus =
  | 'waiting'
  | 'ready'
  | 'live'
  | 'finished'
  | 'forfeit';

export interface SimulationTournamentMatch {
  id: string;
  stage: SimulationTournamentStage;
  index: number;
  playerAUid: string;
  playerBUid: string;
  roomId: string;
  status: SimulationTournamentMatchStatus;
  winnerUid: string;
  loserUid: string;
  scoreA: number;
  scoreB: number;
  penaltyA: number;
  penaltyB: number;
  resultId: string;
  forfeitedBy: string;
  nextMatchId: string;
  nextSlot: 'A' | 'B' | '';
}

export interface SimulationTournament {
  id: string;
  groupId: string;
  hostUid: string;
  participantIds: string[];
  withdrawnIds: string[];
  status: SimulationTournamentStatus;
  poolPlayerIds: string[];
  poolPlayers: SimulatorPlayer[];
  matches: SimulationTournamentMatch[];
  championUid: string;
  seed: number;
  createdAtMs?: number;
  updatedAtMs?: number;
  expiresAtMs?: number;
  startedAtMs?: number;
  finishedAtMs?: number;
}

export function isActiveSimulationTournament(
  tournament: SimulationTournament,
): boolean {
  return tournament.status === 'lobby' || tournament.status === 'active';
}

export function simulationTournamentSeed(tournamentId: string): number {
  let hash = 2166136261;
  const input = `tournament:${tournamentId}`;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647 || 1;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/** Sorteggio riproducibile dal seed del torneo: nessuno lo altera a mano. */
export function drawSimulationTournamentParticipants(
  participantIds: readonly string[],
  seed: number,
): string[] {
  const drawn = [...participantIds];
  const random = seededRandom(seed);
  for (let index = drawn.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [drawn[index], drawn[swap]] = [drawn[swap], drawn[index]];
  }
  return drawn;
}

function emptyMatch(
  id: string,
  stage: SimulationTournamentStage,
  index: number,
  nextMatchId: string,
  nextSlot: 'A' | 'B' | '',
  playerAUid = '',
  playerBUid = '',
): SimulationTournamentMatch {
  return {
    id,
    stage,
    index,
    playerAUid,
    playerBUid,
    roomId: '',
    status: playerAUid && playerBUid ? 'ready' : 'waiting',
    winnerUid: '',
    loserUid: '',
    scoreA: 0,
    scoreB: 0,
    penaltyA: 0,
    penaltyB: 0,
    resultId: '',
    forfeitedBy: '',
    nextMatchId,
    nextSlot,
  };
}

export function createSimulationTournamentBracket(
  participantIds: readonly string[],
  seed: number,
): SimulationTournamentMatch[] {
  if (
    participantIds.length !== SIMULATION_TOURNAMENT_SIZE ||
    new Set(participantIds).size !== SIMULATION_TOURNAMENT_SIZE
  ) {
    throw new Error('Servono 8 partecipanti diversi per avviare il torneo.');
  }
  const drawn = drawSimulationTournamentParticipants(participantIds, seed);
  return [
    emptyMatch('qf1', 'quarter', 1, 'sf1', 'A', drawn[0], drawn[1]),
    emptyMatch('qf2', 'quarter', 2, 'sf1', 'B', drawn[2], drawn[3]),
    emptyMatch('qf3', 'quarter', 3, 'sf2', 'A', drawn[4], drawn[5]),
    emptyMatch('qf4', 'quarter', 4, 'sf2', 'B', drawn[6], drawn[7]),
    emptyMatch('sf1', 'semi', 1, 'final', 'A'),
    emptyMatch('sf2', 'semi', 2, 'final', 'B'),
    emptyMatch('final', 'final', 1, '', ''),
  ];
}

export function simulationTournamentRoomId(
  tournamentId: string,
  matchId: string,
): string {
  return `tournament-${tournamentId}-${matchId}`;
}

export function tournamentMatchOpponentUid(
  match: SimulationTournamentMatch,
  uid: string,
): string {
  if (uid === match.playerAUid) return match.playerBUid;
  if (uid === match.playerBUid) return match.playerAUid;
  return '';
}

export function isTournamentMatchPlayable(
  match: SimulationTournamentMatch,
): boolean {
  return Boolean(
    match.playerAUid &&
      match.playerBUid &&
      !match.winnerUid &&
      (match.status === 'ready' || match.status === 'live'),
  );
}

export interface PenaltyShootout {
  penaltyA: number;
  penaltyB: number;
  winnerUid: string;
  kicksA: boolean[];
  kicksB: boolean[];
}

/**
 * Rigori deterministici da seed stanza+sfida. Cinque tiri a testa,
 * chiusura anticipata se irraggiungibile, poi oltranza a coppie.
 */
export function deterministicPenaltyShootout(input: {
  seed: number;
  tournamentId: string;
  matchId: string;
  playerAUid: string;
  playerBUid: string;
}): PenaltyShootout {
  const random = seededRandom(
    simulationTournamentSeed(`${input.tournamentId}:${input.matchId}:${input.seed}`),
  );
  const kicksA: boolean[] = [];
  const kicksB: boolean[] = [];
  const score = (kicks: boolean[]) => kicks.filter(Boolean).length;
  const decided = () => {
    const a = score(kicksA);
    const b = score(kicksB);
    if (kicksA.length <= 5 && kicksB.length <= 5) {
      const remainingA = 5 - kicksA.length;
      const remainingB = 5 - kicksB.length;
      if (a > b + remainingB || b > a + remainingA) return true;
      if (kicksA.length === 5 && kicksB.length === 5 && a !== b) return true;
      return false;
    }
    return kicksA.length === kicksB.length && a !== b;
  };
  while (!decided() && kicksA.length < 20) {
    kicksA.push(random() < 0.72);
    if (decided()) break;
    kicksB.push(random() < 0.72);
  }
  if (score(kicksA) === score(kicksB)) {
    // Guardia teorica: l'oltranza sopra decide sempre entro 20 coppie
    // salvo sequenza identica; in quel caso l'ultimo tiro A fa fede.
    kicksA[kicksA.length - 1] = true;
    if (kicksB.length === kicksA.length) kicksB[kicksB.length - 1] = false;
  }
  const penaltyA = score(kicksA);
  const penaltyB = score(kicksB);
  return {
    penaltyA,
    penaltyB,
    winnerUid: penaltyA > penaltyB ? input.playerAUid : input.playerBUid,
    kicksA,
    kicksB,
  };
}

function cloneTournament(tournament: SimulationTournament): SimulationTournament {
  return {
    ...tournament,
    participantIds: [...tournament.participantIds],
    withdrawnIds: [...tournament.withdrawnIds],
    poolPlayerIds: [...tournament.poolPlayerIds],
    poolPlayers: tournament.poolPlayers.map((player) => ({ ...player })),
    matches: tournament.matches.map((match) => ({ ...match })),
  };
}

function refreshMatchStatus(match: SimulationTournamentMatch): void {
  if (match.winnerUid) return;
  match.status = match.playerAUid && match.playerBUid ? 'ready' : 'waiting';
}

/**
 * Registra il vincitore di una sfida e lo fa avanzare. Idempotente:
 * una sfida già decisa non cambia più. Se il prossimo avversario si
 * era già ritirato, l'avanzamento a tavolino prosegue a cascata.
 */
export function advanceSimulationTournament(
  tournament: SimulationTournament,
  matchId: string,
  outcome: {
    winnerUid: string;
    scoreA: number;
    scoreB: number;
    penaltyA?: number;
    penaltyB?: number;
    resultId?: string;
    forfeitedBy?: string;
    finishedAtMs?: number;
  },
): SimulationTournament {
  const next = cloneTournament(tournament);
  const match = next.matches.find((item) => item.id === matchId);
  if (!match || match.winnerUid) return next;
  if (
    outcome.winnerUid !== match.playerAUid &&
    outcome.winnerUid !== match.playerBUid
  ) {
    return next;
  }
  match.winnerUid = outcome.winnerUid;
  match.loserUid =
    outcome.winnerUid === match.playerAUid ? match.playerBUid : match.playerAUid;
  match.scoreA = outcome.scoreA;
  match.scoreB = outcome.scoreB;
  match.penaltyA = outcome.penaltyA ?? 0;
  match.penaltyB = outcome.penaltyB ?? 0;
  match.resultId = outcome.resultId ?? match.resultId;
  match.forfeitedBy = outcome.forfeitedBy ?? '';
  match.status = match.forfeitedBy ? 'forfeit' : 'finished';

  if (!match.nextMatchId) {
    next.championUid = outcome.winnerUid;
    next.status = 'finished';
    next.finishedAtMs = outcome.finishedAtMs ?? next.finishedAtMs;
    return next;
  }
  const following = next.matches.find((item) => item.id === match.nextMatchId);
  if (!following || following.winnerUid) return next;
  if (match.nextSlot === 'A') following.playerAUid = outcome.winnerUid;
  if (match.nextSlot === 'B') following.playerBUid = outcome.winnerUid;
  refreshMatchStatus(following);

  // Avversario già ritirato prima di conoscere l'accoppiamento:
  // passa chi è rimasto, senza bloccare il tabellone.
  const opponent = tournamentMatchOpponentUid(following, outcome.winnerUid);
  if (opponent && next.withdrawnIds.includes(opponent)) {
    return advanceSimulationTournament(next, following.id, {
      winnerUid: outcome.winnerUid,
      scoreA: following.playerAUid === outcome.winnerUid ? 0 : 0,
      scoreB: 0,
      forfeitedBy: opponent,
      finishedAtMs: outcome.finishedAtMs,
    });
  }
  if (next.withdrawnIds.includes(outcome.winnerUid) && opponent) {
    return advanceSimulationTournament(next, following.id, {
      winnerUid: opponent,
      scoreA: 0,
      scoreB: 0,
      forfeitedBy: outcome.winnerUid,
      finishedAtMs: outcome.finishedAtMs,
    });
  }
  return next;
}

/** Sincronizza una sfida torneo dallo stato della sua stanza online. */
export function syncSimulationTournamentRoom(
  tournament: SimulationTournament,
  room: SimulationRoom,
  finishedAtMs?: number,
): SimulationTournament {
  if (room.tournamentId !== tournament.id || !room.tournamentMatchId) {
    return tournament;
  }
  const match = tournament.matches.find((item) => item.id === room.tournamentMatchId);
  if (!match || match.winnerUid) return tournament;
  if (
    room.hostUid !== match.playerAUid ||
    room.guestUid !== match.playerBUid
  ) {
    return tournament;
  }
  if (room.status === 'finished') {
    if (room.scoreBianchi === room.scoreNeri) {
      const penalties = deterministicPenaltyShootout({
        seed: room.seed,
        tournamentId: tournament.id,
        matchId: match.id,
        playerAUid: match.playerAUid,
        playerBUid: match.playerBUid,
      });
      return advanceSimulationTournament(tournament, match.id, {
        winnerUid: penalties.winnerUid,
        scoreA: room.scoreBianchi,
        scoreB: room.scoreNeri,
        penaltyA: penalties.penaltyA,
        penaltyB: penalties.penaltyB,
        resultId: room.resultId,
        finishedAtMs,
      });
    }
    return advanceSimulationTournament(tournament, match.id, {
      winnerUid: room.winnerUid,
      scoreA: room.scoreBianchi,
      scoreB: room.scoreNeri,
      resultId: room.resultId,
      finishedAtMs,
    });
  }
  if (room.status === 'abandoned' && room.winnerUid) {
    return advanceSimulationTournament(tournament, match.id, {
      winnerUid: room.winnerUid,
      scoreA: room.scoreBianchi,
      scoreB: room.scoreNeri,
      resultId: room.resultId,
      forfeitedBy: room.abandonedBy,
      finishedAtMs,
    });
  }
  return tournament;
}

/**
 * Ritiro dal torneo attivo: la sfida corrente o la prossima nota va
 * all'avversario; se l'avversario non è ancora noto, il ritiro resta
 * registrato e scatterà appena il tabellone si completa.
 */
export function withdrawFromSimulationTournament(
  tournament: SimulationTournament,
  uid: string,
  finishedAtMs?: number,
): SimulationTournament {
  if (!tournament.participantIds.includes(uid)) return tournament;
  let next = cloneTournament(tournament);
  if (!next.withdrawnIds.includes(uid)) next.withdrawnIds.push(uid);
  if (next.status !== 'active') return next;
  const pending = next.matches.find(
    (match) =>
      !match.winnerUid &&
      (match.playerAUid === uid || match.playerBUid === uid),
  );
  if (!pending) return next;
  const opponent = tournamentMatchOpponentUid(pending, uid);
  if (!opponent) return next;
  next = advanceSimulationTournament(next, pending.id, {
    winnerUid: opponent,
    scoreA: pending.scoreA,
    scoreB: pending.scoreB,
    resultId: pending.resultId,
    forfeitedBy: uid,
    finishedAtMs,
  });
  return next;
}

export function isSimulationTournamentExpired(
  tournament: SimulationTournament,
  nowMs: number,
): boolean {
  return Boolean(
    isActiveSimulationTournament(tournament) &&
      tournament.expiresAtMs &&
      tournament.expiresAtMs <= nowMs,
  );
}

/** Torneo da mostrare: partecipazione attiva prima, poi ultimo finito. */
export function selectMySimulationTournament(
  tournaments: readonly SimulationTournament[],
  uid: string,
): SimulationTournament | null {
  if (!uid) return null;
  const mine = tournaments
    .filter((tournament) => tournament.participantIds.includes(uid))
    .sort(
      (a, b) =>
        (b.updatedAtMs ?? b.createdAtMs ?? 0) -
        (a.updatedAtMs ?? a.createdAtMs ?? 0),
    );
  return (
    mine.find((tournament) => isActiveSimulationTournament(tournament)) ??
    mine.find((tournament) => tournament.status === 'finished') ??
    null
  );
}

export function tournamentStageLabel(stage: SimulationTournamentStage): string {
  if (stage === 'quarter') return 'Quarti di finale';
  if (stage === 'semi') return 'Semifinali';
  return 'Finale';
}

export interface TournamentChampionPathLine {
  matchId: string;
  stage: SimulationTournamentStage;
  stageLabel: string;
  opponentUid: string;
  scoreFor: number;
  scoreAgainst: number;
  penaltyFor: number;
  penaltyAgainst: number;
  forfeit: boolean;
}

/** Percorso del campione per coppa/storico/foto vittoria. */
export function tournamentChampionPath(
  tournament: SimulationTournament,
): TournamentChampionPathLine[] {
  if (!tournament.championUid) return [];
  return tournament.matches
    .filter((match) => match.winnerUid === tournament.championUid)
    .sort((a, b) => {
      const order = { quarter: 0, semi: 1, final: 2 } as const;
      return order[a.stage] - order[b.stage] || a.index - b.index;
    })
    .map((match) => {
      const championIsA = match.playerAUid === tournament.championUid;
      return {
        matchId: match.id,
        stage: match.stage,
        stageLabel:
          match.stage === 'quarter'
            ? 'Quarti'
            : match.stage === 'semi'
              ? 'Semifinale'
              : 'Finale',
        opponentUid: championIsA ? match.playerBUid : match.playerAUid,
        scoreFor: championIsA ? match.scoreA : match.scoreB,
        scoreAgainst: championIsA ? match.scoreB : match.scoreA,
        penaltyFor: championIsA ? match.penaltyA : match.penaltyB,
        penaltyAgainst: championIsA ? match.penaltyB : match.penaltyA,
        forfeit: Boolean(match.forfeitedBy),
      };
    });
}

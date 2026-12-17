import {
  tournamentStageLabel,
  type SimulationTournament,
  type SimulationTournamentMatch,
  type SimulationTournamentStage,
} from './simulationTournaments.js';
import type { Player } from './types.js';

/**
 * Foto vittoria torneo: schema classico a eliminazione diretta
 * completo (quarti → semifinali → finale → campione), non solo il
 * percorso del vincitore. Condivisione solo immagine, senza testo.
 */

export interface TournamentShareMatchLine {
  matchId: string;
  stage: SimulationTournamentStage;
  stageLabel: string;
  playerAName: string;
  playerBName: string;
  scoreA: number;
  scoreB: number;
  penaltyA: number;
  penaltyB: number;
  winnerUid: string;
  playerAUid: string;
  playerBUid: string;
  forfeit: boolean;
  resultLabel: string;
}

export interface TournamentVictoryShareModel {
  width: 1080;
  height: 1350;
  fileName: string;
  championUid: string;
  championName: string;
  championInitial: string;
  championAvatarUrl: string;
  championColor: string;
  dateLabel: string;
  quarterFinals: TournamentShareMatchLine[];
  semiFinals: TournamentShareMatchLine[];
  final: TournamentShareMatchLine | null;
}

function matchLine(
  match: SimulationTournamentMatch,
  nameById: Map<string, string>,
): TournamentShareMatchLine {
  const penalties =
    match.penaltyA || match.penaltyB
      ? ` • rig. ${match.penaltyA}-${match.penaltyB}`
      : '';
  return {
    matchId: match.id,
    stage: match.stage,
    stageLabel: tournamentStageLabel(match.stage),
    playerAName: nameById.get(match.playerAUid) ?? 'Da definire',
    playerBName: nameById.get(match.playerBUid) ?? 'Da definire',
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    penaltyA: match.penaltyA,
    penaltyB: match.penaltyB,
    winnerUid: match.winnerUid,
    playerAUid: match.playerAUid,
    playerBUid: match.playerBUid,
    forfeit: Boolean(match.forfeitedBy),
    resultLabel: match.forfeitedBy
      ? 'Vittoria a tavolino'
      : `${match.scoreA}-${match.scoreB}${penalties}`,
  };
}

export function buildTournamentVictoryShareModel(
  tournament: SimulationTournament,
  players: readonly Player[],
): TournamentVictoryShareModel | null {
  if (tournament.status !== 'finished' || !tournament.championUid) return null;
  const playerById = new Map(players.map((player) => [player.id, player]));
  const nameById = new Map(
    tournament.participantIds.map((uid) => [
      uid,
      playerById.get(uid)?.name ??
        tournament.poolPlayers.find((player) => player.id === uid)?.name ??
        'Compagno',
    ]),
  );
  const champion = playerById.get(tournament.championUid);
  const championName = nameById.get(tournament.championUid) ?? 'Campione';
  const dateMs = tournament.finishedAtMs ?? tournament.updatedAtMs ?? Date.now();
  const byStage = (stage: SimulationTournamentStage) =>
    tournament.matches
      .filter((match) => match.stage === stage)
      .sort((a, b) => a.index - b.index)
      .map((match) => matchLine(match, nameById));
  return {
    width: 1080,
    height: 1350,
    fileName: `flegreamatch-torneo-campione-${new Date(dateMs).toISOString().slice(0, 10)}.png`,
    championUid: tournament.championUid,
    championName,
    championInitial: championName.trim().charAt(0).toUpperCase() || '?',
    championAvatarUrl: champion?.avatarUrl ?? '',
    championColor: champion?.color ?? 'from-amber-400 to-orange-600',
    dateLabel: new Date(dateMs).toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
    quarterFinals: byStage('quarter'),
    semiFinals: byStage('semi'),
    final: byStage('final')[0] ?? null,
  };
}

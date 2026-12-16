import { formatFantavoto } from './fantavoto.js';
import { computePlayerCard, type CardRating, type PlayerCardStat } from './playerCard.js';
import { getMatchMvps } from './playerInsights.js';
import { buildPagelleShareModel } from './sharePagelle.js';
import type { MatchRecord, Player, Role } from './types.js';

/**
 * Carta speciale MVP della serata: modello puro e derivato.
 *
 * Nasce solo a pagelle concluse effettive (stesso gate della pagella
 * condivisibile): niente voti singoli, solo media rivelata, gol,
 * fantavoto e overall corrente della carta votata dai compagni.
 * Nessuna scrittura su database e nessuna statistica alterata.
 */

export interface MvpCardModel {
  playerId: string;
  name: string;
  initial: string;
  avatarUrl: string;
  color: string;
  jerseyNumber: number;
  role: Role;
  favoriteRoles: Role[];
  isFixedGoalkeeper: boolean;
  overall: number;
  overallProvisional: boolean;
  overallLabel: string;
  stats: PlayerCardStat[];
  vote: number;
  voteLabel: string;
  goals: number;
  fantavoto: number | null;
  fantavotoLabel: string;
  dateLine: string;
  locationLine: string;
  scoreLine: string;
  shared: boolean;
  shareText: string;
  whatsappUrl: string;
  fileName: string;
  width: number;
  height: number;
}

function safeFilePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'mvp';
}

export function buildMvpCardModels(
  match: MatchRecord,
  players: readonly Player[],
  cardRatings: readonly CardRating[] = [],
): MvpCardModel[] {
  const base = buildPagelleShareModel(match, players);
  if (!base) return [];

  const playerById = new Map(players.map((player) => [player.id, player]));
  const rowById = new Map(base.rows.map((row) => [row.playerId, row]));
  const mvps = getMatchMvps(match);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(match.isoDate) ? match.isoDate : 'partita';

  return mvps.flatMap((mvp) => {
    const player = playerById.get(mvp.playerId);
    const row = rowById.get(mvp.playerId);
    if (!player || !row) return [];

    const card = computePlayerCard({
      favoriteRoles: player.favoriteRoles,
      isFixedGoalkeeper: player.isFixedGoalkeeper,
      ratings: cardRatings,
      targetUid: player.id,
    });
    const overallLabel = `${card.overall}${card.provisional ? '*' : ''}`;
    const voteLabel = mvp.vote.toFixed(1).replace('.', ',');
    const fantavotoLabel = formatFantavoto(row.fantavoto);
    const shareText = [
      `🏆 MVP DELLA SERATA — ${player.name}`,
      `${base.dateLine} • ${base.locationLine}`,
      base.scoreLine,
      `Overall carta ${overallLabel} • Voto ${voteLabel} • ${row.goals} gol • Fantavoto ${fantavotoLabel}`,
      '',
      'Carta speciale MVP • FlegreaMatch • Brotherhood',
    ].join('\n');

    return [{
      playerId: player.id,
      name: player.name,
      initial: row.initial,
      avatarUrl: row.avatarUrl,
      color: row.color,
      jerseyNumber: player.jerseyNumber,
      role: row.role,
      favoriteRoles: player.favoriteRoles,
      isFixedGoalkeeper: Boolean(player.isFixedGoalkeeper),
      overall: card.overall,
      overallProvisional: card.provisional,
      overallLabel,
      stats: card.stats,
      vote: mvp.vote,
      voteLabel,
      goals: row.goals,
      fantavoto: row.fantavoto,
      fantavotoLabel,
      dateLine: base.dateLine,
      locationLine: base.locationLine,
      scoreLine: base.scoreLine,
      shared: mvps.length > 1,
      shareText,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      fileName: `flegreamatch-mvp-${safeFilePart(player.name)}-${safeDate}.png`,
      width: 1080,
      height: 1350,
    } satisfies MvpCardModel];
  });
}

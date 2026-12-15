import { fantavotoBreakdownText, formatFantavoto, getPlayerMatchFantavoto } from './fantavoto.js';
import { getGoalkeeperMatchLine } from './goalkeeper.js';
import { getEffectiveMatchRole } from './matchRoles.js';
import { getMatchMvps } from './playerInsights.js';
import { getPlayedPlayerIds } from './selection.js';
import { isEffectivelyCompleted } from './voting.js';
import type { MatchRecord, Player, Role } from './types.js';

/**
 * Modello puro per condividere le pagelle come immagine.
 *
 * Sicurezza: il modello nasce solo da partite concluse effettive
 * (completed o pagelle scadute finalizzate automaticamente). Durante
 * pagelle aperte i voti sono segreti e restituisce sempre null.
 */

export const PAGELLE_IMAGE_WIDTH = 1080;
export const PAGELLE_IMAGE_ROW_HEIGHT = 118;
const PAGELLE_IMAGE_HEADER_HEIGHT = 548;
const PAGELLE_IMAGE_FOOTER_HEIGHT = 168;
const PAGELLE_IMAGE_MIN_HEIGHT = 1350;

export interface PagelleShareRow {
  playerId: string;
  rank: number;
  name: string;
  initial: string;
  avatarUrl: string;
  color: string;
  role: Role;
  goals: number;
  ownGoals: number;
  vote: number | null;
  fantavoto: number | null;
  breakdownText: string | null;
  isMvp: boolean;
  isMuro: boolean;
  goalkeeperLine: string | null;
}

export interface PagelleShareModel {
  title: string;
  subtitle: string;
  dateLine: string;
  locationLine: string;
  scoreLine: string;
  mvpLine: string;
  mvpVote: number | null;
  mvpFantavoto: number | null;
  rows: PagelleShareRow[];
  shareText: string;
  whatsappUrl: string;
  fileName: string;
  width: number;
  height: number;
  rowHeight: number;
}

export function pagelleImageHeight(rowCount: number): number {
  const safeRows = Math.max(0, Math.floor(rowCount));
  return Math.max(
    PAGELLE_IMAGE_MIN_HEIGHT,
    PAGELLE_IMAGE_HEADER_HEIGHT + safeRows * PAGELLE_IMAGE_ROW_HEIGHT + PAGELLE_IMAGE_FOOTER_HEIGHT,
  );
}

/** Tronca un testo alla larghezza Canvas disponibile, senza tagliare a metà parola se possibile. */
export function truncateToWidth(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean || measure(clean) <= maxWidth) return clean;
  const ellipsis = '…';
  let low = 0;
  let high = clean.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(`${clean.slice(0, mid).trimEnd()}${ellipsis}`) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  const cut = clean.slice(0, low).trimEnd();
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > Math.max(8, cut.length * 0.55) ? cut.slice(0, lastSpace) : cut;
  return `${base.trimEnd()}${ellipsis}`;
}

function formatVote(vote: number | null): string {
  return typeof vote === 'number' ? vote.toFixed(1) : '—';
}

function scoreLine(match: MatchRecord): string {
  return match.mode === '5v5'
    ? `Bianchi ${match.score.teamA} — ${match.score.teamB} Neri`
    : `Brotherhood ${match.score.teamA} — ${match.score.teamB} Esterni`;
}

export function buildPagelleShareModel(
  match: MatchRecord,
  players: readonly Player[],
): PagelleShareModel | null {
  if (!isEffectivelyCompleted(match)) return null;

  const playerById = new Map(players.map((player) => [player.id, player]));
  const mvps = getMatchMvps(match);
  const mvpIds = new Set(mvps.map((mvp) => mvp.playerId));
  const rows = getPlayedPlayerIds(match)
    .map((playerId) => playerById.get(playerId))
    .filter((player): player is Player => Boolean(player))
    .map((player) => {
      const rawVote = match.finalMatchVotes[player.id];
      const goalkeeperLine = getGoalkeeperMatchLine(match, player, [...players]);
      const fantavoto = getPlayerMatchFantavoto(match, player, players);
      return {
        playerId: player.id,
        rank: 0,
        name: player.name,
        initial: player.name.trim()[0]?.toUpperCase() ?? '?',
        avatarUrl: player.avatarUrl || '',
        color: player.color,
        role: getEffectiveMatchRole(match, player),
        goals: match.goalsByUser[player.id] ?? 0,
        ownGoals: match.ownGoalsByUser?.[player.id] ?? 0,
        vote: typeof rawVote === 'number' && Number.isFinite(rawVote) ? rawVote : null,
        fantavoto: fantavoto?.fantavoto ?? null,
        breakdownText: fantavoto ? fantavotoBreakdownText(fantavoto) : null,
        isMvp: mvpIds.has(player.id),
        isMuro: Boolean(goalkeeperLine?.isMuro),
        goalkeeperLine: goalkeeperLine
          ? `${goalkeeperLine.cleanSheet ? 'clean sheet' : `${goalkeeperLine.goalsConceded} subiti`} • ${goalkeeperLine.saves} parate clamorose • ${goalkeeperLine.penaltySaves} rigori parati`
          : null,
      } satisfies PagelleShareRow;
    })
    .sort(
      (a, b) =>
        (b.fantavoto ?? -1) - (a.fantavoto ?? -1) ||
        (b.vote ?? -1) - (a.vote ?? -1) ||
        b.goals - a.goals ||
        a.ownGoals - b.ownGoals ||
        a.name.localeCompare(b.name, 'it'),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));

  // Senza almeno una media rivelata non c'è una pagella da condividere.
  if (!rows.some((row) => row.vote !== null)) return null;

  const mvpNames = mvps
    .map((mvp) => playerById.get(mvp.playerId)?.name)
    .filter((name): name is string => Boolean(name));
  const mvpRow = rows.find((row) => row.playerId === mvps[0]?.playerId);
  const mvpLine = mvpNames.length
    ? `${mvpNames.length > 1 ? 'MVP condivisi' : 'MVP'}: ${mvpNames.join(' • ')} (voto ${formatVote(mvps[0]?.vote ?? null)} • FV ${formatFantavoto(mvpRow?.fantavoto)})`
    : 'MVP: —';
  const dateLine = `${match.dateLabel} • ore ${match.time}`;
  const locationLine = match.location;
  const resultLine = scoreLine(match);
  const shareText = [
    `⚽ Pagelle FlegreaMatch — Brotherhood`,
    `${dateLine} • ${locationLine}`,
    resultLine,
    `🏆 ${mvpLine}`,
    '',
    ...rows.map(
      (row) =>
        `${row.rank}. ${row.name} — FV ${formatFantavoto(row.fantavoto)} (voto ${formatVote(row.vote)})${row.goals ? ` • ${row.goals} gol` : ''}${row.ownGoals ? ` • ${row.ownGoals} autogol` : ''}${row.isMvp ? ' • MVP' : ''}${row.isMuro ? ' • 🧱 Muro' : ''}${row.goalkeeperLine ? ` • ${row.goalkeeperLine}` : ''}${row.breakdownText ? `\n   ${row.breakdownText}` : ''}`,
    ),
  ].join('\n');
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(match.isoDate) ? match.isoDate : 'partita';

  return {
    title: 'PAGELLE',
    subtitle: `FlegreaMatch • Brotherhood • ${match.mode}`,
    dateLine,
    locationLine,
    scoreLine: resultLine,
    mvpLine,
    mvpVote: mvps[0]?.vote ?? null,
    mvpFantavoto: mvpRow?.fantavoto ?? null,
    rows,
    shareText,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    fileName: `flegreamatch-pagelle-${safeDate}.png`,
    width: PAGELLE_IMAGE_WIDTH,
    height: pagelleImageHeight(rows.length),
    rowHeight: PAGELLE_IMAGE_ROW_HEIGHT,
  };
}

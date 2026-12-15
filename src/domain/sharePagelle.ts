import { getEffectiveMatchRole } from './matchRoles.js';
import { getMatchMvps } from './playerInsights.js';
import { getPlayedPlayerIds } from './selection.js';
import type { MatchRecord, Player, Role } from './types.js';

/**
 * Modello puro per condividere le pagelle come immagine.
 *
 * Sicurezza: il modello nasce solo da partite `completed`, cioè dopo che
 * l'admin ha finalizzato e rivelato medie/MVP. Durante `voting` i voti
 * sono segreti e questa funzione restituisce sempre null.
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
  vote: number | null;
  isMvp: boolean;
}

export interface PagelleShareModel {
  title: string;
  subtitle: string;
  dateLine: string;
  locationLine: string;
  scoreLine: string;
  mvpLine: string;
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
  if (match.status !== 'completed') return null;

  const playerById = new Map(players.map((player) => [player.id, player]));
  const mvps = getMatchMvps(match);
  const mvpIds = new Set(mvps.map((mvp) => mvp.playerId));
  const rows = getPlayedPlayerIds(match)
    .map((playerId) => playerById.get(playerId))
    .filter((player): player is Player => Boolean(player))
    .map((player) => {
      const rawVote = match.finalMatchVotes[player.id];
      return {
        playerId: player.id,
        rank: 0,
        name: player.name,
        initial: player.name.trim()[0]?.toUpperCase() ?? '?',
        avatarUrl: player.avatarUrl || '',
        color: player.color,
        role: getEffectiveMatchRole(match, player),
        goals: match.goalsByUser[player.id] ?? 0,
        vote: typeof rawVote === 'number' && Number.isFinite(rawVote) ? rawVote : null,
        isMvp: mvpIds.has(player.id),
      } satisfies PagelleShareRow;
    })
    .sort(
      (a, b) =>
        (b.vote ?? -1) - (a.vote ?? -1) ||
        b.goals - a.goals ||
        a.name.localeCompare(b.name, 'it'),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));

  // Senza almeno una media rivelata non c'è una pagella da condividere.
  if (!rows.some((row) => row.vote !== null)) return null;

  const mvpNames = mvps
    .map((mvp) => playerById.get(mvp.playerId)?.name)
    .filter((name): name is string => Boolean(name));
  const mvpLine = mvpNames.length
    ? `${mvpNames.length > 1 ? 'MVP condivisi' : 'MVP'}: ${mvpNames.join(' • ')} (${formatVote(mvps[0]?.vote ?? null)})`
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
        `${row.rank}. ${row.name} — ${formatVote(row.vote)}${row.goals ? ` • ${row.goals} gol` : ''}${row.isMvp ? ' • MVP' : ''}`,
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
    rows,
    shareText,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    fileName: `flegreamatch-pagelle-${safeDate}.png`,
    width: PAGELLE_IMAGE_WIDTH,
    height: pagelleImageHeight(rows.length),
    rowHeight: PAGELLE_IMAGE_ROW_HEIGHT,
  };
}

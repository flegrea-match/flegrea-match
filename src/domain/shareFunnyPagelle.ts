import { computeAwardResults, type MatchAwardVote } from './awardVotes.js';
import { formatFantavoto } from './fantavoto.js';
import { getPlayedPlayerIds } from './selection.js';
import { buildPagelleShareModel, type PagelleShareRow } from './sharePagelle.js';
import type { MatchRecord, Player } from './types.js';

/**
 * Pagella ironica: MVP/cucchiaio/bomber automatici dai dati rivelati
 * + premi divertenti votati dai giocanti. Nessun Portiere/Muro
 * automatico: il Muro compare solo se votato dai compagni.
 */

export interface FunnyAward {
  key: string;
  emoji: string;
  title: string;
  name: string;
  detail: string;
  avatarUrl: string;
  initial: string;
  color: string;
}

export interface FunnyPagelleModel {
  title: string;
  subtitle: string;
  dateLine: string;
  locationLine: string;
  scoreLine: string;
  awards: FunnyAward[];
  votedAwards: FunnyAward[];
  phrase: string;
  fileName: string;
  width: number;
  height: number;
}

const PHRASES = [
  'Serata da incorniciare. O da dimenticare in fretta, dipende da chi chiedi.',
  'Il Brotherhood ha parlato: le pagelle non perdonano.',
  'Chi ha corso, chi ha segnato, chi ha fatto finta di esserci.',
  'Altro giro, altra pagella: il gruppo giudica, il campo conferma.',
  'Risultato sul campo, sentenze in chat.',
  'La lavagna tattica era perfetta. Poi è iniziata la partita.',
];

function hashSeed(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

function award(key: string, emoji: string, title: string, row: PagelleShareRow, detail: string): FunnyAward {
  return { key, emoji, title, name: row.name, detail, avatarUrl: row.avatarUrl, initial: row.initial, color: row.color };
}

export function buildFunnyPagelleModel(
  match: MatchRecord,
  players: readonly Player[],
  awardVotes: readonly MatchAwardVote[] = [],
): FunnyPagelleModel | null {
  const base = buildPagelleShareModel(match, players);
  if (!base || base.rows.length === 0) return null;
  const rows = base.rows;
  const awards: FunnyAward[] = [];
  const mvpRow = rows.find((row) => row.isMvp) ?? rows[0];
  awards.push(award('mvp', '🏆', 'MVP della serata', mvpRow,
    `FV ${formatFantavoto(mvpRow.fantavoto)} • voto ${mvpRow.vote?.toFixed(1) ?? '—'}${mvpRow.goals ? ` • ${mvpRow.goals} gol` : ''}`));

  const flopRow = rows[rows.length - 1];
  if (rows.length > 1 && flopRow.playerId !== mvpRow.playerId) {
    awards.push(award('flop', '🥄', 'Cucchiaio di legno', flopRow,
      `FV ${formatFantavoto(flopRow.fantavoto)} • voto ${flopRow.vote?.toFixed(1) ?? '—'}${flopRow.ownGoals ? ` • ${flopRow.ownGoals} autogol` : ''}`));
  }

  const bomber = [...rows].sort((a, b) => b.goals - a.goals || (b.fantavoto ?? -1) - (a.fantavoto ?? -1))[0];
  if (bomber.goals > 0) {
    awards.push(award('bomber', '⚽', 'Bomber', bomber, `${bomber.goals} gol in una sera`));
  }

  const votedAwards = computeAwardResults(awardVotes, getPlayedPlayerIds(match), players).map((result) => {
    const first = result.winners[0];
    return {
      key: result.category.key,
      emoji: result.category.emoji,
      title: result.category.title,
      name: result.winners.map((winner) => winner.name).join(' + '),
      detail: `${first.votes} ${first.votes === 1 ? 'voto' : 'voti'} dei compagni`,
      avatarUrl: first.avatarUrl,
      initial: first.initial,
      color: first.color,
    } satisfies FunnyAward;
  });

  const phrase = PHRASES[hashSeed(`${match.id}-${match.isoDate}`) % PHRASES.length];
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(match.isoDate) ? match.isoDate : 'partita';
  return {
    title: 'PAGELLA IRONICA',
    subtitle: `FlegreaMatch • Brotherhood • ${match.mode}`,
    dateLine: base.dateLine,
    locationLine: base.locationLine,
    scoreLine: base.scoreLine,
    awards,
    votedAwards,
    phrase,
    fileName: `flegreamatch-pagella-ironica-${safeDate}.png`,
    width: 1080,
    height: votedAwards.length > 0 ? 1680 : 1350,
  };
}

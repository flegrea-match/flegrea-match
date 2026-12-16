import { formatFantavoto } from './fantavoto.js';
import {
  buildPagelleShareModel,
  type PagelleShareRow,
} from './sharePagelle.js';
import type { MatchRecord, Player } from './types.js';

/**
 * Pagella ironica condivisibile: meme della serata derivato solo da
 * medie/fantavoti rivelati a pagelle concluse. Nessun voto singolo.
 * Frase della serata deterministica: stessa partita -> stessa frase.
 */

export interface FunnyAward {
  key: 'mvp' | 'flop' | 'bomber' | 'muro' | 'fantasma';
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
  phrase: string;
  shareText: string;
  whatsappUrl: string;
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
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function award(
  key: FunnyAward['key'],
  emoji: string,
  title: string,
  row: PagelleShareRow,
  detail: string,
): FunnyAward {
  return {
    key,
    emoji,
    title,
    name: row.name,
    detail,
    avatarUrl: row.avatarUrl,
    initial: row.initial,
    color: row.color,
  };
}

export function buildFunnyPagelleModel(
  match: MatchRecord,
  players: readonly Player[],
): FunnyPagelleModel | null {
  const base = buildPagelleShareModel(match, players);
  if (!base || base.rows.length === 0) return null;
  const rows = base.rows; // già ordinate per fantavoto decrescente

  const awards: FunnyAward[] = [];
  const mvpRow = rows.find((row) => row.isMvp) ?? rows[0];
  awards.push(
    award(
      'mvp',
      '🏆',
      'MVP della serata',
      mvpRow,
      `FV ${formatFantavoto(mvpRow.fantavoto)} • voto ${mvpRow.vote?.toFixed(1) ?? '—'}${mvpRow.goals ? ` • ${mvpRow.goals} gol` : ''}`,
    ),
  );

  const flopRow = rows[rows.length - 1];
  if (rows.length > 1 && flopRow.playerId !== mvpRow.playerId) {
    awards.push(
      award(
        'flop',
        '🥄',
        'Cucchiaio di legno',
        flopRow,
        `FV ${formatFantavoto(flopRow.fantavoto)} • voto ${flopRow.vote?.toFixed(1) ?? '—'}${flopRow.ownGoals ? ` • ${flopRow.ownGoals} autogol` : ''}`,
      ),
    );
  }

  const bomber = [...rows].sort(
    (a, b) => b.goals - a.goals || (b.fantavoto ?? -1) - (a.fantavoto ?? -1),
  )[0];
  if (bomber.goals > 0) {
    awards.push(
      award('bomber', '⚽', 'Bomber', bomber, `${bomber.goals} gol in una sera`),
    );
  }

  const muro = rows.find((row) => row.isMuro) ??
    rows.find((row) => row.goalkeeperLine);
  if (muro) {
    awards.push(
      award(
        'muro',
        '🧱',
        muro.isMuro ? 'Il Muro' : 'Portiere',
        muro,
        muro.goalkeeperLine ?? `FV ${formatFantavoto(muro.fantavoto)}`,
      ),
    );
  }

  // Fantasma: ultimo per fantavoto senza gol, se diverso dal flop già premiato
  // oppure con autogol a carico.
  const ghost = [...rows]
    .reverse()
    .find((row) => row.goals === 0 && row.playerId !== mvpRow.playerId);
  if (ghost && (ghost.playerId !== flopRow.playerId || ghost.ownGoals > 0)) {
    awards.push(
      award(
        'fantasma',
        '👻',
        'Fantasma',
        ghost,
        ghost.ownGoals > 0
          ? `0 gol, ${ghost.ownGoals} autogol: presente, purtroppo`
          : '0 gol: visto in campo, poco sul tabellino',
      ),
    );
  }

  const phrase = PHRASES[hashSeed(`${match.id}-${match.isoDate}`) % PHRASES.length];
  const shareText = [
    '😂 Pagella ironica FlegreaMatch — Brotherhood',
    `${base.dateLine} • ${base.locationLine}`,
    base.scoreLine,
    '',
    ...awards.map((a) => `${a.emoji} ${a.title}: ${a.name} — ${a.detail}`),
    '',
    `“${phrase}”`,
  ].join('\n');
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(match.isoDate) ? match.isoDate : 'partita';

  return {
    title: 'PAGELLA IRONICA',
    subtitle: `FlegreaMatch • Brotherhood • ${match.mode}`,
    dateLine: base.dateLine,
    locationLine: base.locationLine,
    scoreLine: base.scoreLine,
    awards,
    phrase,
    shareText,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    fileName: `flegreamatch-pagella-ironica-${safeDate}.png`,
    width: 1080,
    height: 1350,
  };
}

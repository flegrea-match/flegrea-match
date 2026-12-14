/**
 * Tipi di dominio di Flegrea Match.
 *
 * Questo file non importa nulla da React, Firebase o dall'interfaccia:
 * è il vocabolario condiviso da schermate, servizi e database.
 * Se cambia una regola del gruppo, si cambia qui una volta sola.
 */

/** Ruoli preferiti selezionabili in onboarding/profilo (non vincolanti). */
export type Role = 'POR' | 'DIF' | 'EST' | 'CEN' | 'ATT';

/** Formati partita: sfida interna 5v5 oppure Brotherhood contro esterni 8v8. */
export type MatchMode = '5v5' | '8v8';

/** Risposta di presenza alla prossima partita. */
export type RsvpStatus = 'in' | 'maybe' | 'out';

/** Schermate a tutto schermo, fuori dalla navigazione a tab. */
export type ScreenMode = 'auth' | 'onboarding' | 'app' | 'voting' | 'createMatch';

/** Tab principali della bottom dock. */
export type AppTab = 'home' | 'matches' | 'stats' | 'profile';

/** Metrica di ordinamento della classifica. */
export type StatSortKey = 'mediaVoto' | 'gol' | 'presenze';

/** Singola partita nello storico di un giocatore, con il voto medio di giornata. */
export interface PlayerMatchHistory {
  matchId: string;
  /** Data ISO `YYYY-MM-DD`, usata dal filtro temporale delle classifiche. */
  isoDate: string;
  label: string;
  goals: number;
  /** Voto partita: media dei voti ricevuti dai compagni presenti (4.0–10.0). */
  matchVote: number;
}

/** Membro fisso del gruppo Brotherhood. Gli esterni temporanei non sono Player. */
export interface Player {
  id: string;
  name: string;
  nick: string;
  role: Role;
  /** Classi Tailwind del gradiente avatar, es. `from-emerald-400 to-teal-600`. */
  color: string;
  /** Percorso avatar preinstallato (es. `/avatars/messi.webp`) o foto caricata. */
  avatarUrl?: string;
  history: PlayerMatchHistory[];
}

/** Statistiche calcolate su un intervallo di date (vuoto = intero storico). */
export interface PlayerStats {
  presenze: number;
  gol: number;
  /** Media dei voti partita nell'intervallo. */
  mediaVoto: number;
  matches: PlayerMatchHistory[];
}

export interface RankedPlayer extends Player {
  stats: PlayerStats;
}

/** Prossima partita in programma mostrata in Home. */
export interface UpcomingMatch {
  mode: MatchMode;
  dateLabel: string;
  time: string;
  location: string;
  createdBy: string;
}

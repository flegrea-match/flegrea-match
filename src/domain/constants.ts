import type { Role } from './types.js';

/** Versione corrente dell'app, mostrata in piccolo nella TopBar. */
export const APP_VERSION = '1.1.0';
export const APP_VERSION_LABEL = 'Beta 1.1';

/** Admin dell'app: stessa email deve essere presente nelle regole Firestore. */
export const ADMIN_EMAIL = 'domenico.colandrea007@gmail.com';

/** Solo Antonio può aggiungere/modificare i video YouTube delle partite. */
export const VIDEO_EDITOR_EMAIL = 'antoniopalumb34@gmail.com';

/** Account tecnico invisibile: solo accesso/visione da non admin, mai giocatore. */
export const TEST_ACCOUNT_EMAIL = 'flegreamatch@gmail.com';
export const MAX_YOUTUBE_LINKS = 10;

/**
 * Numero WhatsApp di Gennaro, gestore del campo Innaro, in formato
 * internazionale con sole cifre. Se svuotato, il tasto di
 * prenotazione in Home non apre link rotti.
 */
export const GENNARO_WHATSAPP_NUMBER = '393391488964';

/** Nome del gruppo/spogliatoio. L'app si chiama Flegrea Match. */
export const GROUP_NAME = 'Brotherhood';

/** Ruoli selezionabili in onboarding e profilo. */
export const ROLES: readonly Role[] = ['POR', 'DIF', 'EST', 'CEN', 'ATT'];

/** Gradienti avatar disponibili per iniziale senza campione. */
export const AVATAR_GRADIENTS = [
  'from-emerald-400 to-teal-600',
  'from-sky-400 to-blue-600',
  'from-amber-400 to-orange-600',
  'from-rose-400 to-red-600',
  'from-purple-400 to-indigo-600',
] as const;

/** Limiti delle pagelle post-partita. */
export const VOTE_MIN = 4.0;
export const VOTE_MAX = 10.0;
export const VOTE_STEP = 0.5;

/** Esterni temporanei aggiungibili a una sfida interna 5v5. */
export const MAX_GUESTS_5V5 = 5;

/** Scadenza pagelle impostabile solo dall'admin, in ore intere. */
export const VOTING_DEADLINE_MIN_HOURS = 3;
export const VOTING_DEADLINE_MAX_HOURS = 12;

/** Voto base preimpostato e valore implicito dei voti mancanti a chiusura. */
export const DEFAULT_VOTE = 6;

/** Dopo 12 ore dal risultato, dichiarazioni gol mancanti = 0 automatico. */
export const GOAL_DECLARATION_WINDOW_MS = 12 * 60 * 60 * 1000;

/** Campo più usato: default creazione partita/sondaggio, attiva WhatsApp Gennaro. */
export const DEFAULT_MATCH_LOCATION = 'Innaro';
/** Suggerimenti secondari/discreti; tutti campi calcio a 5, testo libero. */
export const SECONDARY_MATCH_LOCATIONS = ['Zeus', 'Maracanà'] as const;
/** Campi noti di calcio a 5: selezionarli suggerisce formato 5v5. */
export const FIVE_A_SIDE_LOCATIONS = [DEFAULT_MATCH_LOCATION, ...SECONDARY_MATCH_LOCATIONS] as const;

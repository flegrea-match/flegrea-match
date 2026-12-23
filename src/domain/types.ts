/**
 * Tipi di dominio di Flegrea Match.
 *
 * Questo file non importa nulla da React, Firebase o dall'interfaccia:
 * è il vocabolario condiviso da schermate, servizi e database.
 */

export type Role = 'POR' | 'DIF' | 'EST' | 'CEN' | 'ATT';
export type MatchMode = '5v5' | '8v8';
/** Moduli selezionabili solo nelle partite reali 5v5. */
export type FiveFormation = '1-1-2-1' | '1-2-1' | '1-2-2' | '1-3-1' | '1-1-1-2';
/** Moduli selezionabili solo nelle partite reali 8v8. */
export type EightFormation = '1-3-2-2' | '1-3-3-1' | '1-2-3-2' | '1-3-1-3' | '1-2-4-1';
export type MatchFormation = FiveFormation | EightFormation;
export type MatchStatus = 'scheduled' | 'voting' | 'completed';
export type RsvpStatus = 'in' | 'maybe' | 'out';
export type ScreenMode = 'auth' | 'onboarding' | 'app' | 'admin' | 'matchDetail' | 'createMatch' | 'result' | 'simulator' | 'suspended';
export type AppTab = 'home' | 'matches' | 'stats' | 'profile';
export type StatSortKey = 'overall' | 'mediaVoto' | 'mediaFantavoto' | 'gol' | 'presenze';

export interface AuthUser {
  uid: string;
  email: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  groupId: string;
  jerseyNumber: number;
  favoriteRoles: Role[];
  avatarUrl: string;
  avatarGradient: string;
  isProfileCompleted: boolean;
  /** Blocco accesso impostato solo dall'admin; assente = attivo. */
  suspended?: boolean;
  /**
   * Portiere fisso Brotherhood designato solo dall'admin Domenico.
   * Possono essercene più di uno: ciascuno ha statistiche portiere,
   * dichiarazione parate/rigori e badge Muro visibili a tutti.
   */
  isFixedGoalkeeper?: boolean;
  /** Account tecnico FlegreaTester: visibile solo a sé/admin, mai giocatore. */
  isTestAccount?: boolean;
  /**
   * Ultimo accesso all'app (Firestore `lastSeenAt`), aggiornato dal
   * proprietario con throttle e mostrato nel Pannello admin.
   * Assente nei profili legacy: "Mai registrato".
   */
  lastSeenAtMs?: number;
}

export interface PlayerMatchHistory {
  matchId: string;
  isoDate: string;
  label: string;
  goals: number;
  ownGoals: number;
  /** Media dei voti ricevuti; null se la partita è chiusa senza pagelle. */
  matchVote: number | null;
  /** Fantavoto con bonus cappati; null senza media voto rivelata. */
  fantavoto: number | null;
}

/** Membro del gruppo, con storico derivato dalle partite completate. */
export interface Player extends UserProfile {
  id: string;
  nick: string;
  role: Role;
  color: string;
  history: PlayerMatchHistory[];
}

export interface GoalkeeperStats {
  appearancesAsGoalkeeper: number;
  cleanSheets: number;
  goalsConceded: number;
  goalsConcededPerMatch: number;
  saves: number;
  penaltySaves: number;
  muroCount: number;
}

export interface PlayerStats {
  presenze: number;
  gol: number;
  autogol: number;
  mediaVoto: number;
  /** Media fantavoto: base + gol cappati + MVP + parate clamorose portiere - autogol. */
  mediaFantavoto: number;
  /** MVP vinti nel periodo (pari merito = MVP condivisi). */
  mvpCount: number;
  /** Solo portieri fissi designati; null per gli altri membri. */
  goalkeeper: GoalkeeperStats | null;
  matches: PlayerMatchHistory[];
}

export interface RankedPlayer extends Player {
  stats: PlayerStats;
  /** Carta FIFA corrente (overall votato dai compagni o provvisorio da ruolo). */
  card: import('./playerCard.js').PlayerCard;
}

export interface MatchAttendance {
  in: string[];
  maybe: string[];
  out: string[];
}

export interface MatchScore {
  teamA: number;
  teamB: number;
}

/** Squadra nel risultato: 5v5 Bianchi/Neri, 8v8 Brotherhood/Esterni. */
export type TeamSide = 'teamA' | 'teamB';

export interface MatchRecord {
  id: string;
  groupId: string;
  mode: MatchMode;
  isoDate: string;
  dateLabel: string;
  time: string;
  location: string;
  /** Quota campo a persona; default 6€ per Innaro/Zeus/Maracanà. */
  pricePerPerson?: number;
  createdBy: string;
  createdByName: string;
  status: MatchStatus;
  attendance: MatchAttendance;
  /**
   * Convocati: primi confermati fino a capienza. playedPlayerIds è
   * chi ha effettivamente giocato, confermato al salvataggio risultato.
   * Assenti solo nelle vecchie partite: fallback selected/attendance.
   */
  playedPlayerIds?: string[];
  selectedPlayerIds?: string[];
  /**
   * Ruolo tattico scelto dal singolo membro per questa partita.
   * Assente nelle vecchie partite: fallback al primo ruolo favorito.
   */
  roleOverrides?: Record<string, Role>;
  /**
   * Slot grafico scelto dal singolo membro toccando uno slot libero
   * del campo (uid -> slotId, es. `black-att`). Assente nelle vecchie
   * partite: la lavagna assegna automaticamente gli slot rimasti.
   */
  slotOverrides?: Record<string, string>;
  /**
   * Slot scelto per ogni esterno temporaneo (`guest-1`..`guest-5` ->
   * slotId). Assente nelle vecchie partite: assegnazione deterministica.
   */
  guestSlotOverrides?: Record<string, string>;
  guestCount: number;
  /** Modulo Bianchi 5v5; assente nelle partite legacy = 1-1-2-1. */
  whiteFormation?: FiveFormation;
  /** Modulo Neri 5v5; assente nelle partite legacy = 1-1-2-1. */
  blackFormation?: FiveFormation;
  /** Modulo Brotherhood 8v8; assente nelle partite legacy = 1-3-2-2. */
  brotherhoodFormation?: EightFormation;
  /** Link YouTube canonici gestiti solo da Antonio; assenti nelle vecchie partite. */
  youtubeLinks?: string[];
  score: MatchScore;
  /**
   * true quando creatore/admin hanno segnato il risultato (score da
   * solo non basta: 0-0 è un risultato valido). Assente nelle vecchie
   * partite: voting/completed implicano risultato inserito.
   */
  resultEntered?: boolean;
  /** Istante primo inserimento risultato: avvia la finestra dichiarazioni 12h. */
  resultEnteredAtMs?: number;
  /**
   * Chi ha confermato esplicitamente gol/autogol (e parate se portiere).
   * Legacy: la chiave in goalsByUser vale già come dichiarazione.
   */
  goalDeclarationPlayerIds?: string[];
  /**
   * Gol dichiarati: chiave presente = dichiarazione fatta (anche 0),
   * chiave assente = giocante che deve ancora segnare i propri gol.
   */
  goalsByUser: Record<string, number>;
  /** Autogol dichiarati dai giocanti: contano per gli avversari, malus FV -0,50 ciascuno. */
  ownGoalsByUser?: Record<string, number>;
  /** Gol esterni temporanei 5v5 (guest-1..guest-5), assegnati da creatore/admin. */
  guestGoalsByGuest?: Record<string, number>;
  /** Autogol esterni temporanei 5v5, assegnati da creatore/admin: contano per gli avversari. */
  guestOwnGoalsByGuest?: Record<string, number>;
  /** Parate clamorose dei portieri fissi designati (chiave = uid, max due in porta). */
  savesByUser?: Record<string, number>;
  /** Rigori parati dei portieri fissi designati: statistica separata, nessun bonus fantavoto. */
  penaltySavesByUser?: Record<string, number>;
  /**
   * Squadra congelata all'inserimento risultato per giocanti ed
   * esterni temporanei: le somme gol seguono queste squadre.
   */
  teamAssignments?: Record<string, TeamSide>;
  /** Motivo visibile dello sblocco admin somme gol non quadrate. */
  goalsOverrideReason?: string;
  /** Medie rivelate a pagelle concluse/finalizzate automaticamente o da Admin avanzato. */
  finalMatchVotes: Record<string, number>;
  /** Scadenza pagelle scelta dall'admin (3-12 ore dall'apertura). */
  votingDeadlineAtMs?: number;
  /** Chi ha inviato le pagelle: progresso pubblico senza rivelare i voti. */
  votedPlayerIds?: string[];
  /**
   * Chi ha votato tutti gli altri giocanti. Ogni aggiunta è verificata
   * dalle rules sui documenti voto propri: quando l'insieme coincide
   * con i giocanti, l'ultimo invio chiude automaticamente le pagelle.
   */
  completeVoterIds?: string[];
  /**
   * Chiusura automatica a votazione completa: finalMatchVotes resta
   * vuoto nel documento e le medie sono derivate dai voti rivelati,
   * così l'ultimo votante non può inventare le medie.
   */
  votingAutoClosed?: boolean;
  /**
   * Solo client: pagelle scadute già concluse in derivata, ma documento
   * Firestore ancora voting finché il primo client persiste la chiusura.
   */
  votingFinalizationPending?: boolean;
  /** Versione eventi push: incrementata solo da modifiche notificabili. */
  notificationVersion?: number;
}

/** Nome storico mantenuto per compatibilità interna. */
export type UpcomingMatch = MatchRecord;

export interface CreateMatchInput {
  mode: MatchMode;
  isoDate: string;
  dateLabel: string;
  time: string;
  location: string;
  pricePerPerson?: number;
  createdBy: string;
  createdByName: string;
  /** Formazione iniziale scelta dal creatore; assente = solo creatore. */
  initialAttendanceIn?: string[];
  initialGuestCount?: number;
  initialSlotOverrides?: Record<string, string>;
  initialGuestSlotOverrides?: Record<string, string>;
  initialRoleOverrides?: Record<string, Role>;
  whiteFormation?: FiveFormation;
  blackFormation?: FiveFormation;
  brotherhoodFormation?: EightFormation;
}

export interface EditMatchInput {
  isoDate: string;
  time: string;
  location: string;
  pricePerPerson?: number;
}

export interface MatchResultInput {
  score: MatchScore;
  playedPlayerIds: string[];
  /** Squadre Bianchi/Neri (o Brotherhood) congelate al risultato. */
  teamAssignments: Record<string, TeamSide>;
  /** Gol esterni temporanei 5v5 assegnati da creatore/admin. */
  guestGoalsByGuest?: Record<string, number>;
  guestOwnGoalsByGuest?: Record<string, number>;
  /** Creatore/admin: correzione autogol di tutti i giocanti. */
  ownGoalsByUser?: Record<string, number>;
  /** Creatore/admin: correzione parate dei portieri fissi designati. */
  savesByUser?: Record<string, number>;
  /** Creatore/admin: correzione rigori parati dei portieri fissi designati. */
  penaltySavesByUser?: Record<string, number>;
  /**
   * Solo admin: gol corretti di tutti i giocanti. Se assente, le
   * dichiarazioni esistenti dei giocanti restano intatte.
   */
  goalsByUser?: Record<string, number>;
}

export interface MatchVote {
  voterUid: string;
  targetUid: string;
  vote: number;
}


export type PollStatus = 'open' | 'closed';
export type PollKind = 'schedule' | 'yesNo' | 'carpool';

export type RideRequestStatus = 'pending' | 'accepted' | 'rejected';
export type RideRequestMode = 'direct' | 'broadcast';
export type RideBroadcastResponse = 'accepted' | 'rejected';

/** Disponibilità auto in `polls/{pollId}/carDrivers/{uid}`. */
export interface CarDriver {
  uid: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

/** Richiesta passaggio in `polls/{pollId}/rideRequests/{passengerUid}`. */
export interface RideRequest {
  passengerUid: string;
  /** Autista diretto/scelto; stringa vuota per broadcast non ancora assegnata. */
  driverUid: string;
  status: RideRequestStatus;
  /** Assente nei documenti legacy = richiesta diretta. */
  mode?: RideRequestMode;
  /** Offerte/rifiuti alla richiesta broadcast: uid rispondente -> esito. */
  responses?: Record<string, RideBroadcastResponse>;
  /** Incrementata a ogni cambio scelta/stato: dedupe push mirate. */
  version: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface CarpoolState {
  drivers: CarDriver[];
  requests: RideRequest[];
}

export interface RideRequestChange {
  changed: boolean;
  version: number;
  driverUid: string;
  status: RideRequestStatus;
  mode?: RideRequestMode;
  responderUid?: string;
}

export interface PollOption {
  id: string;
  isoDate: string;
  time: string;
  location: string;
  /** Etichetta per sondaggi Sì/No o scelte semplici. */
  label?: string;
}

export interface MatchPoll {
  id: string;
  groupId: string;
  question: string;
  createdBy: string;
  createdByName: string;
  status: PollStatus;
  kind?: PollKind;
  linkedMatchId?: string;
  options: PollOption[];
  /** uid membro -> optionId scelto. Un solo voto, modificabile. */
  votes: Record<string, string>;
  createdAtMs?: number;
  updatedAtMs?: number;
  closedAtMs?: number;
  notificationVersion?: number;
}

export interface CreatePollInput {
  question: string;
  createdBy: string;
  createdByName: string;
  kind?: PollKind;
  linkedMatchId?: string;
  options: Array<Omit<PollOption, 'id'>>;
}

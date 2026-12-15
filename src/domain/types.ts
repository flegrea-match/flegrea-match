/**
 * Tipi di dominio di Flegrea Match.
 *
 * Questo file non importa nulla da React, Firebase o dall'interfaccia:
 * è il vocabolario condiviso da schermate, servizi e database.
 */

export type Role = 'POR' | 'DIF' | 'EST' | 'CEN' | 'ATT';
export type MatchMode = '5v5' | '8v8';
export type MatchStatus = 'scheduled' | 'voting' | 'completed';
export type RsvpStatus = 'in' | 'maybe' | 'out';
export type ScreenMode = 'auth' | 'onboarding' | 'app' | 'matchDetail' | 'createMatch' | 'result' | 'suspended';
export type AppTab = 'home' | 'matches' | 'stats' | 'profile';
export type StatSortKey = 'mediaVoto' | 'gol' | 'presenze';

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
}

export interface PlayerMatchHistory {
  matchId: string;
  isoDate: string;
  label: string;
  goals: number;
  /** Media dei voti ricevuti; null se la partita è chiusa senza pagelle. */
  matchVote: number | null;
}

/** Membro del gruppo, con storico derivato dalle partite completate. */
export interface Player extends UserProfile {
  id: string;
  nick: string;
  role: Role;
  color: string;
  history: PlayerMatchHistory[];
}

export interface PlayerStats {
  presenze: number;
  gol: number;
  mediaVoto: number;
  /** MVP vinti nel periodo (pari merito = MVP condivisi). */
  mvpCount: number;
  matches: PlayerMatchHistory[];
}

export interface RankedPlayer extends Player {
  stats: PlayerStats;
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
  /** Link YouTube canonici gestiti solo da Antonio; assenti nelle vecchie partite. */
  youtubeLinks?: string[];
  score: MatchScore;
  goalsByUser: Record<string, number>;
  /** Medie rivelate solo a pagelle chiuse/finalizzate dall'admin. */
  finalMatchVotes: Record<string, number>;
  /** Scadenza pagelle scelta dall'admin (3-12 ore dall'apertura). */
  votingDeadlineAtMs?: number;
  /** Chi ha inviato le pagelle: progresso pubblico senza rivelare i voti. */
  votedPlayerIds?: string[];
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
}

export interface EditMatchInput {
  isoDate: string;
  time: string;
  location: string;
  pricePerPerson?: number;
}

export interface MatchResultInput {
  score: MatchScore;
  goalsByUser: Record<string, number>;
  playedPlayerIds: string[];
  /** Ore di apertura pagelle scelte dall'admin: intero 3-12. */
  votingDurationHours: number;
}

export interface MatchVote {
  voterUid: string;
  targetUid: string;
  vote: number;
}


export type PollStatus = 'open' | 'closed';
export type PollKind = 'schedule' | 'yesNo' | 'carpool';

export type RideRequestStatus = 'pending' | 'accepted' | 'rejected';

/** Disponibilità auto in `polls/{pollId}/carDrivers/{uid}`. */
export interface CarDriver {
  uid: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

/** Richiesta passaggio in `polls/{pollId}/rideRequests/{passengerUid}`. */
export interface RideRequest {
  passengerUid: string;
  driverUid: string;
  status: RideRequestStatus;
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

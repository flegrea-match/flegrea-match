import type {
  AuthUser,
  CreateMatchInput,
  EditMatchInput,
  MatchMode,
  MatchRecord,
  MatchResultInput,
  MatchVote,
  CarpoolState,
  CreatePollInput,
  MatchPoll,
  Player,
  RideRequestChange,
  RsvpStatus,
  UserProfile,
} from '../../domain/types';
import type { AdminMatchCorrectionInput, AdminProfilePatch } from '../../domain/admin';
import type { AvatarClaim } from '../../domain/avatars';
import type { PushEventInput, PushStatus } from '../../domain/push';

/**
 * Porte verso l'esterno. Stato e feature dipendono solo da queste
 * interfacce; Firebase resta confinato nel suo adapter.
 */

export type Unsubscribe = () => void;

export interface AuthRepository {
  observeAuth(onChange: (user: AuthUser | null) => void, onError: (error: Error) => void): Unsubscribe;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
}

export type EnsureAvatarClaimResult =
  | 'claimed'
  | 'already-mine'
  | 'occupied-by-other'
  | 'not-preset';

export interface ProfileRepository {
  observeProfile(
    uid: string,
    onChange: (profile: UserProfile | null) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Occupazioni avatar campione in tempo reale (`avatarClaims`). */
  observeAvatarClaims(
    onChange: (claims: AvatarClaim[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /**
   * Salva il profilo e, nella stessa transazione Firestore, reclama il
   * nuovo preset / rilascia il precedente. Se il preset è occupato da
   * un altro membro, lancia un errore e non salva nulla.
   */
  saveProfile(profile: UserProfile): Promise<void>;
  /**
   * Migrazione profili esistenti: se il profilo completo usa già un
   * preset senza claim, lo reclama per il proprietario senza rubarlo
   * se appartiene a un altro.
   */
  ensureAvatarClaim(profile: UserProfile): Promise<EnsureAvatarClaimResult>;
  /** Solo admin: tutti i profili, inclusi incompleti e sospesi. */
  observeAllProfiles(
    onChange: (profiles: UserProfile[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Solo admin: modifica nome/numero/ruoli di un membro. */
  adminUpdateProfile(uid: string, patch: AdminProfilePatch): Promise<void>;
  /** Solo admin: libera avatar campione (claim + profilo in transazione). */
  adminFreeAvatar(uid: string): Promise<void>;
  /** Solo admin: sospende/riattiva accesso app (non sé stesso). */
  adminSetSuspended(uid: string, suspended: boolean): Promise<void>;
  /** Solo admin Domenico: attiva/disattiva un portiere fisso senza toccare gli altri. */
  adminSetFixedGoalkeeper(uid: string, enabled: boolean): Promise<void>;
}

export interface PlayerRepository {
  observeGroupPlayers(
    groupId: string,
    onChange: (players: Player[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
}

export interface MatchRepository {
  observeGroupMatches(
    groupId: string,
    onChange: (matches: MatchRecord[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  observeMatchVotes(
    matchId: string,
    onChange: (votes: MatchVote[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  createMatch(groupId: string, match: CreateMatchInput): Promise<string>;
  setRsvp(matchId: string, playerId: string, status: RsvpStatus): Promise<void>;
  /** Solo creatore/admin. Riducendo gli esterni rimuove i loro slot extra. */
  setGuestCount(matchId: string, guestCount: number): Promise<void>;
  /**
   * Sposta un giocatore registrato in uno slot libero, in transazione.
   * Tutti i membri: qualsiasi convocato, solo slot liberi.
   */
  setMatchSlot(matchId: string, playerId: string, slotId: string): Promise<void>;
  /** Sposta un esterno stabile (guest-1..guest-5); tutti i membri, slot liberi. */
  setGuestSlot(matchId: string, guestId: string, slotId: string): Promise<void>;
  /** Modifica giorno/orario/campo; creatore non su conclusa, admin sempre. */
  updateMatchDetails(matchId: string, input: EditMatchInput): Promise<void>;
  /** Elimina partita e voti collegati; solo admin. */
  deleteMatch(matchId: string): Promise<void>;
  /** Solo Antonio può salvare i link YouTube della partita. */
  setYoutubeLinks(matchId: string, links: string[]): Promise<void>;
  /**
   * Creatore o admin: segna/modifica risultato, giocanti, squadre e
   * gol esterni. Non apre le pagelle. Solo admin può includere la
   * correzione gol di tutti (`goalsByUser`); autogol li correggono creatore/admin.
   */
  saveResult(matchId: string, result: MatchResultInput): Promise<void>;
  /**
   * Giocante: dichiara/modifica solo i propri gol e autogol prima
   * delle pagelle. Se è un portiere fisso designato e ha giocato POR, dichiara
   * anche parate clamorose e rigori parati propri.
   */
  submitOwnGoals(
    matchId: string,
    playerId: string,
    goals: number,
    ownGoals: number,
    goalkeeper?: { saves: number; penaltySaves: number },
  ): Promise<void>;
  /** Solo admin: corregge gol/autogol di tutti, esterni e dati portieri fissi. */
  adminCorrectGoals(
    matchId: string,
    goalsByUser: Record<string, number>,
    guestGoalsByGuest: Record<string, number>,
    ownGoalsByUser: Record<string, number>,
    guestOwnGoalsByGuest: Record<string, number>,
    goalkeeper?: {
      savesByUser: Record<string, number>;
      penaltySavesByUser: Record<string, number>;
    },
  ): Promise<void>;
  /** Creatore/admin: corregge solo gli autogol di tutti i giocanti. */
  correctOwnGoals(
    matchId: string,
    ownGoalsByUser: Record<string, number>,
    guestOwnGoalsByGuest: Record<string, number>,
  ): Promise<void>;
  /**
   * Solo admin: apre pagelle 3-12 ore solo se risultato presente,
   * dichiarazioni complete e somme gol per squadra esatte.
   */
  openVoting(
    matchId: string,
    votingDurationHours: number,
    goalsOverrideReason?: string,
  ): Promise<void>;
  /** Solo admin: forfait/assenza o rientro, con promozione lista attesa. */
  adminSetAttendance(matchId: string, playerId: string, status: RsvpStatus): Promise<void>;
  /** Solo admin: proroga scadenza pagelle di 1-12 ore (tetto 24h da ora). */
  adminExtendVoting(matchId: string, extraHours: number): Promise<void>;
  /** Solo admin: azzera solo i voti dati da un giocatore. */
  adminDeleteVoterVotes(matchId: string, voterUid: string): Promise<void>;
  /**
   * Invia/modifica i propri voti in transazione. Se con questo invio
   * tutti i giocanti hanno votato tutti gli altri, chiude e rivela
   * automaticamente le pagelle (autoClosed=true, una sola volta).
   */
  submitVotes(
    matchId: string,
    voterId: string,
    votes: Record<string, number>,
  ): Promise<{ autoClosed: boolean }>;
  /** Solo admin: chiude/finalizza pagelle e rivela medie/MVP. */
  closeVoting(matchId: string): Promise<void>;
  /** Solo admin: cambio formato sicuro solo su partita programmata non terminata. */
  adminUpdateMatchFormat(matchId: string, mode: MatchMode): Promise<void>;
  /** Solo admin: correzione presenze/giocanti/gol/risultato. */
  adminCorrectMatch(matchId: string, input: AdminMatchCorrectionInput): Promise<void>;
  /** Solo admin: riapre pagelle concluse con nuova scadenza 3-12 ore. */
  adminReopenVoting(matchId: string, votingDurationHours: number): Promise<void>;
  /** Solo admin: azzera voti e riapre pagelle con scadenza 3-12 ore. */
  adminResetVotes(matchId: string, votingDurationHours: number): Promise<void>;
}

export interface PollRepository {
  observeGroupPolls(
    groupId: string,
    onChange: (polls: MatchPoll[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Membro attivo: creazione/ricreazione sondaggio a proprio nome. */
  createPoll(groupId: string, poll: CreatePollInput): Promise<string>;
  /** Voto/modifica voto solo per il proprio uid, sondaggio aperto. */
  votePoll(pollId: string, uid: string, optionId: string): Promise<void>;
  /** Creatore o admin; true solo se chiuso ora (per push dedupe). */
  closePoll(pollId: string): Promise<boolean>;
  /** Creatore o admin. */
  deletePoll(pollId: string): Promise<void>;
  /** Autisti e richieste passaggio di un sondaggio auto, realtime. */
  observeCarpool(
    pollId: string,
    onChange: (state: CarpoolState) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Dichiara/rimuove disponibilità a prendere la macchina. Admin può gestire altri. */
  setCarDriver(pollId: string, uid: string, available: boolean): Promise<void>;
  /** Richiede/cambia autista; restituisce versione per push dedupe. */
  requestRide(
    pollId: string,
    passengerUid: string,
    driverUid: string,
  ): Promise<RideRequestChange>;
  /** Passeggero annulla la propria richiesta; admin può annullare qualsiasi richiesta. */
  cancelRideRequest(pollId: string, passengerUid: string): Promise<void>;
  /** Autista accetta/rifiuta e può cambiare risposta; admin può gestire tutto. */
  respondRideRequest(
    pollId: string,
    passengerUid: string,
    accepted: boolean,
  ): Promise<RideRequestChange>;
  /** Richiesta passaggio a tutti i convocati della prossima partita. */
  requestRideBroadcast(
    pollId: string,
    passengerUid: string,
  ): Promise<RideRequestChange>;
  /** Un altro giocatore si offre (accepted) o rifiuta la broadcast. */
  respondRideBroadcast(
    pollId: string,
    passengerUid: string,
    accepted: boolean,
  ): Promise<RideRequestChange>;
  /** Il passeggero conferma uno tra chi si è offerto: broadcast chiusa. */
  chooseBroadcastDriver(
    pollId: string,
    passengerUid: string,
    driverUid: string,
  ): Promise<RideRequestChange>;
}

export interface PushNotifyResult {
  sent: number;
  failed: number;
  expired: number;
  alreadySent: boolean;
}

export interface PushRepository {
  getStatus(uid?: string): Promise<PushStatus>;
  enable(uid: string): Promise<PushStatus>;
  disable(uid: string): Promise<PushStatus>;
  sendTest(): Promise<void>;
  notify(event: PushEventInput): Promise<PushNotifyResult>;
}

export interface Repositories {
  auth: AuthRepository;
  profiles: ProfileRepository;
  players: PlayerRepository;
  matches: MatchRepository;
  polls: PollRepository;
  push: PushRepository;
}

import type {
  AuthUser,
  CreateMatchInput,
  EditMatchInput,
  MatchFormation,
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
import type { FlegreaMatchBackup } from '../../domain/backup';
import type { AvatarClaim } from '../../domain/avatars';
import type { PushEventInput, PushStatus } from '../../domain/push';
import type { BalancedTeamsProposal } from '../../domain/balancedTeams';
import type { PitchTeam } from '../../domain/matchRoles';
import type { CardRating, CardRatingKind, CardRatingStars, CardRatingValues } from '../../domain/playerCard';
import type { AwardChoices, MatchAwardVote } from '../../domain/awardVotes';
import type { StoredSimulationResult } from '../../domain/simulationStats';
import type { SimulationRoom } from '../../domain/simulationRooms';
import type { SimulationTournament } from '../../domain/simulationTournaments';
import type { InteractiveChoiceId, SimulatorPlayer } from '../../domain/matchSimulator';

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

export interface AdminDeleteMemberSummary {
  avatarClaims: number;
  cardRatings: number;
  pushSubscriptions: number;
  futureMatches: number;
  openPolls: number;
  carpoolDocuments: number;
  simulationResults: number;
  simulationRooms: number;
  simulationTournaments: number;
}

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
  /**
   * Proprietario: registra l'ultimo accesso nel proprio profilo.
   * Il throttle è deciso dallo stato app; qui si scrive solo
   * `lastSeenAt` con timestamp server.
   */
  recordLastSeen(uid: string): Promise<void>;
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
  /**
   * Solo admin, mai sé stesso/admin: elimina profilo e riferimenti
   * attivi/futuri. Partite/pagelle storiche restano intatte; account
   * Firebase Auth va eliminato separatamente in Console.
   */
  adminDeleteMember(uid: string): Promise<AdminDeleteMemberSummary>;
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
  /** Premi divertenti: propri voti a pagelle aperte, tutti a concluse. */
  observeMatchAwardVotes(
    matchId: string,
    revealResults: boolean,
    onChange: (votes: MatchAwardVote[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Giocante: salva/modifica premi opzionali, senza autovoto. */
  submitAwardVotes(matchId: string, voterId: string, choices: AwardChoices): Promise<void>;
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
  /**
   * Applica in transazione la proposta squadre equilibrate 5v5:
   * scrive slotOverrides/guestSlotOverrides/roleOverrides esistenti.
   * Tutti i membri prima della fine partita; dopo solo admin.
   */
  applyBalancedTeams(matchId: string, proposal: BalancedTeamsProposal): Promise<void>;
  /**
   * Creatore o admin: cambia il modulo di una squadra reale
   * (Bianchi/Neri separati nel 5v5, Brotherhood nell'8v8), conservando
   * gli occupanti nella stessa squadra con remapping degli slot.
   */
  setMatchFormation(matchId: string, team: PitchTeam, formation: MatchFormation): Promise<void>;
  /** Modifica giorno/orario/campo; creatore non su conclusa, admin sempre. */
  updateMatchDetails(matchId: string, input: EditMatchInput): Promise<void>;
  /** Elimina partita e voti collegati; solo admin. */
  deleteMatch(matchId: string): Promise<void>;
  /** Solo Antonio può salvare i link YouTube della partita. */
  setYoutubeLinks(matchId: string, links: string[]): Promise<void>;
  /**
   * Creatore o admin: segna/modifica risultato, giocanti, squadre e
   * gol esterni espliciti, senza azzerare dichiarazioni altrui.
   * Imposta `resultEnteredAt` solo la prima volta (legacy: al risalvataggio).
   * Non apre le pagelle. Solo admin può includere la correzione gol di tutti.
   */
  saveResult(
    matchId: string,
    result: MatchResultInput,
  ): Promise<{ tabellinoReady: boolean; resultEnteredNow: boolean }>;
  /**
   * Giocante: conferma esplicitamente solo propri gol/autogol anche 0
   * prima delle pagelle; dopo 12h dal risultato i mancanti valgono 0
   * automatico. Portiere fisso designato conferma anche parate/rigori.
   */
  submitOwnGoals(
    matchId: string,
    playerId: string,
    goals: number,
    ownGoals: number,
    goalkeeper?: { saves: number; penaltySaves: number },
  ): Promise<{ tabellinoReady: boolean }>;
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
   * Solo admin: apre pagelle 3-12 ore se tabellino pronto (dichiarazioni
   * complete oppure mancanti a 0 automatico dopo 12h, nessun eccesso)
   * o con sblocco somme motivato.
   */
  openVoting(
    matchId: string,
    votingDurationHours: number,
    goalsOverrideReason?: string,
  ): Promise<void>;
  /** Solo admin: forfait/assenza o rientro, con promozione lista attesa. */
  adminSetAttendance(matchId: string, playerId: string, status: RsvpStatus | 'none'): Promise<void>;
  /** Solo admin avanzato: proroga prima della scadenza (tetto 24h da ora). */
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
  /** Solo admin avanzato: chiude prima della scadenza; mancanti = 6 implicito. */
  closeVoting(matchId: string): Promise<void>;
  /**
   * Primo client che apre dopo scadenza: persiste finalizzazione
   * automatica (voti mancanti = 6). true solo se ha chiuso ora.
   */
  finalizeExpiredVoting(matchId: string): Promise<boolean>;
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

export interface SimulationRepository {
  /** Risultati simulati del gruppo, separati dalle partite reali. */
  observeGroupSimulationResults(
    groupId: string,
    onChange: (results: StoredSimulationResult[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /**
   * Salva una simulazione completata una sola volta: id documento
   * deterministico creatorUid_runId, rigioca con nuovo runId conta.
   * Ritorna false se già salvata.
   */
  saveSimulationResult(
    result: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>,
  ): Promise<boolean>;
  /** Solo admin: cancella tutti i risultati simulatore del gruppo. */
  resetSimulationStats(groupId: string): Promise<number>;
  /** Stanze online aperte/in corso/finite del gruppo, realtime. */
  observeGroupSimulationRooms(
    groupId: string,
    onChange: (rooms: SimulationRoom[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Crea stanza aperta; una sola stanza attiva per utente. */
  createSimulationRoom(input: {
    groupId: string;
    hostUid: string;
    poolPlayers: SimulatorPlayer[];
  }): Promise<string>;
  /** Entra in una stanza aperta; transazione anti-doppio join. */
  joinSimulationRoom(roomId: string, uid: string): Promise<void>;
  setSimulationRoomReady(roomId: string, uid: string, ready: boolean): Promise<void>;
  /** Scelta manuale del giocatore di turno; transazione anti-doppio pick. */
  pickSimulationRoomPlayer(roomId: string, uid: string, playerId: string): Promise<void>;
  /** A deadline scaduta qualsiasi partecipante fa scattare l'auto-pick. */
  autoPickSimulationRoomPlayer(roomId: string, uid: string): Promise<boolean>;
  /** Chiudi/esci/abbandona secondo stato e ruolo nella stanza. */
  leaveSimulationRoom(roomId: string, uid: string): Promise<void>;
  /** Chiude una stanza open/ready scaduta e libera i partecipanti. */
  expireSimulationRoom(roomId: string, uid: string): Promise<boolean>;
  /** Avversario offline da oltre 2 minuti in draft/live: chiudi per abbandono. */
  claimDisconnectedSimulationRoom(roomId: string, uid: string): Promise<void>;
  heartbeatSimulationRoom(roomId: string, uid: string): Promise<void>;
  /** Scelta momento chiave propria squadra; auto solo dopo scadenza. */
  submitSimulationRoomDecision(
    roomId: string,
    uid: string,
    input: { momentId: string; choiceId: InteractiveChoiceId; playerId?: string; auto?: boolean },
  ): Promise<boolean>;
  /** Rigore spareggio torneo: tiratore e portiere scelgono insieme; auto dopo 30 secondi. */
  submitPenaltyShootoutDecision(
    roomId: string,
    uid: string,
    input: {
      choiceId: InteractiveChoiceId;
      playerId?: string;
      auto?: boolean;
      role?: 'shooter' | 'keeper';
    },
  ): Promise<boolean>;
  /**
   * Fine live sincronizzata: registra il risultato online una sola
   * volta (id room_<roomId>_<round>) e chiude la stanza in transazione.
   */
  finalizeSimulationRoom(
    roomId: string,
    uid: string,
    result: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>,
  ): Promise<boolean>;
  /** Rivincita: entrambi pronti = nuovo round/draft nella stessa stanza. */
  requestSimulationRoomRematch(roomId: string, uid: string): Promise<void>;
  /** Tornei online da 8 del gruppo: lobby, tabellone e storico, realtime. */
  observeGroupSimulationTournaments(
    groupId: string,
    onChange: (tournaments: SimulationTournament[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  /** Crea lobby torneo; solo carte complete e una partecipazione attiva. */
  createSimulationTournament(input: {
    groupId: string;
    hostUid: string;
    poolPlayers: SimulatorPlayer[];
  }): Promise<string>;
  joinSimulationTournament(tournamentId: string, uid: string): Promise<void>;
  /** Lobby: esci. Torneo attivo: ritiro con passaggio dell'avversario. */
  leaveSimulationTournament(tournamentId: string, uid: string): Promise<void>;
  /** Solo host con 8 partecipanti: sorteggio e tabellone quarti. */
  startSimulationTournament(tournamentId: string, uid: string): Promise<void>;
  /**
   * Apre/rientra nella stanza online della propria sfida torneo.
   * Stanza scaduta prima del draft: viene riaperta senza bloccare.
   */
  openSimulationTournamentMatch(
    tournamentId: string,
    matchId: string,
    uid: string,
  ): Promise<string>;
  /** Avanza vincitore/campione da stanza finita o abbandonata; idempotente. */
  syncSimulationTournamentMatch(
    tournamentId: string,
    matchId: string,
    uid: string,
  ): Promise<boolean>;
  /** Lobby scaduta o torneo attivo oltre il limite: chiudi e libera tutti. */
  expireSimulationTournament(tournamentId: string, uid: string): Promise<boolean>;
}

export interface BackupRepository {
  /**
   * Solo admin: esporta i documenti grezzi del gruppo, incluse le
   * sottocollezioni voti/premi divertenti (solo pagelle concluse/scadute), autisti e
   * richieste passaggio. Vedi domain/backup.ts per le esclusioni.
   */
  exportGroupBackup(groupId: string): Promise<FlegreaMatchBackup>;
}

export interface CardRatingRepository {
  observeGroupCardRatings(groupId: string, onChange: (ratings: CardRating[]) => void, onError: (error: Error) => void): Unsubscribe;
  /** Crea/modifica solo la propria valutazione verso un altro membro. */
  saveCardRating(input: { groupId: string; voterUid: string; targetUid: string; kind: CardRatingKind; values: CardRatingValues; stars: CardRatingStars; isExisting?: boolean }): Promise<void>;
  deleteOwnCardRating(voterUid: string, targetUid: string): Promise<void>;
  /** Solo admin: azzera valutazioni ricevute o date. */
  adminResetCardRatings(filter: { targetUid?: string; voterUid?: string }): Promise<number>;
}

export interface Repositories {
  auth: AuthRepository;
  profiles: ProfileRepository;
  players: PlayerRepository;
  matches: MatchRepository;
  polls: PollRepository;
  cardRatings: CardRatingRepository;
  simulations: SimulationRepository;
  backup: BackupRepository;
  push: PushRepository;
}

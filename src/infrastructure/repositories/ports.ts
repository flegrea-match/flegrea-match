import type {
  AuthUser,
  CreateMatchInput,
  EditMatchInput,
  MatchRecord,
  MatchResultInput,
  MatchVote,
  Player,
  RsvpStatus,
  UserProfile,
} from '../../domain/types';
import type { AvatarClaim } from '../../domain/avatars';
import type { PushNotificationType, PushStatus } from '../../domain/push';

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
   * Utente normale: solo sé stesso. Admin: qualsiasi convocato.
   */
  setMatchSlot(matchId: string, playerId: string, slotId: string): Promise<void>;
  /** Sposta un esterno stabile (guest-1..guest-5); solo creatore/admin. */
  setGuestSlot(matchId: string, guestId: string, slotId: string): Promise<void>;
  /** Modifica giorno/orario/campo; creatore non su conclusa, admin sempre. */
  updateMatchDetails(matchId: string, input: EditMatchInput): Promise<void>;
  /** Elimina partita e voti collegati; solo admin. */
  deleteMatch(matchId: string): Promise<void>;
  /** Solo Antonio può salvare i link YouTube della partita. */
  setYoutubeLinks(matchId: string, links: string[]): Promise<void>;
  saveResult(matchId: string, result: MatchResultInput): Promise<void>;
  submitVotes(matchId: string, voterId: string, votes: Record<string, number>): Promise<void>;
  closeVoting(matchId: string): Promise<void>;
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
  notify(type: PushNotificationType, matchId: string): Promise<PushNotifyResult>;
}

export interface Repositories {
  auth: AuthRepository;
  profiles: ProfileRepository;
  players: PlayerRepository;
  matches: MatchRepository;
  push: PushRepository;
}

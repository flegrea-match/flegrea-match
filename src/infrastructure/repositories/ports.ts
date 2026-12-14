import type {
  AuthUser,
  CreateMatchInput,
  MatchRecord,
  MatchResultInput,
  MatchVote,
  Player,
  Role,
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
  setGuestCount(matchId: string, guestCount: number): Promise<void>;
  /** Cambia solo il ruolo tattico del proprietario in questa partita. */
  setMatchRole(matchId: string, playerId: string, role: Role): Promise<void>;
  /**
   * Sposta il proprietario in uno slot libero del campo, in transazione:
   * se un altro membro ha appena preso lo stesso slot, lancia errore.
   */
  setMatchSlot(matchId: string, playerId: string, slotId: string): Promise<void>;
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

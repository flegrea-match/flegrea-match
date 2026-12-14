import type {
  AuthUser,
  CreateMatchInput,
  MatchRecord,
  MatchResultInput,
  MatchVote,
  Player,
  RsvpStatus,
  UserProfile,
} from '../../domain/types';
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

export interface ProfileRepository {
  observeProfile(
    uid: string,
    onChange: (profile: UserProfile | null) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  saveProfile(profile: UserProfile): Promise<void>;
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

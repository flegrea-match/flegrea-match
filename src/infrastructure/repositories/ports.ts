import type { MatchMode, Player, RsvpStatus, UpcomingMatch } from '../../domain/types';

/**
 * Porte (interfacce) verso l'esterno.
 *
 * Le schermate e lo stato dell'app dipendono solo da queste interfacce,
 * mai da Firebase direttamente. Oggi l'implementazione è mock
 * (mockRepositories.ts); quando il progetto Firebase sarà pronto si
 * aggiungerà un adapter Firestore che implementa le stesse porte,
 * senza toccare le feature.
 */

export interface AuthRepository {
  /** Solo login: le credenziali le crea l'admin in Firebase Auth. */
  signIn(email: string, password: string): Promise<{ uid: string; isFirstLogin: boolean }>;
  signOut(): Promise<void>;
}

export interface PlayerRepository {
  listGroupPlayers(groupId: string): Promise<Player[]>;
}

export interface MatchRepository {
  getUpcomingMatch(groupId: string): Promise<UpcomingMatch | null>;
  createMatch(groupId: string, match: UpcomingMatch & { mode: MatchMode }): Promise<void>;
  setRsvp(matchId: string, playerId: string, status: RsvpStatus): Promise<void>;
  setGuestCount(matchId: string, guestCount: number): Promise<void>;
}

export interface VoteRepository {
  /** Un voto per coppia votante/votato, da 4.0 a 10.0 con step 0.5. */
  submitVotes(matchId: string, voterId: string, votes: Record<string, number>): Promise<void>;
}

export interface Repositories {
  auth: AuthRepository;
  players: PlayerRepository;
  matches: MatchRepository;
  votes: VoteRepository;
}

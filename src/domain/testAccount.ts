import { TEST_ACCOUNT_EMAIL } from './constants.js';
import type { Player, UserProfile } from './types.js';

/**
 * Account tecnico FlegreaTester: esiste solo per accedere e vedere
 * l'app da non admin. Non è un giocatore Brotherhood: niente carte,
 * partite, classifiche, sondaggi/passaggi, pagelle/premi o simulatore.
 * Resta visibile nel proprio Profilo e nel Pannello admin/Ultimi accessi.
 *
 * Il profilo esistente viene riconosciuto dall'email anche senza
 * migrazione manuale; al prossimo salvataggio profilo viene scritto
 * anche `isTestAccount: true`.
 */
export function isTestAccountEmail(email: string | null | undefined): boolean {
  return email?.trim().toLowerCase() === TEST_ACCOUNT_EMAIL;
}

export type TestAccountProfileLike = Pick<UserProfile, 'email' | 'isTestAccount'>;

export function isTestAccountProfile(
  profile: TestAccountProfileLike | null | undefined,
): boolean {
  return Boolean(profile && (profile.isTestAccount === true || isTestAccountEmail(profile.email)));
}

export type PlayableMemberLike = Pick<
  UserProfile,
  'email' | 'isTestAccount' | 'isProfileCompleted' | 'suspended'
>;

/** Membro reale selezionabile/valutabile: attivo e non account test. */
export function isPlayableMember(profile: PlayableMemberLike | null | undefined): boolean {
  return Boolean(
    profile &&
      profile.isProfileCompleted &&
      !profile.suspended &&
      !isTestAccountProfile(profile),
  );
}

export function playablePlayers<T extends Player>(players: readonly T[]): T[] {
  return players.filter((player) => isPlayableMember(player));
}

export function testAccountUids(
  profiles: readonly Pick<UserProfile, 'uid' | 'email' | 'isTestAccount'>[],
): Set<string> {
  return new Set(
    profiles.filter((profile) => isTestAccountProfile(profile)).map((profile) => profile.uid),
  );
}

export const TEST_ACCOUNT_READ_ONLY_MESSAGE =
  'Account test in sola lettura: puoi navigare e vedere i dati, ma non partecipare o modificare partite, carte, sondaggi e simulatore.';

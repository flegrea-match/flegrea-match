import { ROLES } from './constants.js';
import type { MatchRecord, Player, Role } from './types.js';

/**
 * Ruolo tattico nella singola partita.
 *
 * `favoriteRoles` resta il profilo generale del membro; `roleOverrides`
 * sulla partita permette a ciascun confermato di scegliere dove giocare
 * quella sera senza modificare il profilo. Chi non ha override usa il
 * primo ruolo favorito.
 */

export const ROLE_ORDER: Record<Role, number> = {
  POR: 0,
  DIF: 1,
  EST: 2,
  CEN: 3,
  ATT: 4,
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function getEffectiveMatchRole(
  match: Pick<MatchRecord, 'roleOverrides'>,
  player: Pick<Player, 'id' | 'favoriteRoles' | 'role'>,
): Role {
  const override = match.roleOverrides?.[player.id];
  if (isRole(override)) return override;
  return player.favoriteRoles[0] ?? player.role ?? 'CEN';
}

export function sortPlayersByMatchRole(
  match: Pick<MatchRecord, 'roleOverrides'>,
  players: Player[],
): Player[] {
  return [...players].sort(
    (a, b) =>
      ROLE_ORDER[getEffectiveMatchRole(match, a)] -
        ROLE_ORDER[getEffectiveMatchRole(match, b)] ||
      a.name.localeCompare(b.name, 'it'),
  );
}

export interface FormationPlayerSlot {
  player: Player;
  /** Posizione prevista dalla lavagna (es. POR, DC, ES, ATT). */
  slotRole: string;
  /** Ruolo scelto dal giocatore per questa partita. */
  effectiveRole: Role;
}

/**
 * Assegna i convocati già ordinati per ruolo effettivo agli slot della
 * lavagna. Gli slot restanti sono gestiti dalla UI come esterni/liberi.
 */
export function assignFormationPlayers(
  match: Pick<MatchRecord, 'roleOverrides'>,
  players: Player[],
  slotRoles: string[],
): FormationPlayerSlot[] {
  return sortPlayersByMatchRole(match, players)
    .slice(0, slotRoles.length)
    .map((player, index) => ({
      player,
      slotRole: slotRoles[index],
      effectiveRole: getEffectiveMatchRole(match, player),
    }));
}

/** Nuova mappa override cambiando solo la chiave del proprietario. */
export function nextRoleOverrides(
  current: MatchRecord['roleOverrides'],
  playerId: string,
  role: Role,
): Record<string, Role> {
  return { ...(current ?? {}), [playerId]: role };
}

/**
 * Solo il gettone del membro corrente, convocato e in campo in una
 * partita programmata, apre la modifica ruolo dalla lavagna.
 */
export function canEditOwnPitchRole(
  match: Pick<MatchRecord, 'status'>,
  selectedPlayerIds: readonly string[],
  slotPlayerId: string,
  currentUserId: string | null | undefined,
): boolean {
  return (
    match.status === 'scheduled' &&
    Boolean(currentUserId) &&
    slotPlayerId === currentUserId &&
    selectedPlayerIds.includes(slotPlayerId)
  );
}

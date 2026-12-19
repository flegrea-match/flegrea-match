import {
  ROLE_ORDER,
  formationForTeam,
  getPitchSlots,
  guestIdForIndex,
  type MatchFormationSource,
} from './matchRoles.js';
import type { Role } from './types.js';

/**
 * Squadre equilibrate automatiche 5v5, algoritmo deterministico.
 *
 * Occupanti = convocati Brotherhood + esterni temporanei (forza neutra
 * 65, nessun ruolo preferito). Si esplorano tutte le ripartizioni
 * Bianchi/Neri (al massimo C(10,5)=252) e, per ciascuna squadra, la
 * migliore assegnazione agli slot POR/DC/ES/ED/ATT (permutazioni).
 * Obiettivo da minimizzare:
 *   3 * |forza Bianchi - forza Neri| (medie overall)
 *   + penalità ruolo (distanza ruolo preferito-slot, portiere fisso
 *     fuori porta fortemente penalizzato, squadra senza un POR
 *     naturale penalizzata)
 * A parità vince la ripartizione lessicograficamente più piccola:
 * stesso input -> stessa proposta, sempre.
 */

export interface BalancedOccupant {
  id: string;
  kind: 'player' | 'guest';
  name: string;
  /** Overall carta giocatore; esterni = 65 neutro. */
  strength: number;
  favoriteRoles: Role[];
  isFixedGoalkeeper?: boolean;
}

export interface BalancedTeamSide {
  team: 'white' | 'black';
  label: 'Bianchi' | 'Neri';
  formation: string;
  occupants: Array<{ occupant: BalancedOccupant; slotId: string; slotLabel: string; role: Role }>;
  /** Media overall della squadra. */
  strength: number;
}

export interface BalancedTeamsProposal {
  white: BalancedTeamSide;
  black: BalancedTeamSide;
  strengthDiff: number;
  slotOverrides: Record<string, string>;
  guestSlotOverrides: Record<string, string>;
  roleOverrides: Record<string, Role>;
}

export const GUEST_STRENGTH = 65;

export function guestOccupants(guestCount: number): BalancedOccupant[] {
  const count = Math.min(5, Math.max(0, Math.floor(guestCount)));
  return Array.from({ length: count }, (_, index) => ({
    id: guestIdForIndex(index + 1),
    kind: 'guest' as const,
    name: `Esterno ${index + 1}`,
    strength: GUEST_STRENGTH,
    favoriteRoles: [],
  }));
}

function rolePenalty(occupant: BalancedOccupant, slotRole: Role): number {
  if (occupant.kind === 'guest') return slotRole === 'POR' ? 6 : 1;
  if (occupant.isFixedGoalkeeper) return slotRole === 'POR' ? 0 : 25;
  if (occupant.favoriteRoles.length === 0) return slotRole === 'POR' ? 8 : 2;
  if (occupant.favoriteRoles.includes(slotRole)) return 0;
  // CEN non ha slot dedicato nel 5v5: sta bene ovunque tranne in porta.
  if (occupant.favoriteRoles.includes('CEN') && slotRole !== 'POR') return 2;
  const distance = Math.min(
    ...occupant.favoriteRoles.map((role) => Math.abs(ROLE_ORDER[role] - ROLE_ORDER[slotRole])),
  );
  return distance * 4 + (slotRole === 'POR' ? 10 : 0);
}

interface SlotAssignment {
  occupant: BalancedOccupant;
  slotId: string;
  slotLabel: string;
  role: Role;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const perm of permutations(rest)) result.push([item, ...perm]);
  });
  return result;
}

/** Migliore assegnazione occupanti->slot di una squadra (slot in eccesso liberi). */
function bestSlotAssignment(
  team: 'white' | 'black',
  occupants: readonly BalancedOccupant[],
  formations?: MatchFormationSource,
): { assignments: SlotAssignment[]; penalty: number } {
  const slots = getPitchSlots('5v5', formations).filter((slot) => slot.team === team);
  let best: { assignments: SlotAssignment[]; penalty: number; key: string } | null = null;
  // Permuta gli slot e assegna i primi N occupanti: copre anche squadre <5.
  for (const slotPerm of permutations(slots)) {
    const chosen = slotPerm.slice(0, occupants.length);
    let penalty = 0;
    const assignments = occupants.map((occupant, index) => {
      penalty += rolePenalty(occupant, chosen[index].role);
      return {
        occupant,
        slotId: chosen[index].id,
        slotLabel: chosen[index].label,
        role: chosen[index].role,
      };
    });
    // Squadra senza portiere naturale (POR preferito o fisso): penalità.
    const hasNaturalKeeper = assignments.some(
      (a) =>
        a.role === 'POR' &&
        (a.occupant.isFixedGoalkeeper || a.occupant.favoriteRoles.includes('POR')),
    );
    if (occupants.length >= 4 && !hasNaturalKeeper) penalty += 12;
    const key = assignments
      .map((a) => `${a.occupant.id}:${a.slotId}`)
      .sort()
      .join('|');
    if (!best || penalty < best.penalty || (penalty === best.penalty && key < best.key)) {
      best = { assignments, penalty, key };
    }
  }
  return { assignments: best?.assignments ?? [], penalty: best?.penalty ?? 0 };
}

function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [first, ...rest] = items;
  return [
    ...combinations(rest, size - 1).map((combo) => [first, ...combo]),
    ...combinations(rest, size),
  ];
}

const average = (values: number[]) =>
  values.length ? values.reduce((acc, v) => acc + v, 0) / values.length : 0;

/**
 * Proposta squadre equilibrate. Null se meno di 2 occupanti.
 * Bianchi = squadra più numerosa (ceil), come la lavagna attuale.
 */
export function proposeBalancedTeams(
  occupants: readonly BalancedOccupant[],
  formations?: MatchFormationSource,
): BalancedTeamsProposal | null {
  const sorted = [...occupants].sort((a, b) => a.id.localeCompare(b.id));
  if (sorted.length < 2 || sorted.length > 10) return null;
  const whiteSize = Math.ceil(sorted.length / 2);

  let best: {
    cost: number;
    key: string;
    white: SlotAssignment[];
    black: SlotAssignment[];
    whiteStrength: number;
    blackStrength: number;
  } | null = null;

  for (const whiteGroup of combinations(sorted, whiteSize)) {
    const whiteIds = new Set(whiteGroup.map((o) => o.id));
    const blackGroup = sorted.filter((o) => !whiteIds.has(o.id));
    const whiteStrength = average(whiteGroup.map((o) => o.strength));
    const blackStrength = average(blackGroup.map((o) => o.strength));
    const whiteSlots = bestSlotAssignment('white', whiteGroup, formations);
    const blackSlots = bestSlotAssignment('black', blackGroup, formations);
    const cost =
      Math.abs(whiteStrength - blackStrength) * 3 + whiteSlots.penalty + blackSlots.penalty;
    const key = whiteGroup.map((o) => o.id).join('|');
    if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) <= 1e-9 && key < best.key)) {
      best = {
        cost,
        key,
        white: whiteSlots.assignments,
        black: blackSlots.assignments,
        whiteStrength,
        blackStrength,
      };
    }
  }
  if (!best) return null;

  const slotOrder = new Map(getPitchSlots('5v5', formations).map((slot, index) => [slot.id, index]));
  const bySlot = (a: SlotAssignment, b: SlotAssignment) =>
    (slotOrder.get(a.slotId) ?? 0) - (slotOrder.get(b.slotId) ?? 0);
  const whiteAssignments = [...best.white].sort(bySlot);
  const blackAssignments = [...best.black].sort(bySlot);

  const slotOverrides: Record<string, string> = {};
  const guestSlotOverrides: Record<string, string> = {};
  const roleOverrides: Record<string, Role> = {};
  for (const assignment of [...whiteAssignments, ...blackAssignments]) {
    if (assignment.occupant.kind === 'guest') {
      guestSlotOverrides[assignment.occupant.id] = assignment.slotId;
    } else {
      slotOverrides[assignment.occupant.id] = assignment.slotId;
      roleOverrides[assignment.occupant.id] = assignment.role;
    }
  }

  return {
    white: {
      team: 'white',
      label: 'Bianchi',
      formation: formationForTeam(formations, 'white'),
      occupants: whiteAssignments,
      strength: best.whiteStrength,
    },
    black: {
      team: 'black',
      label: 'Neri',
      formation: formationForTeam(formations, 'black'),
      occupants: blackAssignments,
      strength: best.blackStrength,
    },
    strengthDiff: Math.abs(best.whiteStrength - best.blackStrength),
    slotOverrides,
    guestSlotOverrides,
    roleOverrides,
  };
}

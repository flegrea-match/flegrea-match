import { assignPitchSlots, formationForTeam, type PitchTeam } from './matchRoles.js';
import type { MatchMode, MatchRecord, Player, Role } from './types.js';

/**
 * Modello puro per condividere la formazione come immagine.
 *
 * Usa gli stessi slot e la stessa assegnazione della lavagna
 * (`assignPitchSlots`): Bianchi sopra e Neri sotto nel 5v5 (esterni
 * temporanei inclusi), Brotherhood sotto e banda avversari esterni
 * sopra nell'8v8. Le coordinate x/y sono relative al campo (0..1) e
 * rispecchiano le posizioni di MatchPitch.
 */

export const FORMATION_IMAGE_WIDTH = 1080;
export const FORMATION_IMAGE_HEIGHT = 1680;

export type FormationSlotKind = 'player' | 'guest' | 'empty';

export interface FormationShareSlot {
  slotId: string;
  team: PitchTeam;
  /** Etichetta grafica dello slot (POR, DC, ES, ATT…). */
  label: string;
  role: Role;
  kind: FormationSlotKind;
  /** Nome giocatore, "Esterno N" oppure "Slot libero". */
  name: string;
  initial: string;
  avatarUrl: string;
  color: string;
  /** Posizione relativa nel campo, 0..1. */
  x: number;
  y: number;
}

export interface FormationShareTeam {
  id: PitchTeam | 'opponents';
  label: string;
  slots: FormationShareSlot[];
}

export interface FormationShareModel {
  title: string;
  subtitle: string;
  dateLine: string;
  locationLine: string;
  mode: MatchMode;
  teams: FormationShareTeam[];
  slots: FormationShareSlot[];
  occupiedCount: number;
  fileName: string;
  width: number;
  height: number;
}

/** Coordinate immagine derivate dalle coordinate locali dello slot/modulo. */
function slotPosition(team: PitchTeam, x: number, y: number): { x: number; y: number } {
  if (team === 'white') return { x, y: 0.055 + y * 0.385 };
  if (team === 'black') return { x, y: 0.945 - y * 0.385 };
  return { x, y: 0.925 - y * 0.475 };
}

const TEAM_LABELS: Record<PitchTeam, string> = {
  white: 'Bianchi',
  black: 'Neri',
  brotherhood: 'Brotherhood',
};

export function buildFormationShareModel(
  match: MatchRecord,
  players: readonly Player[],
): FormationShareModel | null {
  const assignments = assignPitchSlots(match, [...players]);

  const slots: FormationShareSlot[] = assignments.map((assignment) => {
    const position = slotPosition(assignment.slot.team, assignment.slot.x, assignment.slot.y);
    const base = {
      slotId: assignment.slot.id,
      team: assignment.slot.team,
      label: assignment.slot.label,
      role: assignment.slot.role,
      x: position.x,
      y: position.y,
    };
    if (assignment.kind === 'player') {
      return {
        ...base,
        kind: 'player' as const,
        name: assignment.player.name,
        initial: assignment.player.name.trim()[0]?.toUpperCase() ?? '?',
        avatarUrl: assignment.player.avatarUrl || '',
        color: assignment.player.color,
      };
    }
    if (assignment.kind === 'guest') {
      return {
        ...base,
        kind: 'guest' as const,
        name: `Esterno ${assignment.guestIndex}`,
        initial: 'EST',
        avatarUrl: '',
        color: '',
      };
    }
    return {
      ...base,
      kind: 'empty' as const,
      name: 'Slot libero',
      initial: '+',
      avatarUrl: '',
      color: '',
    };
  });

  const occupiedCount = slots.filter((slot) => slot.kind !== 'empty').length;
  // Senza nessuno in campo non c'è una formazione da condividere.
  if (occupiedCount === 0) return null;

  const teamIds: PitchTeam[] =
    match.mode === '5v5' ? ['white', 'black'] : ['brotherhood'];
  const teams: FormationShareTeam[] = teamIds.map((teamId) => ({
    id: teamId,
    label: `${TEAM_LABELS[teamId]} • ${formationForTeam(match, teamId)}`,
    slots: slots.filter((slot) => slot.team === teamId),
  }));

  const dateLine = `${match.dateLabel} • ore ${match.time}`;
  const locationLine = match.location;
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(match.isoDate) ? match.isoDate : 'partita';

  return {
    title: 'FORMAZIONE',
    subtitle: `FlegreaMatch • Brotherhood • ${match.mode}`,
    dateLine,
    locationLine,
    mode: match.mode,
    teams,
    slots,
    occupiedCount,
    fileName: `flegreamatch-formazione-${safeDate}.png`,
    width: FORMATION_IMAGE_WIDTH,
    height: FORMATION_IMAGE_HEIGHT,
  };
}

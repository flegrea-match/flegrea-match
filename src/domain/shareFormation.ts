import { assignPitchSlots, type PitchTeam } from './matchRoles.js';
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
  shareText: string;
  whatsappUrl: string;
  fileName: string;
  width: number;
  height: number;
}

/** Posizioni relative degli slot nel campo, come in MatchPitch. */
const SLOT_POSITIONS: Record<string, { x: number; y: number }> = {
  // 5v5: Bianchi nella metà superiore, dal portiere all'attaccante.
  'white-por': { x: 0.5, y: 0.07 },
  'white-dc': { x: 0.5, y: 0.195 },
  'white-es': { x: 0.17, y: 0.32 },
  'white-ed': { x: 0.83, y: 0.32 },
  'white-att': { x: 0.5, y: 0.445 },
  // 5v5: Neri speculari nella metà inferiore.
  'black-att': { x: 0.5, y: 0.555 },
  'black-es': { x: 0.17, y: 0.68 },
  'black-ed': { x: 0.83, y: 0.68 },
  'black-dc': { x: 0.5, y: 0.8 },
  'black-por': { x: 0.5, y: 0.915 },
  // 8v8: Brotherhood sotto la banda avversari (3-2-2).
  'brotherhood-att-left': { x: 0.34, y: 0.46 },
  'brotherhood-att-right': { x: 0.66, y: 0.46 },
  'brotherhood-cen-left': { x: 0.32, y: 0.6 },
  'brotherhood-cen-right': { x: 0.68, y: 0.6 },
  'brotherhood-ts': { x: 0.16, y: 0.74 },
  'brotherhood-dc': { x: 0.5, y: 0.74 },
  'brotherhood-td': { x: 0.84, y: 0.74 },
  'brotherhood-por': { x: 0.5, y: 0.88 },
};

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
    const position = SLOT_POSITIONS[assignment.slot.id] ?? { x: 0.5, y: 0.5 };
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
    label: TEAM_LABELS[teamId],
    slots: slots.filter((slot) => slot.team === teamId),
  }));

  const dateLine = `${match.dateLabel} • ore ${match.time}`;
  const locationLine = match.location;
  const teamText = (team: FormationShareTeam): string[] => [
    team.id === 'white' ? `⚪ ${team.label}` : team.id === 'black' ? `⚫ ${team.label}` : `🟢 ${team.label} (3-2-2)`,
    ...team.slots.map((slot) =>
      slot.kind === 'empty'
        ? `${slot.label} — slot libero`
        : `${slot.label} ${slot.name}`,
    ),
  ];
  const shareText = [
    '⚽ Formazione FlegreaMatch — Brotherhood',
    `${dateLine} • ${locationLine} • ${match.mode}`,
    '',
    ...teams.flatMap((team, index) => [...(index > 0 ? [''] : []), ...teamText(team)]),
    ...(match.mode === '8v8' ? ['', '🔴 Avversari Esterni (8 giocatori)'] : []),
  ].join('\n');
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
    shareText,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    fileName: `flegreamatch-formazione-${safeDate}.png`,
    width: FORMATION_IMAGE_WIDTH,
    height: FORMATION_IMAGE_HEIGHT,
  };
}

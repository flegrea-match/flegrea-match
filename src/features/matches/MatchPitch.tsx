import { useState } from 'react';
import { LoaderCircle, Swords, X } from 'lucide-react';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  assignPitchSlots,
  formationForTeam,
  getOwnPitchAssignment,
  type PitchOccupantRef,
  type PitchSlotAssignment,
} from '../../domain/matchRoles';
import type { MatchRecord, Player } from '../../domain/types';

interface PitchSlotProps {
  assignment: PitchSlotAssignment;
  tone: 'white' | 'dark' | 'emerald';
  isOwn?: boolean;
  movable?: boolean;
  selectable?: boolean;
  selected?: boolean;
  saving?: boolean;
  compact?: boolean;
  onMove?: () => void;
  onSelect?: () => void;
}

function PitchSlot({
  assignment,
  tone,
  isOwn = false,
  movable = false,
  selectable = false,
  selected = false,
  saving = false,
  compact = false,
  onMove,
  onSelect,
}: PitchSlotProps) {
  const toneClass =
    tone === 'white'
      ? 'bg-white text-slate-950'
      : tone === 'dark'
        ? 'bg-slate-950 border border-emerald-400 text-emerald-300'
        : 'bg-emerald-400 text-slate-950';

  if (assignment.kind === 'player') {
    const playerContent = (
      <>
        <span className="relative block">
          {assignment.player.avatarUrl ? (
            <PlayerAvatar
              name={assignment.player.name}
              color={assignment.player.color}
              avatarUrl={assignment.player.avatarUrl}
              className={`${compact ? 'h-8 w-8' : 'h-9 w-9'} border-2 text-[11px] shadow-lg ${selected ? 'border-amber-200 ring-2 ring-amber-300 ring-offset-2 ring-offset-emerald-950/40' : isOwn ? 'border-emerald-300 ring-2 ring-emerald-300/80 ring-offset-2 ring-offset-emerald-950/40' : 'border-white/70'}`}
            />
          ) : (
            <span className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} items-center justify-center rounded-full text-[11px] font-extrabold shadow-lg ${toneClass} ${selected ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-emerald-950/40' : isOwn ? 'ring-2 ring-emerald-300 ring-offset-2 ring-offset-emerald-950/40' : ''}`}>
              {assignment.player.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          {isOwn && saving && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/80 bg-emerald-400 text-slate-950 shadow-md" aria-hidden="true">
              <LoaderCircle className="h-2.5 w-2.5 animate-spin" />
            </span>
          )}
        </span>
        <span className={`mt-0.5 truncate rounded px-1.5 font-semibold text-white ${compact ? 'max-w-[78px] text-[9px] leading-tight' : 'max-w-[92px] text-[10px]'} ${selected ? 'bg-amber-950/90 ring-1 ring-amber-300' : isOwn ? 'bg-emerald-950/85 ring-1 ring-emerald-300/60' : 'bg-black/60'}`}>
          {compact ? assignment.player.name : `${assignment.player.name} • ${assignment.slot.label}`}
        </span>
      </>
    );
    if (selectable) {
      return (
        <button
          type="button"
          disabled={saving}
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`${selected ? 'Deseleziona' : 'Seleziona'} ${assignment.player.name} per spostarlo`}
          className="flex min-w-0 flex-col items-center rounded-2xl px-1 py-0.5 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-80"
        >
          {playerContent}
        </button>
      );
    }
    return (
      <div className="flex min-w-0 flex-col items-center" aria-current={isOwn ? 'true' : undefined}>
        {playerContent}
      </div>
    );
  }

  const content = (
    <>
      <span
        className={`flex ${compact ? 'h-8 w-8' : 'h-9 w-9'} items-center justify-center rounded-full text-[10px] font-extrabold shadow-lg ${
          selected
            ? 'border-2 border-amber-200 bg-amber-300/35 text-amber-50 ring-2 ring-amber-300/70'
            : movable
              ? 'animate-pulse border-2 border-dashed border-emerald-200 bg-emerald-300/25 text-emerald-100'
              : 'border border-dashed border-white/60 bg-white/15 text-white'
        }`}
      >
        {assignment.kind === 'guest' ? 'EST' : saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : '+'}
      </span>
      <span className={`mt-0.5 truncate rounded px-1.5 font-semibold ${compact ? 'max-w-[72px] text-[9px] leading-tight' : 'max-w-[86px] text-[10px]'} ${selected ? 'bg-amber-950/90 text-amber-100 ring-1 ring-amber-300' : movable ? 'bg-emerald-950/85 text-emerald-100 ring-1 ring-emerald-300/50' : 'bg-black/60 text-amber-100'}`}>
        {compact
          ? assignment.kind === 'guest'
            ? `Est. ${assignment.guestIndex} • ${assignment.slot.label}`
            : assignment.slot.label
          : assignment.kind === 'guest'
            ? `Esterno ${assignment.guestIndex} • ${assignment.slot.label}`
            : `Slot libero • ${assignment.slot.label}`}
      </span>
    </>
  );

  if (assignment.kind === 'guest' && selectable) {
    return (
      <button
        type="button"
        disabled={saving}
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`${selected ? 'Deseleziona' : 'Seleziona'} Esterno ${assignment.guestIndex} per spostarlo`}
        className="flex min-w-0 flex-col items-center rounded-2xl px-1 py-0.5 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-80"
      >
        {content}
      </button>
    );
  }

  if (movable) {
    return (
      <button
        type="button"
        disabled={saving}
        onClick={onMove}
        aria-label={`Sposta nello slot libero ${assignment.slot.label}`}
        title="Tocca per spostare qui il giocatore selezionato"
        className="flex min-w-0 flex-col items-center rounded-2xl px-1 py-0.5 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 disabled:cursor-wait disabled:opacity-80"
      >
        {content}
      </button>
    );
  }

  return <div className="flex min-w-0 flex-col items-center">{content}</div>;
}

export interface MatchPitchProps {
  match: MatchRecord;
  /** Membri registrati da mettere in campo (convocati o giocanti). */
  players: Player[];
  currentUserId?: string | null;
  /** Tutti i membri possono spostare qualsiasi registrato o esterno. */
  canManageFormation?: boolean;
  /** false dopo Terminata: formazione in sola lettura. */
  editable: boolean;
  slotSaving: boolean;
  compact?: boolean;
  explicitOnly?: boolean;
  pendingOccupant?: PitchOccupantRef | null;
  onPendingSlot?: (slotId: string, slotLabel: string) => void;
  /** Creazione: tap su + apre selettore giocatori/esterni. */
  onEmptySlotTap?: (slotId: string, slotLabel: string) => void;
  /** Creazione: tap su occupante apre sposta/sostituisci/rimuovi. */
  onOccupantTap?: (occupant: PitchOccupantRef, slotId: string, slotLabel: string) => void;
  hideFormationHint?: boolean;
  onMovePlayer: (
    playerId: string,
    playerName: string,
    slotId: string,
    slotLabel: string,
  ) => Promise<boolean> | void;
  onMoveGuest: (
    guestId: string,
    guestIndex: number,
    slotId: string,
    slotLabel: string,
  ) => Promise<boolean> | void;
}

export function MatchPitch({
  match,
  players,
  currentUserId,
  canManageFormation = true,
  editable,
  slotSaving,
  compact = false,
  explicitOnly = false,
  pendingOccupant = null,
  onPendingSlot,
  onEmptySlotTap,
  onOccupantTap,
  hideFormationHint = false,
  onMovePlayer,
  onMoveGuest,
}: MatchPitchProps) {
  const [selection, setSelection] = useState<{
    matchId: string;
    occupant: PitchOccupantRef;
  } | null>(null);
  const selectedOccupant =
    editable && selection?.matchId === match.id ? selection.occupant : pendingOccupant;
  const setSelectedOccupant = (occupant: PitchOccupantRef | null) =>
    setSelection(occupant ? { matchId: match.id, occupant } : null);

  const assignments = assignPitchSlots(match, players, { explicitOnly });
  const slotsForTeam = (team: 'white' | 'black' | 'brotherhood') =>
    assignments.filter((assignment) => assignment.slot.team === team);
  const whiteSlots = slotsForTeam('white');
  const blackSlots = slotsForTeam('black');
  const eightSlots = slotsForTeam('brotherhood');
  const ownAssignment = getOwnPitchAssignment(assignments, currentUserId);

  const occupantForAssignment = (assignment: PitchSlotAssignment): PitchOccupantRef | null => {
    if (assignment.kind === 'player') {
      return { kind: 'player', playerId: assignment.player.id, label: assignment.player.name };
    }
    if (assignment.kind === 'guest') {
      return {
        kind: 'guest',
        guestId: assignment.guestId,
        guestIndex: assignment.guestIndex,
        label: `Esterno ${assignment.guestIndex}`,
      };
    }
    return null;
  };

  const isSelected = (assignment: PitchSlotAssignment): boolean => {
    if (!selectedOccupant) return false;
    if (assignment.kind === 'player') {
      return selectedOccupant.kind === 'player' && selectedOccupant.playerId === assignment.player.id;
    }
    if (assignment.kind === 'guest') {
      return selectedOccupant.kind === 'guest' && selectedOccupant.guestId === assignment.guestId;
    }
    return false;
  };

  const canSelect = (assignment: PitchSlotAssignment): boolean => {
    if (!editable) return false;
    if (onOccupantTap && assignment.kind !== 'empty') return true;
    if (assignment.kind === 'player') {
      return canManageFormation;
    }
    if (assignment.kind === 'guest') return canManageFormation;
    return false;
  };

  const moveSelectedToSlot = async (assignment: PitchSlotAssignment) => {
    if (assignment.kind !== 'empty') return;
    if (pendingOccupant && onPendingSlot) {
      onPendingSlot(assignment.slot.id, assignment.slot.label);
      return;
    }
    const occupant =
      selectedOccupant ??
      (ownAssignment
        ? { kind: 'player' as const, playerId: ownAssignment.player.id, label: ownAssignment.player.name }
        : null);
    if (!occupant) return;
    const moved =
      occupant.kind === 'player'
        ? await onMovePlayer(occupant.playerId, occupant.label, assignment.slot.id, assignment.slot.label)
        : await onMoveGuest(occupant.guestId, occupant.guestIndex, assignment.slot.id, assignment.slot.label);
    if (moved !== false) setSelectedOccupant(null);
  };

  const renderPitchSlot = (
    assignment: PitchSlotAssignment | undefined,
    tone: 'white' | 'dark' | 'emerald',
  ) => {
    if (!assignment) return null;
    const occupant = occupantForAssignment(assignment);
    const selectable = canSelect(assignment);
    const movable =
      editable &&
      assignment.kind === 'empty' &&
      Boolean(selectedOccupant || ownAssignment || onEmptySlotTap);
    return (
      <PitchSlot
        key={assignment.slot.id}
        assignment={assignment}
        tone={tone}
        isOwn={assignment.kind === 'player' && assignment.player.id === currentUserId}
        movable={movable}
        selectable={selectable}
        selected={isSelected(assignment)}
        saving={slotSaving}
        compact={compact}
        onMove={() => {
          if (onEmptySlotTap && !pendingOccupant) {
            onEmptySlotTap(assignment.slot.id, assignment.slot.label);
            return;
          }
          void moveSelectedToSlot(assignment);
        }}
        onSelect={() => {
          if (!occupant) return;
          if (onOccupantTap) {
            onOccupantTap(occupant, assignment.slot.id, assignment.slot.label);
            return;
          }
          setSelectedOccupant(
            selectedOccupant &&
              ((selectedOccupant.kind === 'player' && occupant.kind === 'player' && selectedOccupant.playerId === occupant.playerId) ||
                (selectedOccupant.kind === 'guest' && occupant.kind === 'guest' && selectedOccupant.guestId === occupant.guestId))
              ? null
              : occupant,
          );
        }}
      />
    );
  };

  const positionedSlot = (
    assignment: PitchSlotAssignment,
    tone: 'white' | 'dark' | 'emerald',
  ) => {
    const top =
      assignment.slot.team === 'white'
        ? 6 + assignment.slot.y * 40
        : assignment.slot.team === 'black'
          ? 94 - assignment.slot.y * 40
          : 94 - assignment.slot.y * 56;
    return (
      <div
        key={assignment.slot.id}
        className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${assignment.slot.x * 100}%`, top: `${top}%` }}
      >
        {renderPitchSlot(assignment, tone)}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {match.mode === '5v5' ? (
        <div className={`relative ${compact ? 'h-[560px]' : 'h-[540px]'} w-full overflow-hidden rounded-[24px] border border-emerald-400/35 bg-gradient-to-b from-emerald-900/60 via-emerald-800/45 to-emerald-950/85 px-3 py-4`}>
          <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
          <div className="pointer-events-none absolute inset-x-2.5 top-1/2 border-t border-white/25" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
          <div className="pointer-events-none absolute left-1/2 top-2.5 h-12 w-32 -translate-x-1/2 rounded-b-xl border-x border-b border-white/20" />
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 h-12 w-32 -translate-x-1/2 rounded-t-xl border-x border-t border-white/20" />
          <span className="absolute left-3 top-3 z-20 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-950 shadow">
            Bianchi • {formationForTeam(match, 'white')}
          </span>
          <span className="absolute bottom-3 right-3 z-20 rounded-full border border-emerald-400/60 bg-slate-950 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300 shadow">
            Neri • {formationForTeam(match, 'black')}
          </span>
          {whiteSlots.map((assignment) => positionedSlot(assignment, 'white'))}
          {blackSlots.map((assignment) => positionedSlot(assignment, 'dark'))}
        </div>
      ) : (
        <div className={`relative ${compact ? 'h-[500px]' : 'h-[480px]'} w-full overflow-hidden rounded-[24px] border border-cyan-400/35 bg-gradient-to-b from-cyan-950/65 via-emerald-900/45 to-emerald-950/85 px-3 py-4`}>
          <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
          <div className="pointer-events-none absolute inset-x-2.5 top-[34%] border-t border-white/25" />
          <div className="pointer-events-none absolute left-1/2 top-[34%] h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 h-12 w-36 -translate-x-1/2 rounded-t-xl border-x border-t border-white/20" />
          <div className="absolute inset-x-3 top-4 z-10 flex flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/25 px-3 py-1 text-[11px] font-bold text-rose-200 shadow">
              <Swords className="h-3 w-3" /> Avversari Esterni (8 giocatori)
            </span>
            <p className="mt-1.5 max-w-[230px] text-[11px] text-slate-300/80">
              Squadra esterna non censita • Si registra solo il punteggio finale
            </p>
          </div>
          <span className="absolute right-3 top-[35%] z-20 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-950 shadow">
            Brotherhood • {formationForTeam(match, 'brotherhood')}
          </span>
          {eightSlots.map((assignment) =>
            positionedSlot(assignment, assignment.slot.role === 'POR' ? 'white' : 'emerald'),
          )}
        </div>
      )}
      {hideFormationHint ? null : editable && selectedOccupant && !pendingOccupant ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-3 py-2">
          <p className="text-[12px] font-semibold text-amber-100">
            {selectedOccupant.label} selezionato: tocca uno slot libero per spostarlo.
          </p>
          <button
            type="button"
            onClick={() => setSelectedOccupant(null)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white active:scale-95"
          >
            <X className="h-3 w-3" /> Annulla
          </button>
        </div>
      ) : editable && (ownAssignment || canManageFormation) ? (
        <p className="px-1 text-center text-[11px] font-semibold text-emerald-200/90">
          {canManageFormation
            ? 'Tutti possono formare le squadre: tocca un giocatore o un esterno, poi uno slot libero.'
            : 'Tocca uno slot libero per spostarti.'}
        </p>
      ) : null}
      {!editable && (
        <p className="px-1 text-center text-[11px] font-semibold text-slate-400">
          Formazione in sola lettura: la partita è terminata.
        </p>
      )}
    </div>
  );
}

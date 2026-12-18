import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  SIMULATION_SLOTS,
  assessTeam,
  chemistryLabel,
  roleChemistry,
  simulationEventIcon,
  simulatorStatValue,
  type DraftPick,
  type SimulationEvent,
  type SimulationSide,
  type SimulationSlot,
  type SimulatorPlayer,
} from '../../domain/matchSimulator';
import type { Player } from '../../domain/types';

function tierClasses(overall: number): string {
  if (overall >= 80) return 'border-amber-300/60 bg-gradient-to-b from-amber-300/30 via-amber-500/15 to-slate-950/70';
  if (overall >= 70) return 'border-slate-200/40 bg-gradient-to-b from-slate-200/25 via-slate-400/10 to-slate-950/70';
  if (overall >= 60) return 'border-orange-300/40 bg-gradient-to-b from-orange-400/25 via-orange-700/10 to-slate-950/70';
  return 'border-rose-300/40 bg-gradient-to-b from-rose-500/25 via-rose-900/10 to-slate-950/70';
}

export function DraftCard({
  player,
  source,
  slot,
  onPick,
}: {
  player: SimulatorPlayer;
  source: Player;
  slot: SimulationSlot;
  onPick: () => void;
}) {
  const chemistry = roleChemistry(player, slot);
  const mainStats = Object.entries(player.stats).slice(0, 6);
  return (
    <button
      type="button"
      onClick={onPick}
      className={`simulator-draft-card min-w-0 rounded-[22px] border p-2 text-left shadow-xl transition active:scale-[0.97] ${tierClasses(player.overall)}`}
      aria-label={`Scegli ${player.name}, overall ${player.overall}, ${chemistryLabel(chemistry)}`}
    >
      <div className="flex items-start justify-between gap-1">
        <div>
          <div className="text-[23px] font-black leading-none text-white">
            {player.overall}
            {player.provisional ? <span className="align-top text-sm">*</span> : null}
          </div>
          <div className="mt-1 text-[11px] font-black tracking-widest text-emerald-200">{player.role}</div>
        </div>
        <PlayerAvatar
          name={source.name}
          color={source.color}
          avatarUrl={source.avatarUrl}
          className="h-11 w-11 border-2 border-white/25 text-base"
        />
      </div>
      <div className="mt-1.5 truncate text-[12px] font-black uppercase tracking-tight text-white">{player.name}</div>
      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-bold">
        <span className={chemistry >= 2 ? 'text-emerald-300' : chemistry === 1 ? 'text-amber-300' : 'text-rose-300'}>
          {chemistryLabel(chemistry)}
        </span>
        <span className="rounded-full bg-black/35 px-1.5 py-0.5 text-white">+{chemistry} intesa</span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-x-1 gap-y-0.5 border-t border-white/15 pt-1.5 text-[10px] font-bold text-slate-200">
        {mainStats.map(([key, value]) => (
          <span key={key} className="whitespace-nowrap">
            {value} {key}
          </span>
        ))}
      </div>
    </button>
  );
}

export function TeamColumn({
  title,
  side,
  picks,
  playersById,
  sourceById,
}: {
  title: string;
  side: SimulationSide;
  picks: DraftPick[];
  playersById: Map<string, SimulatorPlayer>;
  sourceById: Map<string, Player>;
}) {
  const assessment = assessTeam(picks, playersById);
  return (
    <section className="min-w-0 rounded-[22px] border border-white/10 bg-black/25 p-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className={`text-[12px] font-black uppercase tracking-wide ${side === 'bianchi' ? 'text-white' : 'text-slate-300'}`}>
          {title}
        </h4>
        <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-black text-white">
          {assessment.rating} • {assessment.chemistry}/{assessment.maxChemistry}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        {SIMULATION_SLOTS.map((slot) => {
          const pick = picks.find((entry) => entry.slot === slot);
          const player = pick ? playersById.get(pick.playerId) : undefined;
          const source = pick ? sourceById.get(pick.playerId) : undefined;
          return (
            <div key={slot} className="flex min-w-0 items-center gap-1.5 rounded-lg bg-white/[0.05] px-1.5 py-1">
              <span className="w-7 shrink-0 text-[9px] font-black tracking-wide text-emerald-300">{slot}</span>
              {player && source ? (
                <>
                  <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-6 w-6 shrink-0 text-[9px]" />
                  <span className="min-w-0 flex-1 break-words text-[11px] font-bold leading-tight text-white">{player.name}</span>
                  <span className="shrink-0 text-[11px] font-black text-amber-200">{player.overall}</span>
                </>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">Da scegliere</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function sideAvatarClasses(side?: SimulationSide): string {
  return side === 'bianchi'
    ? 'border-2 border-white shadow-[0_0_0_2px_rgba(255,255,255,0.35)]'
    : 'border-2 border-slate-950 shadow-[0_0_0_2px_rgba(148,163,184,0.75)]';
}

function sideLabel(side?: SimulationSide): string {
  return side === 'bianchi' ? 'Bianchi' : side === 'neri' ? 'Neri' : 'Partita';
}

export function SimulationEventCard({
  event,
  sourceById,
}: {
  event: SimulationEvent;
  sourceById: Map<string, Player>;
}) {
  const protagonist = event.playerId ? sourceById.get(event.playerId) : undefined;
  const secondary = event.secondaryPlayerId ? sourceById.get(event.secondaryPlayerId) : undefined;
  const protagonistName = event.playerName ?? protagonist?.name;
  const secondaryName = event.secondaryPlayerName ?? secondary?.name;
  const eventIcon = simulationEventIcon(event.type);

  return (
    <article
      className={`rounded-2xl border px-2.5 py-2 ${
        event.type === 'goal'
          ? 'border-emerald-300/50 bg-emerald-400/15'
          : 'border-white/10 bg-black/25'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="relative shrink-0" aria-hidden={!protagonistName}>
          {protagonistName ? (
            <PlayerAvatar
              name={protagonistName}
              color={protagonist?.color ?? 'from-emerald-400 to-cyan-500'}
              avatarUrl={protagonist?.avatarUrl}
              className={`h-10 w-10 text-sm ${sideAvatarClasses(event.side)}`}
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white/30 text-[9px] font-black text-white">
              <span className="flex h-full flex-1 items-center justify-center bg-white text-slate-950">B</span>
              <span className="flex h-full flex-1 items-center justify-center bg-slate-950">N</span>
            </div>
          )}
          <span
            role="img"
            aria-label={eventIcon.label}
            title={eventIcon.label}
            className="absolute -bottom-1.5 -left-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-slate-950 text-[13px] leading-none shadow-lg"
          >
            {eventIcon.emoji}
          </span>
          {secondaryName && (
            <div
              className="absolute -bottom-1 -right-1 rounded-full bg-slate-950 p-[1px]"
              title={`${secondaryName} • ${sideLabel(event.secondarySide)}`}
            >
              <PlayerAvatar
                name={secondaryName}
                color={secondary?.color ?? 'from-slate-400 to-slate-600'}
                avatarUrl={secondary?.avatarUrl}
                className={`h-[18px] w-[18px] text-[8px] ${sideAvatarClasses(event.secondarySide)}`}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[12px] font-black text-white">
              {protagonistName ?? 'Bianchi contro Neri'}
            </span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                event.side === 'bianchi'
                  ? 'bg-white text-slate-950'
                  : event.side === 'neri'
                    ? 'bg-slate-950 text-white ring-1 ring-slate-400/70'
                    : 'bg-white/10 text-slate-200'
              }`}
            >
              {sideLabel(event.side)}
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${
                event.type === 'goal' ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-200'
              }`}
            >
              {event.minute}'
            </span>
            {event.type === 'goal' && (
              <span className="shrink-0 text-[12px] font-black text-white">
                {event.score.bianchi}-{event.score.neri}
              </span>
            )}
          </div>
          {secondaryName && (
            <div className="mt-0.5 truncate text-[10px] font-bold text-slate-400">
              {event.secondaryLabel ?? 'Confronto con'} {secondaryName} • {sideLabel(event.secondarySide)}
            </div>
          )}
          <p className="mt-0.5 text-[12px] font-semibold leading-snug text-slate-100">{event.text}</p>
        </div>
      </div>
    </article>
  );
}


import { useState } from 'react';
import {
  PENALTY_ZONES,
  resolvePenaltyDiveZone,
  type InteractiveChoiceId,
  type InteractiveDecision,
  type InteractiveMoment,
} from '../../domain/matchSimulator';

const PENALTY_ZONE_POSITIONS: Record<string, { x: string; y: string; label: string }> = {
  // Centri esatti delle 6 celle: porta inset-x-5 (20px), top-4 (16px), h-36 (144px).
  'penalty-top-left': { x: 'calc(20px + (100% - 40px) / 6)', y: '52px', label: 'Alto sinistra' },
  'penalty-top-center': { x: '50%', y: '52px', label: 'Alto centro' },
  'penalty-top-right': { x: 'calc(100% - 20px - (100% - 40px) / 6)', y: '52px', label: 'Alto destra' },
  'penalty-bottom-left': { x: 'calc(20px + (100% - 40px) / 6)', y: '124px', label: 'Basso sinistra' },
  'penalty-bottom-center': { x: '50%', y: '124px', label: 'Basso centro' },
  'penalty-bottom-right': { x: 'calc(100% - 20px - (100% - 40px) / 6)', y: '124px', label: 'Basso destra' },
};

export function PenaltyGoal({
  keeperName,
  keeperSource,
  shooterName,
  shooterSource,
  selectedZone,
  diveZone,
  disabled,
  onZone,
  shooterBadge = 'TU • TIRATORE',
  keeperBadge = 'AVVERSARIO • PORTIERE',
}: {
  keeperName: string;
  keeperSource?: Player;
  shooterName: string;
  shooterSource?: Player;
  selectedZone?: InteractiveChoiceId;
  diveZone?: InteractiveChoiceId;
  disabled?: boolean;
  shooterBadge?: string;
  keeperBadge?: string;
  onZone?: (zone: InteractiveChoiceId) => void;
}) {
  const ballPosition = selectedZone
    ? PENALTY_ZONE_POSITIONS[selectedZone]
    : { x: '50%', y: 'calc(100% - 14px)' };
  const keeperPosition = diveZone
    ? PENALTY_ZONE_POSITIONS[diveZone]
    : { x: '50%', y: '88px' };
  return (
    <div
      className="relative mx-auto h-52 w-full max-w-[420px] overflow-hidden rounded-[22px] border border-emerald-200/25 bg-gradient-to-b from-slate-950 via-emerald-950 to-emerald-800"
      aria-label={`Porta rigore: ${shooterName} contro ${keeperName}`}
    >
      <div className="absolute inset-x-5 top-4 h-36 rounded-t-md border-4 border-b-0 border-white/90 bg-[linear-gradient(rgba(255,255,255,0.16)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.16)_1px,transparent_1px)] bg-[size:18px_18px] shadow-[inset_0_0_30px_rgba(0,0,0,0.55)]" />
      <div className="absolute inset-x-5 top-4 grid h-36 grid-cols-3 grid-rows-2">
        {PENALTY_ZONES.map((zone) => {
          const selected = selectedZone === zone;
          return (
            <button
              key={zone}
              type="button"
              disabled={disabled}
              onClick={() => onZone?.(zone)}
              aria-label={`Tira ${PENALTY_ZONE_POSITIONS[zone].label}`}
              aria-pressed={selected}
              className={`relative flex items-center justify-center border border-white/10 transition ${
                selected ? 'bg-amber-300/35' : 'bg-transparent enabled:hover:bg-white/10 enabled:active:bg-emerald-300/25'
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-black ${
                  selected
                    ? 'border-amber-200 bg-amber-300 text-slate-950 scale-110'
                    : 'border-white/70 bg-black/35 text-white'
                }`}
              >
                ◎
              </span>
              <span className="sr-only">{PENALTY_ZONE_POSITIONS[zone].label}</span>
            </button>
          );
        })}
      </div>
      <div
        data-penalty-keeper={diveZone ?? 'center'}
        className="absolute z-10 w-24 text-center transition-all duration-700 ease-out"
        style={{
          left: keeperPosition.x,
          top: keeperPosition.y,
          transform: `translate(-50%,-50%) rotate(${diveZone?.includes('left') ? -58 : diveZone?.includes('right') ? 58 : 0}deg)`,
          transformOrigin: '50% 24px',
        }}
      >
        <PlayerAvatar
          name={keeperName}
          color={keeperSource?.color ?? 'from-slate-400 to-slate-600'}
          avatarUrl={keeperSource?.avatarUrl}
          className={`mx-auto h-12 w-12 text-sm shadow-xl ${keeperBadge.startsWith('TU') ? 'border-4 border-emerald-300 ring-4 ring-emerald-300/35' : 'border-4 border-rose-400 ring-4 ring-rose-400/30'}`}
        />
        <span className={`mx-auto mt-0.5 block w-fit max-w-full truncate rounded-full px-1.5 py-0.5 text-[8px] font-black ${keeperBadge.startsWith('TU') ? 'bg-emerald-300 text-slate-950' : 'bg-rose-500 text-white'}`}>
          {keeperBadge}
        </span>
        <span className="mx-auto mt-0.5 block w-fit max-w-full truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-black text-white">
          {keeperName}
        </span>
      </div>
      <div
        className="absolute bottom-1 left-1/2 z-20 -translate-x-1/2 text-center transition-transform duration-500"
        style={{
          transform: selectedZone
            ? `translateX(calc(-50% + ${selectedZone.includes('left') ? -18 : selectedZone.includes('right') ? 18 : 0}px)) rotate(${selectedZone.includes('left') ? -7 : selectedZone.includes('right') ? 7 : 0}deg)`
            : 'translateX(-50%)',
        }}
      >
        <PlayerAvatar
          name={shooterName}
          color={shooterSource?.color ?? 'from-emerald-400 to-cyan-500'}
          avatarUrl={shooterSource?.avatarUrl}
          className={`mx-auto h-11 w-11 text-sm shadow-xl ${shooterBadge.startsWith('TU') ? 'border-4 border-emerald-300 ring-4 ring-emerald-300/35' : 'border-4 border-rose-400 ring-4 ring-rose-400/30'}`}
        />
        <span className={`mx-auto mt-0.5 block w-fit max-w-[130px] truncate rounded-full px-1.5 py-0.5 text-[8px] font-black ${shooterBadge.startsWith('TU') ? 'bg-emerald-300 text-slate-950' : 'bg-rose-500 text-white'}`}>
          {shooterBadge}
        </span>
        <span className="mx-auto mt-0.5 block w-fit max-w-[130px] truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-black text-white">
          {shooterName}
        </span>
      </div>
      <span
        aria-hidden="true"
        className="absolute z-30 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[15px] shadow-lg transition-all duration-700 ease-out"
        style={{ left: ballPosition.x, top: ballPosition.y }}
      >
        ⚽
      </span>
    </div>
  );
}

function SceneAvatar({
  name,
  source,
  label,
  badge,
  className,
  style,
}: {
  name: string;
  source?: Player;
  label: string;
  badge?: 'TU' | 'AVVERSARIO' | 'COMPAGNO';
  className: string;
  style?: React.CSSProperties;
}) {
  const badgeClasses =
    badge === 'TU'
      ? 'bg-emerald-300 text-slate-950'
      : badge === 'AVVERSARIO'
        ? 'bg-rose-500 text-white'
        : 'bg-cyan-300 text-slate-950';
  const avatarClasses =
    badge === 'TU'
      ? 'border-4 border-emerald-300 ring-4 ring-emerald-300/35'
      : badge === 'AVVERSARIO'
        ? 'border-4 border-rose-400 ring-4 ring-rose-400/30'
        : 'border-2 border-cyan-200';
  return (
    <div className={`absolute z-10 w-24 -translate-x-1/2 -translate-y-1/2 text-center transition-all duration-700 ${className}`} style={style}>
      <PlayerAvatar
        name={name}
        color={source?.color ?? 'from-emerald-400 to-cyan-500'}
        avatarUrl={source?.avatarUrl}
        className={`mx-auto h-11 w-11 text-sm shadow-xl ${avatarClasses}`}
      />
      {badge && (
        <span className={`mx-auto mt-0.5 block w-fit rounded-full px-1.5 py-0.5 text-[8px] font-black ${badgeClasses}`}>
          {badge}
        </span>
      )}
      <span className="mx-auto mt-0.5 block w-fit max-w-full truncate rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-black text-white">
        {label}
      </span>
    </div>
  );
}

export function SimulationDecisionModal({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div className="max-h-[calc(var(--app-height)-24px)] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-[28px] border border-amber-200/35 bg-[#0b1220]/95 p-2 shadow-[0_24px_80px_rgba(0,0,0,0.65)] no-scrollbar">
        {children}
      </div>
    </div>
  );
}

export function InteractiveMomentCard({
  moment,
  seed,
  sourceById,
  ownTeamPlayers,
  allPlayers,
  ownKeeperPlayer,
  rivalKeeperPlayer,
  opponentPlayer,
  decision,
  canDecide,
  decidingLabel,
  remainingMs,
  timerDurationMs = 30000,
  viewerSide,
  onChoose,
}: {
  moment: InteractiveMoment;
  seed: number;
  sourceById: Map<string, Player>;
  ownTeamPlayers: SimulatorPlayer[];
  allPlayers?: SimulatorPlayer[];
  /** Chi occupa davvero lo slot POR nelle due formazioni. */
  ownKeeperPlayer?: SimulatorPlayer;
  rivalKeeperPlayer?: SimulatorPlayer;
  opponentPlayer?: SimulatorPlayer;
  decision?: InteractiveDecision;
  canDecide: boolean;
  decidingLabel: string;
  remainingMs: number;
  timerDurationMs?: number;
  viewerSide: SimulationSide;
  onChoose: (choiceId: InteractiveChoiceId, playerId?: string) => void;
}) {
  const [shooterSelection, setShooterSelection] = useState<{ momentId: string; playerId: string } | null>(null);
  const [pickerMomentId, setPickerMomentId] = useState<string | null>(null);
  const selectedShooterId = decision?.playerId
    ?? (shooterSelection?.momentId === moment.id ? shooterSelection.playerId : moment.playerId);
  const showShooterPicker = pickerMomentId === moment.id;
  const setSelectedShooterId = (playerId: string) => setShooterSelection({ momentId: moment.id, playerId });
  const setShowShooterPicker = (show: boolean | ((current: boolean) => boolean)) => {
    const next = typeof show === 'function' ? show(showShooterPicker) : show;
    setPickerMomentId(next ? moment.id : null);
  };

  const protagonist = sourceById.get(moment.playerId);
  const opponent = sourceById.get(moment.opponentPlayerId);
  const teammate = moment.teammatePlayerId ? sourceById.get(moment.teammatePlayerId) : undefined;
  const shooter = ownTeamPlayers.find((player) => player.id === selectedShooterId);
  const shooterSource = sourceById.get(selectedShooterId);
  const protagonistPlayer = ownTeamPlayers.find((player) => player.id === moment.playerId);
  const teammatePlayer = moment.teammatePlayerId
    ? ownTeamPlayers.find((player) => player.id === moment.teammatePlayerId)
    : undefined;
  const rivalKeeper = rivalKeeperPlayer
    ?? (moment.kind === 'penalty' ? opponentPlayer : undefined)
    ?? (allPlayers ?? []).find(
      (player) => player.role === 'POR' && !ownTeamPlayers.some((own) => own.id === player.id),
    );
  const ownKeeper = ownKeeperPlayer
    ?? (moment.kind === 'goalkeeper' ? protagonistPlayer : undefined)
    ?? ownTeamPlayers.find((player) => player.role === 'POR');
  const statValue = (player: SimulatorPlayer | undefined, key: string) =>
    player ? simulatorStatValue(player, key) : '—';
  const relevantStats: Array<{ label: string; value: string; tone: string }> =
    moment.kind === 'attack'
      ? [
          { label: `TU ${moment.playerName}`, value: `TIR ${statValue(protagonistPlayer, 'TIR')} • PAS ${statValue(protagonistPlayer, 'PAS')} • DRI ${statValue(protagonistPlayer, 'DRI')}`, tone: 'border-emerald-300/40 bg-emerald-400/10 text-emerald-100' },
          ...(teammatePlayer ? [{ label: `Passa a ${teammatePlayer.name}`, value: `TIR ${statValue(teammatePlayer, 'TIR')}`, tone: 'border-cyan-300/40 bg-cyan-400/10 text-cyan-100' }] : []),
          { label: `AVV ${moment.opponentPlayerName}`, value: `DIF ${statValue(opponentPlayer, 'DIF')} • VEL ${statValue(opponentPlayer, 'VEL')}`, tone: 'border-rose-300/40 bg-rose-500/10 text-rose-100' },
          ...(rivalKeeper ? [{ label: `Portiere ${rivalKeeper.name}`, value: `RIF ${statValue(rivalKeeper, 'RIF')} • POS ${statValue(rivalKeeper, 'POS')} • PRE ${statValue(rivalKeeper, 'PRE')}`, tone: 'border-amber-300/40 bg-amber-400/10 text-amber-100' }] : []),
        ]
      : moment.kind === 'defence'
        ? [
            { label: `TU ${moment.playerName}`, value: `DIF ${statValue(protagonistPlayer, 'DIF')} • VEL ${statValue(protagonistPlayer, 'VEL')} • FIS ${statValue(protagonistPlayer, 'FIS')}`, tone: 'border-emerald-300/40 bg-emerald-400/10 text-emerald-100' },
            { label: `AVV ${moment.opponentPlayerName}`, value: `DRI ${statValue(opponentPlayer, 'DRI')} • VEL ${statValue(opponentPlayer, 'VEL')} • TIR ${statValue(opponentPlayer, 'TIR')}`, tone: 'border-rose-300/40 bg-rose-500/10 text-rose-100' },
            ...(ownKeeper ? [{ label: `Portiere ${ownKeeper.name}`, value: `RIF ${statValue(ownKeeper, 'RIF')} • POS ${statValue(ownKeeper, 'POS')} • PRE ${statValue(ownKeeper, 'PRE')}`, tone: 'border-amber-300/40 bg-amber-400/10 text-amber-100' }] : []),
          ]
        : moment.kind === 'goalkeeper'
          ? [
              { label: `TU ${moment.playerName}`, value: `RIF ${statValue(protagonistPlayer, 'RIF')} • POS ${statValue(protagonistPlayer, 'POS')} • PRE ${statValue(protagonistPlayer, 'PRE')}`, tone: 'border-emerald-300/40 bg-emerald-400/10 text-emerald-100' },
              { label: `AVV ${moment.opponentPlayerName}`, value: `TIR ${statValue(opponentPlayer, 'TIR')} • DRI ${statValue(opponentPlayer, 'DRI')}`, tone: 'border-rose-300/40 bg-rose-500/10 text-rose-100' },
            ]
          : [
              { label: `Tiratore ${shooter?.name ?? moment.playerName}`, value: `TIR ${statValue(shooter, 'TIR')}`, tone: 'border-emerald-300/40 bg-emerald-400/10 text-emerald-100' },
              { label: `Portiere ${moment.opponentPlayerName}`, value: `RIF ${statValue(opponentPlayer, 'RIF')} • POS ${statValue(opponentPlayer, 'POS')} • PRE ${statValue(opponentPlayer, 'PRE')}`, tone: 'border-rose-300/40 bg-rose-500/10 text-rose-100' },
            ];
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const choiceId = decision?.choiceId;
  const viewerControlsMoment = moment.side === viewerSide;
  const controlledName = viewerControlsMoment
    ? moment.kind === 'penalty'
      ? shooter?.name ?? moment.playerName
      : moment.playerName
    : moment.opponentPlayerName;
  const controlledSource = viewerControlsMoment
    ? moment.kind === 'penalty'
      ? shooterSource ?? protagonist
      : protagonist
    : opponent;
  const adversaryName = viewerControlsMoment
    ? moment.opponentPlayerName
    : moment.kind === 'penalty'
      ? shooter?.name ?? moment.playerName
      : moment.playerName;
  const adversarySource = viewerControlsMoment
    ? opponent
    : moment.kind === 'penalty'
      ? shooterSource ?? protagonist
      : protagonist;
  const otherSide: SimulationSide = viewerSide === 'bianchi' ? 'neri' : 'bianchi';
  const perspectiveDescription = viewerControlsMoment
    ? moment.kind === 'penalty'
      ? `Sei tu a calciare: controlli ${controlledName}. Davanti a te, in porta, c’è l’avversario ${adversaryName}. ${moment.description}`
      : `Controlli tu ${controlledName} (${sideLabel(viewerSide)}). L’avversario da superare è ${adversaryName} (${sideLabel(otherSide)}). ${moment.description}`
    : moment.kind === 'penalty'
      ? `Rigore avversario: ${adversaryName} calcia contro il tuo portiere ${controlledName}. Tu controlli ${controlledName} (${sideLabel(viewerSide)}); sta decidendo l’avversario.`
      : `Sta decidendo l’avversario con ${adversaryName} (${sideLabel(otherSide)}). Il tuo giocatore coinvolto è ${controlledName} (${sideLabel(viewerSide)}). ${moment.description}`;

  const ballStyle: React.CSSProperties =
    moment.kind === 'attack'
      ? choiceId === 'shoot'
        ? { left: '92%', top: '48%' }
        : choiceId === 'pass'
          ? { left: '76%', top: '24%' }
          : choiceId === 'dribble'
            ? { left: '68%', top: '58%' }
            : { left: '34%', top: '62%' }
      : moment.kind === 'defence'
        ? choiceId === 'press' || choiceId === 'slide'
          ? { left: '48%', top: '58%' }
          : { left: '28%', top: '58%' }
        : choiceId === 'rush'
          ? { left: '52%', top: '58%' }
          : { left: '30%', top: '62%' };

  return (
    <section className="shrink-0 rounded-[24px] border border-amber-300/40 bg-amber-400/10 p-2.5" aria-live="polite">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[13px] font-black text-white">{moment.title} • Momento chiave</h4>
          <p className="mt-0.5 text-[11px] font-semibold leading-snug text-slate-100">{perspectiveDescription}</p>
          <p className="mt-1 text-[10px] font-black uppercase tracking-wide text-amber-200">{decidingLabel}</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5" aria-label="Chi controlli e chi è l’avversario">
            <div className="flex min-w-0 items-center gap-1.5 rounded-2xl border border-emerald-300/50 bg-emerald-400/15 px-2 py-1.5">
              <PlayerAvatar name={controlledName} color={controlledSource?.color ?? 'from-emerald-400 to-cyan-500'} avatarUrl={controlledSource?.avatarUrl} className="h-8 w-8 shrink-0 border-2 border-emerald-300 text-[10px]" />
              <span className="min-w-0">
                <span className="block text-[8px] font-black uppercase tracking-wide text-emerald-200">Tu controlli</span>
                <span className="block truncate text-[11px] font-black text-white">{controlledName}</span>
                <span className="block text-[9px] font-bold text-emerald-100">{sideLabel(viewerSide)}</span>
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 rounded-2xl border border-rose-300/50 bg-rose-500/15 px-2 py-1.5">
              <PlayerAvatar name={adversaryName} color={adversarySource?.color ?? 'from-rose-400 to-slate-600'} avatarUrl={adversarySource?.avatarUrl} className="h-8 w-8 shrink-0 border-2 border-rose-400 text-[10px]" />
              <span className="min-w-0">
                <span className="block text-[8px] font-black uppercase tracking-wide text-rose-200">Avversario</span>
                <span className="block truncate text-[11px] font-black text-white">{adversaryName}</span>
                <span className="block text-[9px] font-bold text-rose-100">{sideLabel(otherSide)}</span>
              </span>
            </div>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-black tabular-nums ${seconds <= 5 ? 'bg-rose-500 text-white' : 'bg-amber-300 text-slate-950'}`}>
          {decision ? '✓' : `${seconds}s`}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" aria-label="Parametri rilevanti per la scelta">
        {relevantStats.map((item) => (
          <span key={item.label} className={`rounded-full border px-2 py-1 text-[9px] font-black ${item.tone}`}>
            {item.label}: {item.value}
          </span>
        ))}
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/40">
        <div
          className="h-full rounded-full bg-amber-300 transition-[width] duration-200"
          style={{
            width: `${Math.min(100, (remainingMs / Math.max(1, timerDurationMs)) * 100)}%`,
          }}
        />
      </div>

      {moment.kind === 'penalty' ? (
        <div className="mt-2">
          <PenaltyGoal
            keeperName={moment.opponentPlayerName}
            keeperSource={opponent}
            shooterName={shooter?.name ?? moment.playerName}
            shooterSource={shooterSource ?? protagonist}
            selectedZone={choiceId}
            diveZone={decision && choiceId && shooter ? resolvePenaltyDiveZone({
              seed,
              momentId: moment.id,
              shooterZone: choiceId,
              shooter,
              keeper: opponentPlayer ?? shooter,
            }) : undefined}
            shooterBadge={viewerControlsMoment ? 'TU • TIRATORE' : 'AVVERSARIO • TIRATORE'}
            keeperBadge={viewerControlsMoment ? 'AVVERSARIO • PORTIERE' : 'TU • PORTIERE'}
            disabled={!canDecide || Boolean(decision)}
            onZone={(zone) => onChoose(zone, selectedShooterId)}
          />
          {canDecide && !decision && (
            <button
              type="button"
              onClick={() => setShowShooterPicker((current) => !current)}
              className="mt-2 w-full rounded-2xl border border-white/15 bg-white/[0.07] py-2 text-[12px] font-black text-white"
            >
              Cambia tiratore • {shooter?.name ?? moment.playerName} • TIR {statValue(shooter, 'TIR')}
            </button>
          )}
          {showShooterPicker && canDecide && !decision && (
            <div className="mt-1.5 grid grid-cols-5 gap-1" aria-label="Scegli tiratore rigore">
              {ownTeamPlayers.map((player) => {
                const source = sourceById.get(player.id);
                const selected = player.id === selectedShooterId;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => {
                      setSelectedShooterId(player.id);
                      setShowShooterPicker(false);
                    }}
                    aria-pressed={selected}
                    className={`min-w-0 rounded-2xl border px-1 py-1.5 text-center ${selected ? 'border-amber-200 bg-amber-300/25' : 'border-white/10 bg-black/25'}`}
                  >
                    {source && <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="mx-auto h-8 w-8 text-[10px]" />}
                    <span className="mt-0.5 block truncate text-[9px] font-black text-white">{player.name}</span>
                    <span className="block text-[9px] font-bold text-amber-200">TIR {statValue(player, 'TIR')}</span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-1.5 text-center text-[10px] font-bold text-slate-300">
            Tocca uno dei 6 punti della porta: alto/basso, sinistra/centro/destra.
          </p>
        </div>
      ) : (
        <>
          <div className="relative mt-2 h-44 overflow-hidden rounded-[22px] border border-emerald-200/25 bg-gradient-to-r from-emerald-900 via-emerald-700 to-emerald-900">
            <div className="absolute inset-y-0 left-1/2 w-px bg-white/45" />
            <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/45" />
            <div className="absolute right-0 top-1/2 h-28 w-14 -translate-y-1/2 border-2 border-r-0 border-white/70 bg-white/5" />
            <div className="absolute bottom-2 left-2 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-black uppercase text-white">
              {moment.side === 'bianchi' ? 'Bianchi' : 'Neri'} decidono
            </div>

            {moment.kind === 'attack' && (
              <>
                <SceneAvatar name={moment.playerName} source={protagonist} label={moment.playerName} badge={viewerControlsMoment ? 'TU' : 'AVVERSARIO'} className="" style={{ left: choiceId === 'dribble' ? '64%' : '30%', top: '56%' }} />
                {moment.teammatePlayerName && (
                  <SceneAvatar name={moment.teammatePlayerName} source={teammate} label={moment.teammatePlayerName} badge={viewerControlsMoment ? 'COMPAGNO' : 'AVVERSARIO'} className="" style={{ left: '78%', top: '22%' }} />
                )}
                <SceneAvatar name={moment.opponentPlayerName} source={opponent} label={moment.opponentPlayerName} badge={viewerControlsMoment ? 'AVVERSARIO' : 'TU'} className="" style={{ left: '58%', top: '58%' }} />
                <span className="absolute right-1 top-1/2 z-0 -translate-y-1/2 text-[34px]" aria-hidden="true">🥅</span>
                {canDecide && !decision && (
                  <>
                    <button type="button" aria-label="Tira verso la porta" onClick={() => onChoose('shoot')} className="absolute right-0 top-[30%] z-20 h-[40%] w-[22%] rounded-l-3xl border border-amber-200/50 bg-amber-300/10 text-[20px]">➜</button>
                    <button type="button" aria-label="Passa al compagno" onClick={() => onChoose('pass')} className="absolute left-[42%] top-0 z-20 h-[38%] w-[42%] rounded-b-3xl border border-cyan-200/40 bg-cyan-300/10 text-[18px]">↗</button>
                    <button type="button" aria-label="Dribbla l’avversario" onClick={() => onChoose('dribble')} className="absolute left-[42%] top-[42%] z-20 h-[42%] w-[30%] rounded-3xl border border-emerald-200/40 bg-emerald-300/10 text-[18px]">↪</button>
                  </>
                )}
              </>
            )}
            {moment.kind === 'defence' && (
              <>
                <SceneAvatar name={moment.opponentPlayerName} source={opponent} label={moment.opponentPlayerName} badge={viewerControlsMoment ? 'AVVERSARIO' : 'TU'} className="" style={{ left: '24%', top: '54%' }} />
                <SceneAvatar
                  name={moment.playerName}
                  source={protagonist}
                  label={moment.playerName}
                  badge={viewerControlsMoment ? 'TU' : 'AVVERSARIO'}
                  className=""
                  style={{
                    left: choiceId === 'press' || choiceId === 'slide' ? '38%' : '56%',
                    top: choiceId === 'slide' ? '68%' : '54%',
                    transform: `translate(-50%,-50%) rotate(${choiceId === 'slide' ? -38 : 0}deg)`,
                  }}
                />
                <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[34px]" aria-hidden="true">🥅</span>
                {canDecide && !decision && (
                  <>
                    <button type="button" aria-label="Pressa l’avversario" onClick={() => onChoose('press')} className="absolute left-[8%] top-[28%] z-20 h-[48%] w-[30%] rounded-3xl border border-rose-200/50 bg-rose-300/10 text-[18px]">➜</button>
                    <button type="button" aria-label="Temporeggia e chiudi la porta" onClick={() => onChoose('delay')} className="absolute left-[46%] top-[24%] z-20 h-[52%] w-[28%] rounded-3xl border border-cyan-200/40 bg-cyan-300/10 text-[18px]">🛡</button>
                    <button type="button" aria-label="Scivolata sull’avversario" onClick={() => onChoose('slide')} className="absolute bottom-0 left-[30%] z-20 h-[34%] w-[42%] rounded-t-3xl border border-amber-200/50 bg-amber-300/10 text-[18px]">↪</button>
                  </>
                )}
              </>
            )}
            {moment.kind === 'goalkeeper' && (
              <>
                <SceneAvatar name={moment.opponentPlayerName} source={opponent} label={moment.opponentPlayerName} badge={viewerControlsMoment ? 'AVVERSARIO' : 'TU'} className="" style={{ left: '26%', top: '56%' }} />
                <SceneAvatar
                  name={moment.playerName}
                  source={protagonist}
                  label={moment.playerName}
                  badge={viewerControlsMoment ? 'TU' : 'AVVERSARIO'}
                  className=""
                  style={{
                    left: choiceId === 'rush' ? '56%' : '82%',
                    top: choiceId === 'guess' ? '34%' : '54%',
                    transform: `translate(-50%,-50%) rotate(${choiceId === 'guess' ? -52 : 0}deg)`,
                  }}
                />
                <span className="absolute right-0 top-1/2 -translate-y-1/2 text-[42px]" aria-hidden="true">🥅</span>
                {canDecide && !decision && (
                  <>
                    <button type="button" aria-label="Esci incontro al tiratore" onClick={() => onChoose('rush')} className="absolute left-[36%] top-[26%] z-20 h-[50%] w-[30%] rounded-3xl border border-amber-200/50 bg-amber-300/10 text-[18px]">➜</button>
                    <button type="button" aria-label="Resta in porta" onClick={() => onChoose('stay')} className="absolute right-0 top-[24%] z-20 h-[52%] w-[24%] rounded-l-3xl border border-cyan-200/40 bg-cyan-300/10 text-[18px]">🧤</button>
                    <button type="button" aria-label="Intuisci l’angolo" onClick={() => onChoose('guess')} className="absolute right-[8%] top-0 z-20 h-[38%] w-[34%] rounded-b-3xl border border-violet-200/50 bg-violet-300/10 text-[18px]">↗</button>
                  </>
                )}
              </>
            )}
            <span
              aria-hidden="true"
              className="absolute z-30 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[15px] shadow-lg transition-all duration-700"
              style={ballStyle}
            >
              ⚽
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {moment.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={!canDecide || Boolean(decision)}
                onClick={() => onChoose(choice.id)}
                aria-pressed={choiceId === choice.id}
                className={`min-w-0 rounded-2xl border px-2 py-2 text-left transition enabled:active:scale-[0.97] disabled:opacity-60 ${
                  choiceId === choice.id
                    ? 'border-amber-200 bg-amber-300 text-slate-950'
                    : 'border-white/15 bg-black/30 text-white'
                }`}
              >
                <span className="block text-[12px] font-black">
                  {choice.id === 'pass' && teammatePlayer ? `Passa a ${teammatePlayer.name}` : choice.label}
                </span>
                <span className={`mt-0.5 block text-[9px] font-semibold leading-tight ${choiceId === choice.id ? 'text-slate-800' : 'text-slate-300'}`}>
                  {choice.id === 'shoot'
                    ? `TIR ${statValue(protagonistPlayer, 'TIR')} vs portiere RIF ${statValue(rivalKeeper, 'RIF')}`
                    : choice.id === 'pass' && teammatePlayer
                      ? `PAS ${statValue(protagonistPlayer, 'PAS')} → ${teammatePlayer.name} TIR ${statValue(teammatePlayer, 'TIR')}`
                      : choice.id === 'dribble'
                        ? `DRI ${statValue(protagonistPlayer, 'DRI')} vs DIF ${statValue(opponentPlayer, 'DIF')}`
                        : choice.hint}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

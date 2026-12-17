import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  SIMULATION_SLOTS,
  assessTeam,
  chemistryLabel,
  roleChemistry,
  simulationEventIcon,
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
              Tiro di {secondaryName} • {sideLabel(event.secondarySide)}
            </div>
          )}
          <p className="mt-0.5 text-[12px] font-semibold leading-snug text-slate-100">{event.text}</p>
        </div>
      </div>
    </article>
  );
}


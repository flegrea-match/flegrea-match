import { computePlayerCard, type PlayerCardTier } from '../../domain/playerCard';
import type { PlayerFormEntry } from '../../domain/playerInsights';
import type { PlayerStats, Role } from '../../domain/types';
import { PlayerAvatar } from './PlayerAvatar';

const TIER_STYLES: Record<PlayerCardTier, { card: string; accent: string; chip: string }> = {
  oro: {
    card: 'border-amber-300/60 bg-gradient-to-br from-amber-400/30 via-yellow-500/15 to-orange-600/25',
    accent: 'text-amber-200',
    chip: 'border-amber-300/50 bg-amber-400/20 text-amber-100',
  },
  argento: {
    card: 'border-slate-200/50 bg-gradient-to-br from-slate-200/25 via-slate-400/15 to-slate-600/25',
    accent: 'text-slate-100',
    chip: 'border-slate-200/50 bg-slate-300/20 text-slate-100',
  },
  bronzo: {
    card: 'border-orange-300/40 bg-gradient-to-br from-orange-500/25 via-amber-700/15 to-stone-700/25',
    accent: 'text-orange-200',
    chip: 'border-orange-300/40 bg-orange-500/20 text-orange-100',
  },
  crisi: {
    card: 'border-rose-400/50 bg-gradient-to-br from-rose-600/30 via-rose-800/20 to-slate-900/40',
    accent: 'text-rose-200',
    chip: 'border-rose-300/50 bg-rose-500/20 text-rose-100',
  },
};

/**
 * Carta giocatore stile FIFA: overall e statistiche derivati solo da
 * dati reali (formula in domain/playerCard.ts). Compatta, Liquid Glass.
 */
export function PlayerCard({
  name,
  jerseyNumber,
  favoriteRoles,
  color,
  avatarUrl,
  stats,
  form = [],
}: {
  name: string;
  jerseyNumber: number;
  favoriteRoles: Role[];
  color: string;
  avatarUrl?: string | null;
  stats: Pick<PlayerStats, 'presenze' | 'gol' | 'mediaVoto' | 'mediaFantavoto' | 'mvpCount'>;
  form?: readonly PlayerFormEntry[];
}) {
  const card = computePlayerCard(stats, form);
  const style = TIER_STYLES[card.tier];
  return (
    <div
      className={`relative overflow-hidden rounded-[28px] border p-4 text-left shadow-[0_18px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl ${style.card}`}
      aria-label={`Carta giocatore di ${name}: overall ${card.overall}, ${card.tierLabel}`}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
      <div className="relative flex items-start gap-3">
        <div className="text-center">
          <span className={`block text-4xl font-black leading-none ${style.accent}`}>
            {card.overall}
            {card.provisional ? '*' : ''}
          </span>
          <span className="mt-1 block text-[11px] font-extrabold uppercase tracking-wider text-white/85">
            {favoriteRoles[0] ?? 'CEN'}
          </span>
          <span className="block text-[11px] font-bold text-white/60">#{jerseyNumber}</span>
        </div>
        <PlayerAvatar
          name={name}
          color={color}
          avatarUrl={avatarUrl || undefined}
          className="h-20 w-20 text-2xl shadow-2xl ring-2 ring-white/40"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-white">{name}</p>
          <p className="text-[11px] font-semibold text-white/75">
            {favoriteRoles.length ? favoriteRoles.join(' • ') : 'Ruolo da impostare'}
          </p>
          <span
            className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${style.chip}`}
          >
            {card.tierLabel}
            {card.provisional ? ' · provvisoria' : ''}
          </span>
        </div>
      </div>
      <div className="relative mt-3 grid grid-cols-3 gap-x-3 gap-y-1.5 border-t border-white/20 pt-3">
        {card.stats.map((stat) => (
          <div key={stat.key} className="flex items-baseline gap-1.5">
            <span className="text-base font-black text-white">{stat.value}</span>
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-white/80">
              {stat.key}
            </span>
            <span className="truncate text-[10px] text-white/55">{stat.detail}</span>
          </div>
        ))}
      </div>
      <p className="relative mt-2 text-[10px] leading-relaxed text-white/55">
        Overall da media voto, fantavoto, gol, forma, MVP e presenze.
        {card.provisional ? ' *Provvisorio finché non giochi la prima partita.' : ''}
      </p>
    </div>
  );
}

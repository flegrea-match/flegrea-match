import { memo, useMemo } from 'react';
import { computePlayerCard, type CardRating, type PlayerCardTier } from '../../domain/playerCard';
import type { Role } from '../../domain/types';
import { PlayerAvatar } from './PlayerAvatar';
import { StarRating } from './StarRating';
import { formatCardStars } from '../../domain/playerCard';

const TIER_STYLES: Record<PlayerCardTier, { card: string; accent: string; line: string; glow: string }> = {
  oro: {
    card: 'border-amber-200/70 bg-[linear-gradient(155deg,rgba(251,191,36,.42),rgba(8,47,46,.88)_42%,rgba(146,64,14,.48))]',
    accent: 'text-amber-100', line: 'bg-amber-200/50', glow: 'bg-amber-300/30',
  },
  argento: {
    card: 'border-slate-100/60 bg-[linear-gradient(155deg,rgba(226,232,240,.34),rgba(8,47,73,.9)_44%,rgba(71,85,105,.5))]',
    accent: 'text-slate-50', line: 'bg-slate-100/45', glow: 'bg-cyan-200/25',
  },
  bronzo: {
    card: 'border-orange-200/50 bg-[linear-gradient(155deg,rgba(249,115,22,.34),rgba(6,45,42,.92)_44%,rgba(124,45,18,.48))]',
    accent: 'text-orange-100', line: 'bg-orange-200/45', glow: 'bg-emerald-300/25',
  },
  crisi: {
    card: 'border-rose-300/55 bg-[linear-gradient(155deg,rgba(244,63,94,.34),rgba(30,27,75,.92)_46%,rgba(8,47,73,.55))]',
    accent: 'text-rose-100', line: 'bg-rose-200/45', glow: 'bg-rose-400/25',
  },
};

/**
 * Carta riconoscibile stile FIFA, senza asset EA: overall/ruolo in
 * alto a sinistra, avatar grande, nome, divisore, sei parametri in
 * due colonne e stelle Skill/Piede debole (media a 0,5). Parametri
 * votati dai compagni (media aritmetica), provvisori da ruolo finché
 * nessuno ha valutato; stelle in attesa finché nessuno le vota.
 */
export const PlayerCard = memo(function PlayerCard({
  name,
  jerseyNumber,
  favoriteRoles,
  isFixedGoalkeeper,
  color,
  avatarUrl,
  ratings = [],
  targetUid,
}: {
  name: string;
  jerseyNumber: number;
  favoriteRoles: Role[];
  isFixedGoalkeeper?: boolean;
  color: string;
  avatarUrl?: string | null;
  ratings?: readonly CardRating[];
  targetUid?: string;
}) {
  const card = useMemo(
    () => computePlayerCard({ favoriteRoles, isFixedGoalkeeper, ratings, targetUid }),
    [favoriteRoles, isFixedGoalkeeper, ratings, targetUid],
  );
  const style = TIER_STYLES[card.tier];
  const primaryRole = card.kind === 'goalkeeper' ? 'POR' : (favoriteRoles.find((role) => role !== 'POR') ?? 'CEN');
  return (
    <div
      className={`relative mx-auto w-full max-w-[340px] overflow-hidden rounded-[30px] border p-4 text-left shadow-[0_22px_55px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-xl ${style.card}`}
      aria-label={`Carta giocatore di ${name}: overall ${card.overall}, ${card.tierLabel}, ${card.provisional ? 'provvisoria' : `${card.voterCount} valutazioni dei compagni`}, Skill Moves ${card.skillStars === null ? 'non ancora votate' : `${formatCardStars(card.skillStars)} stelle`}, Weak Foot ${card.weakFootStars === null ? 'non ancora votato' : `${formatCardStars(card.weakFootStars)} stelle`}`}
    >
      <div className={`pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full blur-3xl ${style.glow}`} />
      <div className="pointer-events-none absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-white/60" />
      <div className="relative flex min-h-[150px] items-start gap-2">
        <div className="w-[68px] shrink-0 pt-1 text-center">
          <span className={`block text-[52px] font-black leading-[0.9] tracking-tighter drop-shadow ${style.accent}`}>
            {card.overall}{card.provisional ? <span className="align-top text-2xl">*</span> : null}
          </span>
          <span className="mt-1.5 block text-sm font-black uppercase tracking-[0.18em] text-white">{primaryRole}</span>
          <span className={`mx-auto my-2 block h-px w-9 ${style.line}`} />
          <span className="block text-xs font-extrabold text-white/75">#{jerseyNumber}</span>
          <span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-white/55">{card.tierLabel.replace('Carta ', '')}</span>
        </div>
        <div className="flex min-w-0 flex-1 justify-center pt-1">
          <PlayerAvatar
            name={name}
            color={color}
            avatarUrl={avatarUrl || undefined}
            className="h-[142px] w-[142px] max-w-full text-4xl shadow-[0_18px_38px_rgba(0,0,0,0.42)] ring-2 ring-white/45"
          />
        </div>
        <div className="w-[42px] shrink-0 text-right text-[9px] font-black uppercase leading-tight tracking-wider text-white/60">
          Flegrea<br />Match
        </div>
      </div>
      <div className="relative mt-1 text-center">
        <p className="truncate px-2 text-[22px] font-black uppercase tracking-wide text-white drop-shadow">{name}</p>
        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">
          {favoriteRoles.length ? favoriteRoles.join(' • ') : 'Ruolo da impostare'}
          {isFixedGoalkeeper ? ' • Portiere fisso' : ''}
        </p>
      </div>
      <div className={`relative mx-auto my-3 h-px w-[86%] ${style.line}`} />
      <div className="relative grid grid-cols-2 gap-x-8 gap-y-1.5 px-3">
        {card.stats.map((stat) => (
          <div key={stat.key} className="flex items-baseline gap-2" title={stat.label}>
            <span className="w-8 text-right text-[22px] font-black leading-none text-white">{stat.value}</span>
            <span className="text-sm font-black uppercase tracking-wider text-white/85">{stat.key}</span>
          </div>
        ))}
      </div>
      <div className={`relative mx-auto my-3 h-px w-[86%] ${style.line}`} />
      <div className="relative space-y-1.5 px-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-bold text-white">Skill Moves</p>
          <StarRating value={card.skillStars} label="Skill Moves" starClassName="h-[18px] w-[18px]" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] font-bold text-white">Weak Foot</p>
          <StarRating value={card.weakFootStars} label="Weak Foot (piede debole)" starClassName="h-[18px] w-[18px]" />
        </div>
      </div>
      <p className="relative mt-3 text-center text-[10px] font-medium text-white/55">
        {card.provisional && card.starsProvisional
          ? '* Provvisoria da ruolo · in attesa delle valutazioni dei compagni'
          : card.provisional
            ? '* Parametri provvisori da ruolo · stelle media dei compagni'
            : card.starsProvisional
              ? `Overall e parametri già votati · media di ${card.voterCount} ${card.voterCount === 1 ? 'valutazione' : 'valutazioni'} · solo stelle da votare`
              : `Media di ${card.voterCount} ${card.voterCount === 1 ? 'valutazione' : 'valutazioni'} dei compagni · voti singoli non mostrati`}
      </p>
    </div>
  );
});

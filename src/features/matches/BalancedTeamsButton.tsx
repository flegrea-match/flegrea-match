import { useMemo, useState } from 'react';
import { Scale, Sparkles, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  guestOccupants,
  proposeBalancedTeams,
  type BalancedOccupant,
  type BalancedTeamsProposal,
} from '../../domain/balancedTeams';
import { computePlayerCard } from '../../domain/playerCard';
import type { MatchRecord, Player } from '../../domain/types';

/**
 * Squadre equilibrate automatiche 5v5: anteprima Bianchi/Neri con
 * forza media overall e differenza, conferma applica gli slot.
 * Tutti i membri possono proporre/applicare prima della fine partita.
 */
export function BalancedTeamsButton({
  match,
  players,
  disabled,
}: {
  match: MatchRecord;
  players: Player[];
  disabled?: boolean;
}) {
  const { cardRatings, isTestAccountUser, handleApplyBalancedTeams, slotSavingMatchId } =
    useBrotherhood();
  const [proposal, setProposal] = useState<BalancedTeamsProposal | null>(null);
  const saving = slotSavingMatchId === match.id;

  const occupants = useMemo<BalancedOccupant[]>(
    () => [
      ...players.map((player) => {
        const card = computePlayerCard({ favoriteRoles: player.favoriteRoles, isFixedGoalkeeper: player.isFixedGoalkeeper, ratings: cardRatings, targetUid: player.id });
        return {
          id: player.id,
          kind: 'player' as const,
          name: player.name,
          strength: card.overall,
          favoriteRoles: player.favoriteRoles,
          isFixedGoalkeeper: player.isFixedGoalkeeper,
        };
      }),
      ...guestOccupants(match.guestCount),
    ],
    [players, cardRatings, match.guestCount],
  );

  if (isTestAccountUser || match.mode !== '5v5' || occupants.length < 2) return null;

  const generate = () => setProposal(proposeBalancedTeams(occupants, match));
  const apply = async () => {
    if (!proposal) return;
    if (await handleApplyBalancedTeams(match.id, proposal)) setProposal(null);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || saving}
        onClick={generate}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-cyan-300/35 bg-cyan-400/15 py-3 text-sm font-extrabold text-cyan-100 transition active:scale-[0.98] disabled:opacity-50"
      >
        <Scale className="h-4 w-4" />
        Squadre equilibrate automatiche
      </button>

      {proposal && (
        <div className="rounded-[24px] border border-cyan-300/30 bg-black/30 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Sparkles className="h-4 w-4 text-cyan-300" /> Proposta equilibrata
            </p>
            <button
              type="button"
              aria-label="Chiudi anteprima squadre equilibrate"
              onClick={() => setProposal(null)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 text-[12px] text-slate-300">
            Forza media overall: Bianchi{' '}
            <strong className="text-white">{proposal.white.strength.toFixed(1).replace('.', ',')}</strong>{' '}
            · Neri{' '}
            <strong className="text-white">{proposal.black.strength.toFixed(1).replace('.', ',')}</strong>{' '}
            · differenza{' '}
            <strong className="text-cyan-200">
              {proposal.strengthDiff.toFixed(1).replace('.', ',')}
            </strong>
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {[proposal.white, proposal.black].map((side) => (
              <div
                key={side.team}
                className={`rounded-2xl border p-2.5 ${
                  side.team === 'white'
                    ? 'border-white/25 bg-white/[0.08]'
                    : 'border-slate-500/40 bg-slate-900/60'
                }`}
              >
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-white">
                  {side.label} • {side.formation}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {side.occupants.map(({ occupant, slotLabel }) => (
                    <li
                      key={occupant.id}
                      className="flex min-w-0 items-center justify-between gap-1.5 text-[12px] text-slate-200"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-bold text-cyan-200">{slotLabel}</span> {occupant.name}
                      </span>
                      <span className="shrink-0 font-extrabold text-white">
                        {occupant.kind === 'guest' ? '—' : occupant.strength}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
            Bilancia overall carta votato dai compagni (provvisorio da ruolo senza valutazioni), ruoli preferiti e portieri. Gli esterni valgono forza neutra.
            Confermando sostituisci gli slot attuali; potrai sempre spostare i giocatori a mano.
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setProposal(null)}
              className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-slate-200 active:scale-[0.98] disabled:opacity-50"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void apply()}
              className="liquid-btn-emerald rounded-2xl py-2.5 text-xs font-extrabold text-white active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? 'Applico…' : 'Applica squadre'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

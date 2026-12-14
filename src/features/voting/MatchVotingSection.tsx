import { Check, ClipboardList, Minus, Plus, Star } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { VOTE_MAX, VOTE_MIN, VOTE_STEP } from '../../domain/constants';
import { canManageMatchOperations } from '../../domain/matchManagement';
import { getDerivedMatchState } from '../../domain/matchState';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import { getPlayedPlayerIds } from '../../domain/selection';
import type { MatchRecord, Player } from '../../domain/types';

function sliderBackground(value: number): string {
  const percent = ((value - VOTE_MIN) / (VOTE_MAX - VOTE_MIN)) * 100;
  return `linear-gradient(90deg, rgba(245,158,11,0.95) 0%, rgba(52,211,153,0.95) ${percent}%, rgba(255,255,255,0.14) ${percent}%, rgba(255,255,255,0.14) 100%)`;
}

function VoteSliderRow({
  match,
  player,
  value,
  onChange,
}: {
  match: MatchRecord;
  player: Player;
  value: number;
  onChange: (value: number) => void;
}) {
  const goals = match.goalsByUser[player.id] ?? 0;
  return (
    <div className="liquid-glass rounded-[24px] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <PlayerAvatar
            name={player.name}
            color={player.color}
            avatarUrl={player.avatarUrl || undefined}
            className="h-10 w-10 shrink-0 text-sm shadow-md"
          />
          <div className="min-w-0">
            <h4 className="truncate text-sm font-bold text-white">
              {player.name}{' '}
              <span className="text-xs font-normal text-slate-400">
                ({getEffectiveMatchRole(match, player)})
              </span>
            </h4>
            <span className="text-[12px] font-medium text-emerald-300">
              {goals} {goals === 1 ? 'gol segnato' : 'gol segnati'}
            </span>
          </div>
        </div>
        <div className="shrink-0 rounded-2xl border border-amber-300/40 bg-amber-400/20 px-3 py-1.5 text-base font-extrabold text-amber-300">
          {value.toFixed(1)}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          aria-label={`Diminuisci voto per ${player.name}`}
          disabled={value <= VOTE_MIN}
          onClick={() => onChange(Math.max(VOTE_MIN, Math.round((value - VOTE_STEP) * 10) / 10))}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="range"
          min={VOTE_MIN}
          max={VOTE_MAX}
          step={VOTE_STEP}
          value={value}
          aria-label={`Voto per ${player.name}: ${value.toFixed(1)}`}
          onChange={(event) => onChange(Number.parseFloat(event.target.value))}
          className="vote-slider w-full"
          style={{ background: sliderBackground(value) }}
        />
        <button
          type="button"
          aria-label={`Aumenta voto per ${player.name}`}
          disabled={value >= VOTE_MAX}
          onClick={() => onChange(Math.min(VOTE_MAX, Math.round((value + VOTE_STEP) * 10) / 10))}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="mx-12 mt-1.5 flex justify-between text-[10px] font-semibold text-slate-500">
        <span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span><span>10</span>
      </div>
    </div>
  );
}

export function MatchVotingSection({ match }: { match: MatchRecord }) {
  const {
    authUser,
    friends,
    now,
    matchSaving,
    openResultEntry,
    selectedMatchVotes,
    selectedMatchCanVote,
    selectedMatchVotingTargets,
    selectedMatchDraftVotes,
    setSelectedMatchDraftVotes,
    selectedMatchHasVoted,
    selectedMatchVotingProgress,
    handleConfirmAllRatings,
    handleCloseVoting,
  } = useBrotherhood();

  const derived = getDerivedMatchState(match, now);
  const canManage = canManageMatchOperations(match, authUser?.uid, authUser?.email);
  const playerById = new Map(friends.map((player) => [player.id, player]));
  const playedPlayers = getPlayedPlayerIds(match)
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const myVotes = selectedMatchVotes.filter((vote) => vote.voterUid === authUser?.uid);

  return (
    <section className="space-y-3" aria-label="Voti e pagelle">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Star className="h-4 w-4 text-amber-300" /> Voti e pagelle
          </h3>
          <p className="mt-0.5 text-[12px] text-slate-400">
            Scorri la barra da 4.0 a 10.0. Gli esterni non registrati non si possono votare.
          </p>
        </div>
        {match.status === 'voting' && (
          <span className="shrink-0 rounded-full border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
            {selectedMatchVotingProgress.submitted}/{selectedMatchVotingProgress.total} voti dati
          </span>
        )}
      </div>

      {match.status === 'scheduled' && !derived.isEnded && (
        <div className="liquid-glass-subtle rounded-[24px] p-4 text-xs text-slate-300">
          Le pagelle si apriranno dopo la fine della partita e l’inserimento del risultato.
        </div>
      )}

      {match.status === 'scheduled' && derived.isEnded && (
        <div className="liquid-glass rounded-[24px] border-amber-300/30 p-4">
          <h4 className="text-sm font-bold text-white">Partita terminata</h4>
          <p className="mt-1 text-xs text-slate-300">
            {canManage
              ? 'Inserisci risultato, giocanti e marcatori: subito dopo si apriranno le pagelle con la barra scorrevole.'
              : 'Il risultato sarà inserito da chi ha creato la partita o dall’admin; poi si apriranno le pagelle.'}
          </p>
          {canManage && (
          <button
            type="button"
            onClick={() => openResultEntry(match.id)}
            className="liquid-btn-emerald mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-white active:scale-[0.98]"
          >
            <ClipboardList className="h-4 w-4" /> Inserisci risultato
          </button>
          )}
        </div>
      )}

      {match.status === 'voting' && !selectedMatchCanVote && (
        <div className="liquid-glass rounded-[24px] p-5 text-center">
          <h4 className="text-sm font-bold text-white">Pagelle non disponibili per te</h4>
          <p className="mt-1 text-xs text-slate-300">
            Non hai giocato questa partita, quindi non puoi votare.
          </p>
        </div>
      )}

      {match.status === 'voting' && selectedMatchCanVote && selectedMatchHasVoted && (
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-200">
            <Check className="h-4 w-4" /> Voti inviati! Medie aggiornate.
          </div>
          {myVotes.length > 0 && (
            <div className="liquid-glass-subtle space-y-1.5 rounded-[24px] p-4">
              <h4 className="text-[12px] font-bold uppercase tracking-wider text-slate-400">
                I voti che hai dato
              </h4>
              {myVotes.map((vote) => (
                <div key={vote.targetUid} className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    {playerById.get(vote.targetUid)?.name ?? 'Membro Brotherhood'}
                  </span>
                  <span className="font-extrabold text-amber-300">{vote.vote.toFixed(1)}</span>
                </div>
              ))}
            </div>
          )}
{canManage && (
          <button
            type="button"
            disabled={matchSaving}
            onClick={() => void handleCloseVoting(match.id)}
            className="w-full rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Chiudi pagelle e completa la partita
          </button>
          )}
        </div>
      )}

      {match.status === 'voting' &&
        selectedMatchCanVote &&
        !selectedMatchHasVoted &&
        selectedMatchVotingTargets.length === 0 && (
          <div className="liquid-glass rounded-[24px] p-5 text-center">
            <h4 className="text-sm font-bold text-white">Nessun compagno da votare</h4>
            <p className="mt-1 text-xs text-slate-300">
              Risulti l’unico membro registrato che ha giocato: puoi completare la partita.
            </p>
{canManage ? (
            <button
              type="button"
              disabled={matchSaving}
              onClick={() => void handleCloseVoting(match.id)}
              className="liquid-btn-emerald mt-4 rounded-2xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              Completa partita
            </button>
            ) : (
              <p className="mt-3 text-[12px] text-slate-400">La chiusura è gestita da creatore o admin.</p>
            )}
          </div>
        )}

      {match.status === 'voting' &&
        selectedMatchCanVote &&
        !selectedMatchHasVoted &&
        selectedMatchVotingTargets.map((player) => (
          <VoteSliderRow
            key={player.id}
            match={match}
            player={player}
            value={selectedMatchDraftVotes[player.id] ?? 7}
            onChange={(value) =>
              setSelectedMatchDraftVotes({
                ...selectedMatchDraftVotes,
                [player.id]: value,
              })
            }
          />
        ))}

      {match.status === 'voting' &&
        selectedMatchCanVote &&
        !selectedMatchHasVoted &&
        selectedMatchVotingTargets.length > 0 && (
          <button
            type="button"
            disabled={matchSaving}
            onClick={() => void handleConfirmAllRatings(match.id)}
            className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {matchSaving ? 'Invio pagelle…' : 'Invia pagelle e calcola medie'}
          </button>
        )}

      {match.status === 'completed' && (
        <div className="space-y-2">
          <p className="px-1 text-[12px] text-slate-400">
            Pagelle chiuse: media dei voti ricevuti dai compagni che hanno giocato.
          </p>
          {[...playedPlayers]
            .sort(
              (a, b) =>
                (match.finalMatchVotes[b.id] ?? -1) - (match.finalMatchVotes[a.id] ?? -1) ||
                a.name.localeCompare(b.name, 'it'),
            )
            .map((player) => {
              const vote = match.finalMatchVotes[player.id];
              const goals = match.goalsByUser[player.id] ?? 0;
              return (
                <div
                  key={player.id}
                  className="liquid-glass flex items-center gap-3 rounded-[24px] p-3.5"
                >
                  <PlayerAvatar
                    name={player.name}
                    color={player.color}
                    avatarUrl={player.avatarUrl || undefined}
                    className="h-10 w-10 shrink-0 text-sm shadow-md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">{player.name}</p>
                    <p className="text-[12px] text-slate-400">
                      {getEffectiveMatchRole(match, player)} • {goals} {goals === 1 ? 'gol' : 'gol'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-2xl border border-amber-300/40 bg-amber-400/20 px-3 py-1.5 text-base font-extrabold text-amber-300">
                    {typeof vote === 'number' ? vote.toFixed(1) : '—'}
                  </span>
                </div>
              );
            })}
          {playedPlayers.length === 0 && (
            <div className="liquid-glass-subtle rounded-[24px] p-4 text-xs text-slate-300">
              Nessun voto registrato per questa partita.
            </div>
          )}
        </div>
      )}
    </section>
  );
}

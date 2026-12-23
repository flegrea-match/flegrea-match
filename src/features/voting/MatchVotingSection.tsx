import { useState } from 'react';
import { Check, Flame, Minus, Pencil, Plus, Snowflake, Star, Trophy } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { DEFAULT_VOTE, VOTE_MAX, VOTE_MIN, VOTE_STEP } from '../../domain/constants';
import { formatVotingCountdown, formatVotingDeadline, getVotingCoverage, isEffectivelyCompleted, isVotingOpen } from '../../domain/voting';
import { getDerivedMatchState } from '../../domain/matchState';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import { getGoalkeeperMatchLine } from '../../domain/goalkeeper';
import { MuroBadge } from '../../components/ui/GoalkeeperStatsCard';
import { fantavotoBreakdownText, formatBonus, formatFantavoto, getMatchTopFlopFantavoto, getPlayerMatchFantavoto } from '../../domain/fantavoto';
import { getMatchMvps } from '../../domain/playerInsights';
import { getPlayedPlayerIds } from '../../domain/selection';
import type { MatchRecord, Player } from '../../domain/types';
import { SharePagelleButton } from './SharePagelleButton';
import { ShareFunnyPagelleButton } from './ShareFunnyPagelleButton';
import { voteBadgeClass, voteColorClass } from '../../domain/voteColor';
import { AWARD_CATEGORIES, computeAwardResults, type AwardCategoryKey } from '../../domain/awardVotes';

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
        <div className={`shrink-0 rounded-2xl border px-3 py-1.5 text-base font-extrabold ${voteBadgeClass(value)}`}>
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
    isTestAccountUser,
    friends,
    now,
    matchSaving,
    selectedMatchVotes,
    selectedMatchAwardVotes,
    selectedMatchDraftAwardChoices,
    setSelectedMatchDraftAwardChoices,
    handleSaveAwardVotes,
    selectedMatchCanVote,
    selectedMatchVotingTargets,
    selectedMatchDraftVotes,
    setSelectedMatchDraftVotes,
    selectedMatchHasVoted,
    selectedMatchVotingProgress,
    handleConfirmAllRatings,
  } = useBrotherhood();

  const [editingVotes, setEditingVotes] = useState(false);
  const derived = getDerivedMatchState(match, now);
  const votingOpen = isVotingOpen(match, now);
  const effectivelyCompleted = isEffectivelyCompleted(match, now);
  const playerById = new Map(friends.map((player) => [player.id, player]));
  const playedPlayers = getPlayedPlayerIds(match)
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const myVotes = selectedMatchVotes.filter((vote) => vote.voterUid === authUser?.uid);
  const votedPlayers = playedPlayers.filter((player) =>
    (match.votedPlayerIds ?? []).includes(player.id),
  );
  const coverage = getVotingCoverage(
    playedPlayers.map((player) => player.id),
    selectedMatchVotes,
  );
  const explicitVoterCount = Math.max(
    selectedMatchVotingProgress.submitted,
    coverage.explicitVoterIds.length,
  );
  const mvpIds = new Set(getMatchMvps(match).map((mvp) => mvp.playerId));
  const awardResults = effectivelyCompleted ? computeAwardResults(selectedMatchAwardVotes, playedPlayers.map((player) => player.id), friends) : [];
  const topFlop = effectivelyCompleted
    ? getMatchTopFlopFantavoto(match, friends)
    : { top: [], flop: [] };

  return (
    <section className="space-y-3" aria-label="Voti e pagelle">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Star className="h-4 w-4 text-amber-300" /> Voti e pagelle
          </h3>
          <p className="mt-0.5 text-[12px] text-slate-400">
            Slider preimpostati a 6, voti segreti fino a chiusura. Se tutti votano tutti o scade il tempo, le pagelle si finalizzano da sole; i voti mancanti valgono 6 implicito.
          </p>
        </div>
        {votingOpen && (
          <span className="shrink-0 rounded-full border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
            {explicitVoterCount}/{selectedMatchVotingProgress.total} votanti espliciti
          </span>
        )}
      </div>

      {votingOpen && (
        <div className="liquid-glass-subtle space-y-2 rounded-[24px] p-4">
          <p className="text-xs font-bold text-amber-200">
            {match.votingDeadlineAtMs
              ? `${formatVotingCountdown(match.votingDeadlineAtMs, now)} • scadenza ${formatVotingDeadline(match.votingDeadlineAtMs)} • finalizzazione automatica`
              : 'Pagelle aperte senza scadenza salvata: si chiudono da sole se tutti votano tutti.'}
          </p>
          <p className="text-[12px] text-slate-300">
            Copertura esplicita: {explicitVoterCount}/{playedPlayers.length} votanti
            {coverage.totalVotes > 0
              ? ` • ${coverage.explicitVotes}/${coverage.totalVotes} voti dati`
              : ''}
            . Alla chiusura i voti mancanti valgono 6 implicito.
          </p>
          <p className="text-[12px] text-slate-300">
            Hanno votato: {votedPlayers.length > 0 ? votedPlayers.map((player) => player.name).join(', ') : 'ancora nessuno'}.
          </p>
        </div>
      )}

      {match.status === 'scheduled' && !derived.isEnded && (
        <div className="liquid-glass-subtle rounded-[24px] p-4 text-xs text-slate-300">
          Le pagelle si apriranno dopo la fine della partita e l’inserimento del risultato.
        </div>
      )}

      {match.status === 'scheduled' && derived.isEnded && (
        <div className="liquid-glass rounded-[24px] border-amber-300/30 p-4">
          <h4 className="text-sm font-bold text-white">Partita terminata</h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Prima creatore o admin segnano il risultato. Ogni giocante ha
            poi 12 ore per confermare gol, autogol ed eventuali parate,
            anche 0; dopo, le dichiarazioni mancanti valgono 0 automatico.
            L’admin apre le pagelle quando il tabellino è pronto.
          </p>
        </div>
      )}

      {votingOpen && !selectedMatchCanVote && !selectedMatchHasVoted && (
        <div className="liquid-glass rounded-[24px] p-5 text-center">
          <h4 className="text-sm font-bold text-white">Pagelle non disponibili per te</h4>
          <p className="mt-1 text-xs text-slate-300">
            {isTestAccountUser ? 'Account test in sola lettura: puoi vedere progresso e risultati, ma non votare pagelle o premi.' : 'Non hai giocato questa partita, quindi non puoi votare.'}
          </p>
        </div>
      )}

      {votingOpen && selectedMatchHasVoted && !editingVotes && (
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-200">
            <Check className="h-4 w-4" /> Voti inviati in segreto. Medie visibili a chiusura.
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
                  <span className={`font-extrabold ${voteColorClass(vote.vote)}`}>{vote.vote.toFixed(1)}</span>
                </div>
              ))}
            </div>
          )}
{votingOpen && (
            <button type="button" onClick={() => { setSelectedMatchDraftVotes(Object.fromEntries(selectedMatchVotingTargets.map((player) => [player.id, myVotes.find((vote) => vote.targetUid === player.id)?.vote ?? DEFAULT_VOTE]))); setEditingVotes(true); }} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white">
              <Pencil className="h-4 w-4" /> Modifica i miei voti prima della scadenza
            </button>
          )}
        </div>
      )}

      {votingOpen &&
        selectedMatchCanVote &&
        selectedMatchVotingTargets.length === 0 && (
          <div className="liquid-glass rounded-[24px] p-5 text-center">
            <h4 className="text-sm font-bold text-white">Nessun compagno da votare</h4>
            <p className="mt-1 text-xs text-slate-300">
              Risulti l’unico membro registrato che ha giocato: alla scadenza la media base sarà 6 e le pagelle si finalizzeranno da sole.
            </p>
          </div>
        )}

      {votingOpen &&
        selectedMatchCanVote &&
        (!selectedMatchHasVoted || editingVotes) &&
        selectedMatchVotingTargets.map((player) => (
          <VoteSliderRow
            key={player.id}
            match={match}
            player={player}
            value={selectedMatchDraftVotes[player.id] ?? DEFAULT_VOTE}
            onChange={(value) =>
              setSelectedMatchDraftVotes({
                ...selectedMatchDraftVotes,
                [player.id]: value,
              })
            }
          />
        ))}

      {votingOpen &&
        selectedMatchCanVote &&
        (!selectedMatchHasVoted || editingVotes) &&
        selectedMatchVotingTargets.length > 0 && (
          <button
            type="button"
            disabled={matchSaving}
            onClick={() => void handleConfirmAllRatings(match.id).then(() => setEditingVotes(false))}
            className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {matchSaving ? 'Invio pagelle…' : editingVotes ? 'Salva modifiche ai voti' : 'Invia pagelle in segreto'}
          </button>
        )}


      {votingOpen && selectedMatchCanVote && selectedMatchVotingTargets.length > 0 && (
        <div className="liquid-glass space-y-3 rounded-[24px] p-4">
          <div>
            <h4 className="text-sm font-extrabold text-white">😂 Premi divertenti</h4>
            <p className="mt-0.5 text-[12px] leading-relaxed text-slate-400">
              Opzionali e segreti fino a chiusura. Niente autovoto; non bloccano le pagelle.
            </p>
          </div>
          {AWARD_CATEGORIES.map((category) => (
            <div key={category.key} className="space-y-1.5">
              <p className="text-xs font-extrabold text-amber-100">{category.emoji} {category.title}</p>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                {selectedMatchVotingTargets.map((player) => {
                  const selected = selectedMatchDraftAwardChoices[category.key] === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const next = { ...selectedMatchDraftAwardChoices };
                        if (selected) delete next[category.key as AwardCategoryKey];
                        else next[category.key as AwardCategoryKey] = player.id;
                        setSelectedMatchDraftAwardChoices(next);
                      }}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-bold transition active:scale-95 ${selected ? 'border-amber-300/60 bg-amber-400/25 text-amber-50' : 'border-white/12 bg-white/[0.06] text-slate-200'}`}
                    >
                      {player.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={matchSaving}
            onClick={() => void handleSaveAwardVotes(match.id)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-400/15 py-2.5 text-xs font-extrabold text-amber-100 active:scale-[0.98] disabled:opacity-50"
          >
            <Check className="h-4 w-4" /> Salva premi divertenti
          </button>
        </div>
      )}

      {effectivelyCompleted && (
        <div className="space-y-2">
          <p className="px-1 text-[12px] leading-relaxed text-slate-400">
            Pagelle concluse{match.votingAutoClosed ? ' automaticamente' : ''}: copertura esplicita {explicitVoterCount}/{playedPlayers.length} votanti, voti mancanti = 6 implicito. Fantavoto = voto base + gol +0,25 ciascuno
            (bonus gol max +3,00) + MVP +0,50 + parate clamorose dei
            portiere fisso +0,25 ciascuna − autogol 0,50 ciascuno.
          </p>
          {!isTestAccountUser && (
            <>
              <SharePagelleButton match={match} players={friends} />
              <ShareFunnyPagelleButton match={match} players={friends} awardVotes={selectedMatchAwardVotes} />
            </>
          )}

          {awardResults.length > 0 && (
            <div className="liquid-glass rounded-[24px] p-4">
              <h4 className="text-sm font-extrabold text-white">😂 Premi divertenti votati</h4>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {awardResults.map((result) => (
                  <div key={result.category.key} className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.08] p-2.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-200">
                      {result.category.emoji} {result.category.title}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-extrabold text-white">
                      {result.winners.map((winner) => winner.name).join(' + ')}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400">
                      {result.winners[0].votes} {result.winners[0].votes === 1 ? 'voto' : 'voti'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {(topFlop.top.length > 0 || topFlop.flop.length > 0) && (
            <div className="grid grid-cols-2 gap-2">
              {([
                { title: 'Top 5 fantavoto', icon: Flame, lines: topFlop.top, tone: 'border-emerald-300/30 bg-emerald-400/[0.08] text-emerald-200' },
                { title: 'Flop 5 fantavoto', icon: Snowflake, lines: topFlop.flop, tone: 'border-sky-300/30 bg-sky-400/[0.08] text-sky-200' },
              ] as const).map((group) => (
                <div key={group.title} className={`rounded-[24px] border p-3 ${group.tone}`}>
                  <h4 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide">
                    <group.icon className="h-3.5 w-3.5" /> {group.title}
                  </h4>
                  <ol className="mt-2 space-y-1.5">
                    {group.lines.map((line, index) => (
                      <li key={line.playerId} className="flex min-w-0 items-center justify-between gap-2 text-[12px] font-bold text-white">
                        <span className="min-w-0 truncate">{index + 1}. {playerById.get(line.playerId)?.name ?? 'Membro'}</span>
                        <span className={voteColorClass(line.fantavoto)}>{formatFantavoto(line.fantavoto)}</span>
                      </li>
                    ))}
                    {group.lines.length === 0 && <li className="text-[12px] text-slate-400">—</li>}
                  </ol>
                </div>
              ))}
            </div>
          )}
          {[...playedPlayers]
            .sort(
              (a, b) =>
                (getPlayerMatchFantavoto(match, b, friends)?.fantavoto ?? -1) -
                  (getPlayerMatchFantavoto(match, a, friends)?.fantavoto ?? -1) ||
                (match.finalMatchVotes[b.id] ?? -1) - (match.finalMatchVotes[a.id] ?? -1) ||
                a.name.localeCompare(b.name, 'it'),
            )
            .map((player) => {
              const vote = match.finalMatchVotes[player.id];
              const goals = match.goalsByUser[player.id] ?? 0;
              const ownGoals = match.ownGoalsByUser?.[player.id] ?? 0;
              const fantavoto = getPlayerMatchFantavoto(match, player, friends);
              const goalkeeperLine = getGoalkeeperMatchLine(match, player, friends);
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
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                      <span className="truncate">{player.name}</span>
                      {mvpIds.has(player.id) && (
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-300/50 bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">
                          <Trophy className="h-3 w-3" /> MVP
                        </span>
                      )}
                      {goalkeeperLine?.isMuro && <MuroBadge />}
                    </p>
                    <p className="text-[12px] text-slate-400">
                      {getEffectiveMatchRole(match, player)} • {goals} gol{ownGoals > 0 ? ` • ${ownGoals} autogol` : ''}
                      {goalkeeperLine && (
                        <span className="text-cyan-200">
                          {' '}• {goalkeeperLine.cleanSheet ? 'clean sheet' : `${goalkeeperLine.goalsConceded} subiti`} • {goalkeeperLine.saves} parate clamorose • {goalkeeperLine.penaltySaves} rigori parati
                        </span>
                      )}
                    </p>
                    {fantavoto && (
                      <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-300">
                        {fantavotoBreakdownText(fantavoto)}
                        {fantavoto.appliedBonus !== 0 && (
                          <span className={fantavoto.appliedBonus > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                            {' '}• {fantavoto.appliedBonus > 0 ? 'bonus' : 'malus'} {formatBonus(fantavoto.appliedBonus)}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-center">
                    <span className={`block rounded-2xl border px-3 py-1.5 text-base font-extrabold ${voteBadgeClass(fantavoto?.fantavoto)}`}>
                      FV {formatFantavoto(fantavoto?.fantavoto)}
                    </span>
                    <span className={`mt-1 block text-[11px] font-bold ${voteColorClass(vote)}`}>
                      voto {typeof vote === 'number' ? vote.toFixed(1) : '—'}
                    </span>
                  </div>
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

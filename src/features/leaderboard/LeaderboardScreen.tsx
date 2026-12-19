import { useEffect, useState } from 'react';
import { Check, RotateCcw, Scale, Shield, Trophy, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { PlayerInsightsCard } from '../../components/ui/PlayerInsightsCard';
import { PlayerCard } from '../../components/ui/PlayerCard';
import { CardRatingEditor } from '../../components/ui/CardRatingEditor';
import { GoalkeeperStatsCard, MuroBadge } from '../../components/ui/GoalkeeperStatsCard';
import { computeHeadToHead, type PlayerInsights } from '../../domain/playerInsights';
import { isAdminEmail } from '../../domain/matchManagement';
import type { RankedPlayer } from '../../domain/types';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteBadgeClass, voteColorClass } from '../../domain/voteColor';
import type { PlayerCardTier } from '../../domain/playerCard';
import {
  rankSimulationPlayers,
  type RankedSimulationPlayer,
  type SimulationSortKey,
} from '../../domain/simulationStats';

const OVERALL_BADGE_CLASS: Record<PlayerCardTier, string> = {
  oro: 'border-amber-300/60 bg-amber-400/20 text-amber-100',
  argento: 'border-slate-200/50 bg-slate-200/15 text-slate-100',
  bronzo: 'border-orange-300/50 bg-orange-400/15 text-orange-100',
  crisi: 'border-rose-300/50 bg-rose-500/15 text-rose-100',
};

/**
 * Popup scheda giocatore da Classifiche: carta FIFA protagonista
 * (avatar, numero/nome e ruoli già nella carta), email/badge compatti
 * e statistiche dell'intero storico (da rankPlayers).
 * Chiusura con X, tap fuori o tasto Esc; nessuna modifica da qui.
 */
function PlayerInfoPopup({
  player,
  insights,
  onClose,
}: {
  player: RankedPlayer;
  insights: PlayerInsights | undefined;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const { cardRatings } = useBrotherhood();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Scheda giocatore di ${player.name}`}
        className="liquid-glass relative box-border max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(24rem,calc(100vw-24px))] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[32px] p-4 text-center sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi scheda giocatore"
          className="sticky top-0 z-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 backdrop-blur transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        <PlayerCard
          name={player.name}
          jerseyNumber={player.jerseyNumber}
          favoriteRoles={player.favoriteRoles}
          color={player.color}
          avatarUrl={player.avatarUrl}
          isFixedGoalkeeper={player.isFixedGoalkeeper}
          ratings={cardRatings}
          targetUid={player.id}
        />
        <div className="mt-3">
          <CardRatingEditor target={player} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
          <span className="min-w-0 break-all text-[12px] text-slate-400">{player.email}</span>
          {isAdminEmail(player.email) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-400/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">
              <Shield className="h-3 w-3" /> Admin dell’app
            </span>
          )}
          {player.isFixedGoalkeeper && <MuroBadge count={player.stats.goalkeeper?.muroCount} />}
        </div>

        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Statistiche · intero storico
        </p>
        <div className="mt-2 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-1.5 rounded-3xl border border-white/10 bg-black/30 p-3 sm:gap-2 sm:p-4">
          <div>
            <span className="block text-2xl font-extrabold text-white">{player.stats.presenze}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Presenze</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-emerald-300">{player.stats.gol}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Gol</span>
          </div>
          <div>
            <span className={`block text-2xl font-extrabold ${voteColorClass(player.stats.presenze > 0 ? player.stats.mediaVoto : null)}`}>
              {player.stats.mediaVoto.toFixed(2)}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Media Voto</span>
          </div>
          <div>
            <span className={`block text-2xl font-extrabold ${voteColorClass(player.stats.presenze > 0 ? player.stats.mediaFantavoto : null)}`}>
              {formatFantavoto(player.stats.mediaFantavoto)}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Media Fantavoto</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-amber-200">
              {player.stats.mvpCount}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">MVP</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-rose-300">{player.stats.autogol}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Autogol</span>
          </div>
        </div>

        <div className="mt-3">
          <PlayerInsightsCard insights={insights} compact />
        </div>
        {player.isFixedGoalkeeper && (
          <div className="mt-3">
            <GoalkeeperStatsCard stats={player.stats.goalkeeper} playerName={player.name} />
          </div>
        )}

        <div className="mt-4 text-left">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Storico voti partita
          </span>
          {player.stats.matches.length === 0 ? (
            <p className="mt-1.5 text-[12px] text-slate-400">
              Nessuna partita completata.
            </p>
          ) : (
            <div className="mt-1.5 max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
              {player.stats.matches.map((match) => (
                <div
                  key={match.matchId}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-[12px]"
                >
                  <span className="min-w-0 truncate text-left text-slate-300">{match.label}</span>
                  <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <span className="font-medium text-emerald-300">{match.goals} gol{match.ownGoals > 0 ? ` • ${match.ownGoals} autogol` : ''}</span>
                    <span className={`font-bold ${voteColorClass(match.matchVote, 'text-white')}`}>
                      Voto: {match.matchVote === null ? '—' : match.matchVote.toFixed(2)}
                    </span>
                    <span className={`font-extrabold ${voteColorClass(match.fantavoto, 'text-white')}`}>
                      FV {formatFantavoto(match.fantavoto)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function ComparePlayersModal({
  first,
  second,
  onClose,
}: {
  first: RankedPlayer;
  second: RankedPlayer;
  onClose: () => void;
}) {
  const { matches, playerInsightsById } = useBrotherhood();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const firstInsights = playerInsightsById[first.id];
  const secondInsights = playerInsightsById[second.id];
  const headToHead = computeHeadToHead(first.id, second.id, matches);
  const rows: Array<{ label: string; first: string; second: string; firstVote?: number | null; secondVote?: number | null }> = [
    { label: 'Presenze', first: String(first.stats.presenze), second: String(second.stats.presenze) },
    { label: 'Gol', first: String(first.stats.gol), second: String(second.stats.gol) },
    { label: 'Media voto', first: first.stats.mediaVoto.toFixed(2), second: second.stats.mediaVoto.toFixed(2), firstVote: first.stats.presenze > 0 ? first.stats.mediaVoto : null, secondVote: second.stats.presenze > 0 ? second.stats.mediaVoto : null },
    { label: 'Media fantavoto', first: formatFantavoto(first.stats.mediaFantavoto), second: formatFantavoto(second.stats.mediaFantavoto), firstVote: first.stats.presenze > 0 ? first.stats.mediaFantavoto : null, secondVote: second.stats.presenze > 0 ? second.stats.mediaFantavoto : null },
    { label: 'MVP', first: String(first.stats.mvpCount), second: String(second.stats.mvpCount) },
    { label: 'Autogol', first: String(first.stats.autogol), second: String(second.stats.autogol) },
    {
      label: 'Miglior voto',
      first: firstInsights?.bestVote?.toFixed(2) ?? '—',
      second: secondInsights?.bestVote?.toFixed(2) ?? '—',
      firstVote: firstInsights?.bestVote ?? null,
      secondVote: secondInsights?.bestVote ?? null,
    },
    {
      label: 'Presenze consecutive',
      first: String(firstInsights?.attendanceStreak ?? 0),
      second: String(secondInsights?.attendanceStreak ?? 0),
    },
    {
      label: 'Forma ultime 5',
      first: firstInsights?.form.map((entry) => entry.result).join(' ') || '—',
      second: secondInsights?.form.map((entry) => entry.result).join(' ') || '—',
    },
    ...(first.isFixedGoalkeeper || second.isFixedGoalkeeper
      ? [
          {
            label: 'Clean sheet portiere',
            first: first.stats.goalkeeper ? String(first.stats.goalkeeper.cleanSheets) : '—',
            second: second.stats.goalkeeper ? String(second.stats.goalkeeper.cleanSheets) : '—',
          },
          {
            label: 'Parate clamorose / rigori',
            first: first.stats.goalkeeper
              ? `${first.stats.goalkeeper.saves} / ${first.stats.goalkeeper.penaltySaves}`
              : '—',
            second: second.stats.goalkeeper
              ? `${second.stats.goalkeeper.saves} / ${second.stats.goalkeeper.penaltySaves}`
              : '—',
          },
          {
            label: 'Badge Muro',
            first: first.stats.goalkeeper ? String(first.stats.goalkeeper.muroCount) : '—',
            second: second.stats.goalkeeper ? String(second.stats.goalkeeper.muroCount) : '—',
          },
        ]
      : []),
  ];

  const header = (player: RankedPlayer) => (
    <div className="min-w-0 text-center">
      <PlayerAvatar
        name={player.name}
        color={player.color}
        avatarUrl={player.avatarUrl || undefined}
        className="mx-auto h-16 w-16 text-xl shadow-xl ring-2 ring-emerald-300/40"
      />
      <p className="mt-2 truncate text-sm font-extrabold text-white">
        #{player.jerseyNumber} {player.name}
      </p>
      <p className="truncate text-[11px] font-semibold text-emerald-300">
        {player.favoriteRoles.join(' • ') || player.role}
      </p>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Confronto tra ${first.name} e ${second.name}`}
        className="liquid-glass relative box-border max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(25rem,calc(100vw-24px))] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[32px] p-4 sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi confronto"
          className="sticky top-0 z-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 backdrop-blur transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
        <h3 className="-mt-10 flex items-center justify-center gap-1.5 px-10 text-center text-base font-extrabold text-white">
          <Scale className="h-4 w-4 text-emerald-300" /> Confronto diretto
        </h3>

        <div className="mt-4 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:gap-3">
          {header(first)}
          {header(second)}
        </div>

        <div className="mt-4 overflow-hidden rounded-3xl border border-white/10 bg-black/25">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-1.5 border-b border-white/[0.06] px-2 py-2 last:border-b-0 sm:gap-2 sm:px-3">
              <span className={`min-w-0 break-words text-center text-sm font-extrabold ${voteColorClass(row.firstVote, 'text-white')}`}>{row.first}</span>
              <span className="min-w-0 break-words text-center text-[10px] font-bold uppercase leading-tight tracking-wide text-slate-400 sm:text-[11px]">
                {row.label}
              </span>
              <span className={`min-w-0 break-words text-center text-sm font-extrabold ${voteColorClass(row.secondVote, 'text-white')}`}>{row.second}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-3xl border border-white/10 bg-black/25 p-3.5 text-xs leading-relaxed text-slate-300">
          <p className="flex items-center gap-1.5 font-bold text-white">
            <Trophy className="h-4 w-4 text-amber-300" /> Testa a testa 5v5
          </p>
          {headToHead.reliableMatches > 0 ? (
            <>
              <p className="mt-1.5">
                Da avversari ({headToHead.asOpponents.matches}): {first.name}{' '}
                <strong className="text-white">{headToHead.asOpponents.firstWins}</strong> vittorie,{' '}
                {headToHead.asOpponents.draws} pareggi, {second.name}{' '}
                <strong className="text-white">{headToHead.asOpponents.secondWins}</strong> vittorie.
              </p>
              <p className="mt-1">
                Insieme ({headToHead.together.matches}): {headToHead.together.wins} vittorie,{' '}
                {headToHead.together.draws} pareggi, {headToHead.together.losses} sconfitte.
              </p>
            </>
          ) : (
            <p className="mt-1.5">
              Nessuna partita 5v5 con slot espliciti di entrambi: il testa a testa non è ancora
              derivabile in modo affidabile.
            </p>
          )}
          {headToHead.unreliableMatches > 0 && (
            <p className="mt-1 text-[11px] text-slate-500">
              {headToHead.unreliableMatches} partite insieme escluse perché senza slot espliciti
              di entrambi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SimulationPlayerPopup({
  entry,
  onClose,
}: {
  entry: RankedSimulationPlayer;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  const { player, stats } = entry;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Scheda simulatore di ${player.name}`}
        className="liquid-glass relative box-border max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(24rem,calc(100vw-24px))] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[32px] p-4 text-center sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi scheda simulatore"
          className="sticky top-0 z-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 backdrop-blur transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
        <PlayerAvatar
          name={player.name}
          color={player.color}
          avatarUrl={player.avatarUrl || undefined}
          className="mx-auto h-20 w-20 text-2xl shadow-xl ring-2 ring-emerald-300/40"
        />
        <h3 className="mt-2 text-lg font-black text-white">{player.name}</h3>
        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
          Classifica Simulatore • separata dalle reali
        </p>
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-3xl border border-white/10 bg-black/30 p-3">
          <div><span className="block text-2xl font-extrabold text-white">{stats.presenze}</span><span className="text-[11px] text-slate-400">Presenze sim.</span></div>
          <div><span className="block text-2xl font-extrabold text-emerald-300">{stats.gol}</span><span className="text-[11px] text-slate-400">Gol sim.</span></div>
          <div><span className="block text-2xl font-extrabold text-amber-200">{stats.mvpCount}</span><span className="text-[11px] text-slate-400">MVP sim.</span></div>
          <div><span className={`block text-2xl font-extrabold ${voteColorClass(stats.presenze ? stats.mediaVoto : null)}`}>{stats.mediaVoto.toFixed(2)}</span><span className="text-[11px] text-slate-400">Media voto</span></div>
          <div><span className={`block text-2xl font-extrabold ${voteColorClass(stats.presenze ? stats.mediaFantavoto : null)}`}>{formatFantavoto(stats.mediaFantavoto)}</span><span className="text-[11px] text-slate-400">Media FV</span></div>
          <div><span className="block text-2xl font-extrabold text-rose-300">{stats.autogol}</span><span className="text-[11px] text-slate-400">Autogol</span></div>
        </div>
        <div className="mt-4 text-left">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Storico simulato
          </span>
          {stats.history.length === 0 ? (
            <p className="mt-1.5 text-[12px] text-slate-400">Nessuna simulazione completata.</p>
          ) : (
            <div className="mt-1.5 max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
              {stats.history.map((line) => (
                <div key={line.resultId} className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-[12px]">
                  <span className="min-w-0 truncate text-slate-300">
                    {line.isMvp ? '🏆 ' : ''}{line.label} • {line.side === 'bianchi' ? 'Bianchi' : 'Neri'} {line.slot}
                    {line.injured ? ' • 🩹' : ''}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-medium text-emerald-300">
                      {line.goals} gol{line.ownGoals ? ` • ${line.ownGoals} autogol` : ''}
                    </span>
                    <span className={`font-bold ${voteColorClass(line.vote, 'text-white')}`}>{line.vote.toFixed(1).replace('.', ',')}</span>
                    <span className={`font-extrabold ${voteColorClass(line.fantavoto, 'text-white')}`}>FV {formatFantavoto(line.fantavoto)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LeaderboardScreen() {
  const {
    sortBy,
    setSortBy,
    selectedPlayerId,
    setSelectedPlayerId,
    rankedFriends,
    playerInsightsById,
    friends,
    simulationResults,
    isAdmin,
    handleResetSimulationStats,
    cardRatingsLoaded,
    cardRatingsError,
    retryCardRatings,
  } = useBrotherhood();
  const [leaderboardMode, setLeaderboardMode] = useState<'reali' | 'simulatore'>('reali');
  const [simulationSortBy, setSimulationSortBy] = useState<SimulationSortKey>('mediaFantavoto');
  const [selectedSimulationPlayerId, setSelectedSimulationPlayerId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [showResetSimulation, setShowResetSimulation] = useState(false);
  const [resetSimulationText, setResetSimulationText] = useState('');
  const [resetSimulationBusy, setResetSimulationBusy] = useState(false);
  const [resetSimulationMessage, setResetSimulationMessage] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const comparePlayers = compareIds
    .map((id) => rankedFriends.find((player) => player.id === id))
    .filter((player): player is RankedPlayer => Boolean(player));
  const toggleComparePlayer = (playerId: string) => {
    setCompareIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current.slice(-1), playerId],
    );
  };

  const selectedPlayer =
    rankedFriends.find((player) => player.id === selectedPlayerId) ?? null;
  const rankedSimulationPlayers = rankSimulationPlayers(
    friends,
    simulationResults,
    simulationSortBy,
  );
  const selectedSimulationPlayer =
    rankedSimulationPlayers.find((entry) => entry.player.id === selectedSimulationPlayerId) ?? null;

  return (
            <div className="space-y-4">
              {cardRatingsError && (
                <div role="alert" className="rounded-[24px] border border-rose-300/35 bg-rose-500/15 p-4 text-left">
                  <p className="text-sm font-black text-rose-100">Overall non caricati</p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-100/80">
                    Le valutazioni carta non sono state lette ({cardRatingsError}). Gli overall provvisori qui sotto non sono un reset dei voti.
                  </p>
                  <button type="button" onClick={retryCardRatings} className="mt-3 rounded-full bg-rose-200 px-3 py-1.5 text-xs font-black text-rose-950 active:scale-95">
                    Riprova
                  </button>
                </div>
              )}
              {!cardRatingsLoaded && !cardRatingsError && (
                <p className="rounded-[24px] border border-white/10 bg-white/[0.05] p-3 text-center text-xs font-bold text-slate-300">
                  Caricamento overall e carte…
                </p>
              )}
              {/* Intestazione e ordinamento: statistiche sempre su intero storico */}
              <div className="liquid-glass rounded-[30px] p-5">
                <div className="mb-3">
                  <h3 className="text-base font-bold text-white">
                    Classifica Brotherhood
                  </h3>
                  <p className="text-[12px] text-slate-400">
                    {leaderboardMode === 'reali'
                      ? 'Intero storico • Solo membri fissi'
                      : 'Voti e fantavoti del simulatore • Separata dalle reali'}
                  </p>
                </div>

                <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-full border border-white/10 bg-black/25 p-1" role="tablist" aria-label="Tipo classifica">
                  {([
                    { key: 'reali', label: 'Reali' },
                    { key: 'simulatore', label: 'Simulatore' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={leaderboardMode === tab.key}
                      onClick={() => {
                        setLeaderboardMode(tab.key);
                        setCompareMode(false);
                        setCompareIds([]);
                      }}
                      className={`rounded-full py-2 text-[12px] font-black transition ${
                        leaderboardMode === tab.key
                          ? 'liquid-btn-emerald text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Filtri ordinamento decrescente: una riga di pillole scorrevoli */}
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Ordina per (dal più alto al più basso)
                </p>
                <div
                  className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group"
                  aria-label="Ordina classifica"
                >
                  {(leaderboardMode === 'reali'
                    ? ([
                        { key: 'mediaFantavoto', label: 'Fantavoto' },
                        { key: 'overall', label: 'Overall' },
                        { key: 'mediaVoto', label: 'Media Voto' },
                        { key: 'gol', label: 'Gol' },
                        { key: 'presenze', label: 'Presenze' },
                      ] as const)
                    : ([
                        { key: 'mediaFantavoto', label: 'Fantavoto' },
                        { key: 'mediaVoto', label: 'Media Voto' },
                        { key: 'gol', label: 'Gol' },
                        { key: 'presenze', label: 'Presenze simulate' },
                      ] as const)
                  ).map((tab) => {
                    const active =
                      leaderboardMode === 'reali'
                        ? sortBy === tab.key
                        : simulationSortBy === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          leaderboardMode === 'reali'
                            ? setSortBy(tab.key as typeof sortBy)
                            : setSimulationSortBy(tab.key as SimulationSortKey)
                        }
                        className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-bold transition-all ${
                          active
                            ? 'liquid-btn-emerald text-white'
                            : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[12px] text-slate-400">
                    {leaderboardMode === 'simulatore'
                      ? 'Tocca un giocatore per lo storico simulato.'
                      : compareMode
                        ? `Scegli 2 giocatori da confrontare (${compareIds.length}/2).`
                        : 'Tocca un giocatore per la scheda, oppure confrontane due.'}
                  </p>
                  {leaderboardMode === 'simulatore' && isAdmin && (
                    <button
                      type="button"
                      disabled={resetSimulationBusy || simulationResults.length === 0}
                      onClick={() => {
                        setShowResetSimulation((current) => !current);
                        setResetSimulationText('');
                        setResetSimulationMessage(null);
                      }}
                      aria-label="Resetta statistiche simulatore"
                      title="Resetta statistiche simulatore"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300/50 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-black text-rose-100 transition active:scale-95 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                  )}
                  {leaderboardMode === 'reali' && (
                  <button
                    type="button"
                    aria-pressed={compareMode}
                    onClick={() => {
                      setCompareMode((value) => !value);
                      setCompareIds([]);
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold transition active:scale-95 ${
                      compareMode
                        ? 'border-emerald-300/50 bg-emerald-400/20 text-emerald-100'
                        : 'border-white/15 bg-white/10 text-slate-200'
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5" /> {compareMode ? 'Annulla' : 'Confronta'}
                  </button>
                  )}
                </div>

                {leaderboardMode === 'simulatore' && isAdmin && showResetSimulation && (
                  <div className="mb-3 rounded-2xl border border-rose-300/35 bg-rose-500/10 p-3">
                    <p className="text-[12px] font-bold leading-snug text-white">
                      Conferma forte: verranno cancellate tutte le {simulationResults.length} partite
                      simulate e la Classifica Simulatore tornerà a zero.
                    </p>
                    <p className="mt-1 text-[11px] font-semibold leading-snug text-rose-100/90">
                      Prima scarica un backup da Pannello admin. Non vengono toccate partite reali,
                      pagelle, carte, stanze o tornei.
                    </p>
                    <label className="mt-2 block text-[11px] font-black uppercase tracking-wide text-rose-100">
                      Scrivi RESET per confermare
                      <input
                        value={resetSimulationText}
                        onChange={(event) => setResetSimulationText(event.target.value)}
                        autoComplete="off"
                        className="mt-1 w-full rounded-xl border border-rose-300/40 bg-slate-950/70 px-3 py-2 text-sm font-black text-white outline-none focus:border-rose-200"
                        placeholder="RESET"
                      />
                    </label>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" disabled={resetSimulationBusy} onClick={() => { setShowResetSimulation(false); setResetSimulationText(''); }} className="rounded-xl border border-white/15 bg-white/[0.06] py-2 text-[12px] font-black text-white disabled:opacity-40">Annulla</button>
                      <button
                        type="button"
                        disabled={resetSimulationBusy || resetSimulationText.trim() !== 'RESET'}
                        onClick={async () => {
                          setResetSimulationBusy(true);
                          setResetSimulationMessage(null);
                          try {
                            const deleted = await handleResetSimulationStats();
                            setShowResetSimulation(false);
                            setResetSimulationText('');
                            setSelectedSimulationPlayerId(null);
                            setResetSimulationMessage(`Statistiche simulatore resettate: ${deleted} partite simulate cancellate.`);
                          } catch (error) {
                            setResetSimulationMessage(error instanceof Error ? error.message : 'Reset non riuscito.');
                          } finally {
                            setResetSimulationBusy(false);
                          }
                        }}
                        className="rounded-xl bg-rose-500 py-2 text-[12px] font-black text-white disabled:opacity-40"
                      >
                        {resetSimulationBusy ? 'Reset in corso…' : 'Cancella tutto'}
                      </button>
                    </div>
                  </div>
                )}
                {leaderboardMode === 'simulatore' && isAdmin && resetSimulationMessage && (
                  <p className="mb-3 text-[11px] font-bold text-rose-100" role="status">{resetSimulationMessage}</p>
                )}

                {/* Lista Giocatori: tap apre la scheda popup o seleziona per confronto */}
                <div className="space-y-2.5">
                  {leaderboardMode === 'simulatore' ? (
                    rankedSimulationPlayers.length === 0 ? (
                      <p className="text-xs text-slate-300 text-center py-4">Nessun profilo completato nel gruppo.</p>
                    ) : (
                      rankedSimulationPlayers.map(({ player, stats }, index) => (
                        <button
                          key={player.id}
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={`Apri scheda simulatore di ${player.name}`}
                          onClick={() => setSelectedSimulationPlayerId(player.id)}
                          className="w-full text-left p-3 rounded-2xl border transition-all active:scale-[0.99] bg-white/[0.05] hover:bg-white/[0.09] border-white/10"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="text-xs font-bold text-slate-400 w-4">#{index + 1}</span>
                              <PlayerAvatar name={player.name} color={player.color} avatarUrl={player.avatarUrl || undefined} className="w-9 h-9 text-xs shadow" />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-white">
                                  {player.name} <span className="text-[11px] text-slate-400 font-normal">({player.role})</span>
                                </p>
                                <p className="text-[12px] text-slate-300/80 mt-0.5">
                                  <strong className="text-white">{stats.presenze}</strong> presenze sim. •{' '}
                                  <strong className="text-emerald-300">{stats.gol}</strong> gol
                                  {stats.autogol > 0 ? <> • <strong className="text-rose-300">{stats.autogol}</strong> autogol</> : null}
                                  {' '}• <strong className="text-amber-300">{stats.mvpCount}</strong> MVP
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <span className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold block ${voteBadgeClass(stats.presenze > 0 ? (simulationSortBy === 'mediaFantavoto' ? stats.mediaFantavoto : stats.mediaVoto) : null)}`}>
                                {simulationSortBy === 'mediaFantavoto'
                                  ? formatFantavoto(stats.mediaFantavoto)
                                  : stats.mediaVoto.toFixed(2)}
                              </span>
                              <span className="text-[10px] text-slate-400 mt-0.5 block">
                                {simulationSortBy === 'mediaFantavoto' ? 'media fantavoto sim.' : 'media voto sim.'}
                              </span>
                            </div>
                          </div>
                        </button>
                      ))
                    )
                  ) : (
                    <>
                  {rankedFriends.length === 0 && (
                    <p className="text-xs text-slate-300 text-center py-4">Nessun profilo completato nel gruppo.</p>
                  )}
                  {rankedFriends.map((player, index) => (
                    <button
                      key={player.id}
                      type="button"
                      aria-haspopup={compareMode ? undefined : 'dialog'}
                      aria-pressed={compareMode ? compareIds.includes(player.id) : undefined}
                      aria-label={compareMode ? `Seleziona ${player.name} per il confronto` : `Apri scheda di ${player.name}`}
                      onClick={() =>
                        compareMode ? toggleComparePlayer(player.id) : setSelectedPlayerId(player.id)
                      }
                      className={`w-full text-left p-3 rounded-2xl border transition-all active:scale-[0.99] ${
                        compareMode && compareIds.includes(player.id)
                          ? 'border-emerald-300/60 bg-emerald-400/15'
                          : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold text-slate-400 w-4">
                            #{index + 1}
                          </span>
                          <PlayerAvatar
                            name={player.name}
                            color={player.color}
                            avatarUrl={player.avatarUrl || undefined}
                            className="w-9 h-9 text-xs shadow"
                          />
                          <div>
                            <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                              <span>{player.name}</span>
                              <span className="text-[11px] text-slate-400 font-normal">
                                ({player.role})
                              </span>
                              {player.isFixedGoalkeeper && (
                                <MuroBadge count={player.stats.goalkeeper?.muroCount ?? 0} />
                              )}
                            </p>
                            <p className="text-[12px] text-slate-300/80 mt-0.5">
                              <strong className="text-white">
                                {player.stats.presenze}
                              </strong>{' '}
                              presenze •{' '}
                              <strong className="text-emerald-300">
                                {player.stats.gol}
                              </strong>{' '}
                              gol{player.stats.autogol > 0 ? <> • <strong className="text-rose-300">{player.stats.autogol}</strong> autogol</> : null} •{' '}
                              <strong className="text-amber-300">{player.stats.mvpCount}</strong> MVP
                              {player.stats.goalkeeper && (
                                <>
                                  {' '}• <strong className="text-cyan-200">{player.stats.goalkeeper.cleanSheets}</strong> clean sheet •{' '}
                                  <strong className="text-cyan-200">{player.stats.goalkeeper.saves}</strong> parate clamorose
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        {compareMode && compareIds.includes(player.id) && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-slate-950">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="shrink-0 text-right">
                          {sortBy === 'overall' ? (
                            <>
                              <span className={`px-2.5 py-1 rounded-xl border text-sm font-extrabold block ${OVERALL_BADGE_CLASS[player.card.tier]}`}>
                                {player.card.overall}{player.card.provisional ? '*' : ''}
                              </span>
                              <span className="text-[10px] text-slate-400 mt-0.5 block whitespace-nowrap">
                                {player.card.tierLabel.replace('Carta ', '')}
                                {player.card.provisional
                                  ? ' · provvisoria'
                                  : ` · ${player.card.voterCount} ${player.card.voterCount === 1 ? 'voto' : 'voti'}${player.card.starsProvisional ? ' · stelle da votare' : ''}`}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold block ${voteBadgeClass(player.stats.presenze > 0 ? (sortBy === 'mediaFantavoto' ? player.stats.mediaFantavoto : player.stats.mediaVoto) : null)}`}>
                                {sortBy === 'mediaFantavoto' ? formatFantavoto(player.stats.mediaFantavoto) : player.stats.mediaVoto.toFixed(2)}
                              </span>
                              <span className="text-[10px] text-slate-400 mt-0.5 block">
                                {sortBy === 'mediaFantavoto' ? 'media fantavoto' : 'media voto'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                    </>
                  )}
                </div>
              </div>

              {leaderboardMode === 'simulatore' && selectedSimulationPlayer && (
                <SimulationPlayerPopup
                  entry={selectedSimulationPlayer}
                  onClose={() => setSelectedSimulationPlayerId(null)}
                />
              )}
              {leaderboardMode === 'reali' && selectedPlayer && (
                <PlayerInfoPopup
                  player={selectedPlayer}
                  insights={playerInsightsById[selectedPlayer.id]}
                  onClose={() => setSelectedPlayerId(null)}
                />
              )}
              {leaderboardMode === 'reali' && compareMode && comparePlayers.length === 2 && (
                <ComparePlayersModal
                  first={comparePlayers[0]}
                  second={comparePlayers[1]}
                  onClose={() => setCompareIds([])}
                />
              )}
            </div>
  );
}

import { Flame, Star, Trophy } from 'lucide-react';
import type { PlayerInsights } from '../../domain/playerInsights';
import { voteColorClass } from '../../domain/voteColor';

const resultStyles: Record<string, string> = {
  V: 'border-emerald-300/40 bg-emerald-400/20 text-emerald-200',
  P: 'border-amber-300/40 bg-amber-400/20 text-amber-200',
  S: 'border-rose-300/40 bg-rose-400/20 text-rose-200',
  '—': 'border-white/15 bg-white/10 text-slate-300',
};

/** Forma ultime 5, miglior voto, streak presenze e conteggio MVP. */
export function PlayerInsightsCard({
  insights,
  compact = false,
}: {
  insights: PlayerInsights | undefined;
  compact?: boolean;
}) {
  const safe: PlayerInsights = insights ?? {
    mvpCount: 0,
    bestVote: null,
    attendanceStreak: 0,
    form: [],
  };
  return (
    <div className="rounded-3xl border border-white/10 bg-black/25 p-3.5 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Forma ultime 5
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200">
          <Trophy className="h-3.5 w-3.5" /> {safe.mvpCount} MVP
        </span>
      </div>

      {safe.form.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Forma ultime cinque partite">
          {safe.form.map((entry) => (
            <span
              key={entry.matchId}
              title={`${entry.label} · voto ${entry.vote?.toFixed(2) ?? '—'} · ${entry.goals} gol${entry.isMvp ? ' · MVP' : ''}`}
              className={`inline-flex min-w-11 flex-col items-center rounded-xl border px-1.5 py-1 ${resultStyles[entry.result]}`}
            >
              <span className="text-[12px] font-extrabold leading-none">
                {entry.result}
                {entry.isMvp ? ' ★' : ''}
              </span>
              <span
                className={`mt-0.5 text-[10px] font-extrabold leading-none ${voteColorClass(entry.vote, 'opacity-90')}`}
              >
                {entry.vote === null ? '—' : entry.vote.toFixed(1)}
              </span>
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-1.5 text-[12px] text-slate-400">Nessuna partita completata ancora.</p>
      )}

      <div className={`mt-3 grid grid-cols-2 gap-2 ${compact ? '' : 'sm:grid-cols-2'}`}>
        <div className="rounded-2xl bg-white/[0.04] px-3 py-2">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
            <Star className="h-3.5 w-3.5 text-amber-300" /> Miglior voto
          </span>
          <span
            className={`mt-0.5 block text-base font-extrabold ${voteColorClass(safe.bestVote, 'text-white')}`}
          >
            {safe.bestVote === null ? '—' : safe.bestVote.toFixed(2)}
          </span>
        </div>
        <div className="rounded-2xl bg-white/[0.04] px-3 py-2">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
            <Flame className="h-3.5 w-3.5 text-emerald-300" /> Presenze consecutive
          </span>
          <span className="mt-0.5 block text-base font-extrabold text-white">
            {safe.attendanceStreak}
          </span>
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        V/P/S dal risultato della tua squadra; ★ = MVP. A parità di voto spareggiano i gol,
        poi MVP condiviso.
      </p>
    </div>
  );
}

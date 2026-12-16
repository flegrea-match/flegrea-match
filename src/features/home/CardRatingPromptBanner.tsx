import { ChevronRight, Star } from 'lucide-react';
import { useMemo } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';

/**
 * Avviso compatto in Home per valutare le stats delle carte compagni.
 * Mostra il progresso personale e porta dritto alla scheda del primo
 * compagno non ancora valutato. Quando tutti sono valutati sparisce.
 */
export function CardRatingPromptBanner() {
  const { authUser, friends, cardRatings, setActiveTab, setSelectedPlayerId } =
    useBrotherhood();

  const prompt = useMemo(
    () => getCardRatingPromptState(authUser?.uid, friends, cardRatings),
    [authUser?.uid, cardRatings, friends],
  );
  if (!prompt) return null;

  const progressPercent = Math.round((prompt.ratedCount / prompt.totalCount) * 100);
  const openNextPlayer = () => {
    setSelectedPlayerId(prompt.nextPlayer.id);
    setActiveTab('stats');
  };

  return (
    <section
      aria-label="Valuta le carte dei compagni"
      className="liquid-glass relative overflow-hidden rounded-[24px] border border-amber-300/25 p-3.5"
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-amber-400/20 blur-2xl" />
      <div className="relative flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-400/15 text-amber-200">
          <Star className="h-5 w-5 fill-amber-300/30" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="truncate text-sm font-extrabold leading-tight text-white">
              Valuta le carte dei compagni
            </h3>
            <span className="shrink-0 text-xs font-extrabold tabular-nums text-amber-200">
              {prompt.ratedCount}/{prompt.totalCount}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs leading-snug text-slate-300">
            {prompt.remainingCount === 1
              ? `Manca solo ${prompt.nextPlayer.name}: dai i suoi 6 parametri.`
              : `Ti mancano ${prompt.remainingCount} compagni. Prossimo: ${prompt.nextPlayer.name}.`}
          </p>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/40"
            role="progressbar"
            aria-label={`Compagni valutati ${prompt.ratedCount} su ${prompt.totalCount}`}
            aria-valuemin={0}
            aria-valuemax={prompt.totalCount}
            aria-valuenow={prompt.ratedCount}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={openNextPlayer}
          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
        >
          Valuta ora <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}

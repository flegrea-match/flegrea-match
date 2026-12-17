import { ChevronRight, Gamepad2, Lock, Sparkles, Star } from 'lucide-react';
import { useMemo } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';

/**
 * Riga compatta in Home, sempre della stessa altezza:
 * - se mancano valutazioni carte: due box affiancati, progresso carte
 *   a sinistra e novità Simulatore draft a destra;
 * - se tutte le carte sono valutate: il box carte scompare del tutto
 *   e il Simulatore draft occupa tutta la larghezza orizzontale.
 * Se mancano valutazioni il simulatore si apre comunque sulla sua
 * schermata bloccata.
 */
export function CardRatingPromptBanner() {
  const {
    authUser,
    friends,
    cardRatings,
    setActiveTab,
    setSelectedPlayerId,
    setScreenMode,
  } = useBrotherhood();

  const prompt = useMemo(
    () => getCardRatingPromptState(authUser?.uid, friends, cardRatings),
    [authUser?.uid, cardRatings, friends],
  );

  if (!authUser) return null;

  const cardsComplete = !prompt;
  const rowHeightClass = 'h-[154px]';

  if (cardsComplete) {
    return (
      <section
        aria-label="Novità Simulatore draft"
        className={`liquid-glass relative flex w-full min-w-0 items-center overflow-hidden rounded-[22px] border border-emerald-300/25 p-3 ${rowHeightClass}`}
      >
        <div className="pointer-events-none absolute -left-8 -top-10 h-24 w-24 rounded-full bg-emerald-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -right-6 h-28 w-28 rounded-full bg-cyan-400/15 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/35 bg-emerald-400/15 text-emerald-200">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <h3 className="min-w-0 text-[14px] font-extrabold leading-tight text-white">
                Simulatore draft
              </h3>
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-400 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-slate-950">
                <Sparkles className="h-2.5 w-2.5" /> New
              </span>
            </div>
            <p className="mt-0.5 text-[11px] font-bold text-emerald-200">Novità Beta 1.1</p>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
              Prova il draft e simula la partita.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setScreenMode('simulator')}
            className="liquid-btn-emerald inline-flex shrink-0 items-center justify-center gap-1 rounded-full px-3 py-2.5 text-[11px] font-extrabold text-white active:scale-[0.98]"
            aria-label="Gioca ora al Simulatore draft"
          >
            Gioca ora <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </section>
    );
  }

  const { ratedCount, totalCount } = prompt;
  const progressPercent = totalCount ? Math.round((ratedCount / totalCount) * 100) : 100;

  const openNextPlayer = () => {
    setSelectedPlayerId(prompt.nextPlayer.id);
    setActiveTab('stats');
  };

  return (
    <div
      className={`grid grid-cols-2 items-stretch gap-2.5 ${rowHeightClass}`}
      aria-label="Carte e simulatore"
    >
      <section
        aria-label="Valuta le carte dei compagni"
        className="liquid-glass relative flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-amber-300/25 p-3"
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-400/15 text-amber-200">
              <Star className="h-4 w-4 fill-amber-300/30" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[12px] font-extrabold leading-tight text-white">
                Valuta le carte
              </h3>
              <p className="mt-0.5 text-[11px] font-extrabold tabular-nums text-amber-200">
                {ratedCount}/{totalCount} compagni
              </p>
            </div>
          </div>

          <p className="mt-2 min-h-8 text-[11px] leading-snug text-slate-300">
            {prompt.remainingCount === 1
              ? `Manca solo ${prompt.nextPlayer.name}.`
              : `Mancano ${prompt.remainingCount}. Prossimo: ${prompt.nextPlayer.name}.`}
          </p>

          <div
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/40"
            role="progressbar"
            aria-label={`Compagni valutati ${ratedCount} su ${totalCount}`}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-valuenow={ratedCount}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={openNextPlayer}
            className="mt-auto inline-flex w-full items-center justify-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2 py-2 text-[11px] font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
          >
            Valuta ora <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </section>

      <section
        aria-label="Novità Simulatore draft"
        className="liquid-glass relative flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-emerald-300/25 p-3"
      >
        <div className="pointer-events-none absolute -left-8 -top-10 h-24 w-24 rounded-full bg-emerald-400/20 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-300/35 bg-emerald-400/15 text-emerald-200">
              <Gamepad2 className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="min-w-0 text-[12px] font-extrabold leading-tight text-white">
                  Simulatore draft
                </h3>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-400 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-slate-950">
                  <Sparkles className="h-2.5 w-2.5" /> New
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-bold text-emerald-200">Novità Beta 1.1</p>
            </div>
          </div>

          <p className="mt-2 min-h-8 text-[11px] leading-snug text-slate-300">
            Completa le carte per sbloccarlo.
          </p>

          <div className="mt-1 flex h-1.5 items-center" aria-hidden="true">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScreenMode('simulator')}
            className="mt-auto inline-flex w-full items-center justify-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-2 text-[11px] font-extrabold text-amber-100 active:scale-[0.98]"
            aria-label="Apri il Simulatore draft bloccato finché non completi le carte"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" /> Apri simulatore
          </button>
        </div>
      </section>
    </div>
  );
}

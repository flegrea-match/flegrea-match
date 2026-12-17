import { useMemo, useState } from 'react';
import { Minus, Plus, Star, Trash2 } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  CARD_RATING_MAX,
  CARD_RATING_MIN,
  GOALKEEPER_CARD_STATS,
  OUTFIELD_CARD_STATS,
  cardRatingKindForPlayer,
  provisionalCardValues,
  type CardRatingValues,
  type PlayerCardStatKey,
} from '../../domain/playerCard';
import type { Player } from '../../domain/types';

/**
 * Valutazione carta di un compagno: sei slider FIFA 40-99.
 * Si vede solo la propria valutazione; agli altri arriva la media aritmetica
 * aggregata sulla carta, mai i voti singoli.
 */
export function CardRatingEditor({ target, compact = false }: { target: Player; compact?: boolean }) {
  const { authUser, cardRatings, cardRatingSaving, handleSaveCardRating, handleDeleteOwnCardRating } = useBrotherhood();
  const kind = cardRatingKindForPlayer(target);
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  const own = useMemo(
    () => cardRatings.find((rating) => rating.voterUid === authUser?.uid && rating.targetUid === target.id && rating.kind === kind),
    [authUser?.uid, cardRatings, kind, target.id],
  );
  const initial = useMemo<CardRatingValues>(
    () => own?.values ?? provisionalCardValues(target),
    // target identity/role changes reset sliders below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [own, target.id, kind],
  );
  const [values, setValues] = useState<CardRatingValues>(initial);
  const [open, setOpen] = useState(!compact);
  const [initialKey, setInitialKey] = useState('');
  const nextInitialKey = `${target.id}:${kind}:${JSON.stringify(initial)}`;
  if (initialKey !== nextInitialKey) {
    setInitialKey(nextInitialKey);
    setValues(initial);
  }

  if (!authUser || authUser.uid === target.id) return null;

  const setValue = (key: PlayerCardStatKey, value: number) =>
    setValues((current) => ({ ...current, [key]: Math.min(CARD_RATING_MAX, Math.max(CARD_RATING_MIN, Math.round(value))) }));

  return (
    <section className="rounded-[24px] border border-cyan-300/25 bg-cyan-400/[0.07] p-3.5 text-left">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-2 text-left">
        <span>
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-white"><Star className="h-4 w-4 text-amber-300" /> Valuta la sua carta</span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">
            {own ? 'Hai già valutato: puoi modificare quando vuoi.' : 'Sei parametri FIFA da 40 a 99.'} Solo la media aritmetica dei compagni è visibile.
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white">{open ? 'Chiudi' : own ? 'Modifica' : 'Valuta'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-2.5">
          {definitions.map(({ key, label }) => {
            const value = values[key] ?? 65;
            return (
              <div key={key} className="grid grid-cols-[44px_1fr_42px] items-center gap-2">
                <label htmlFor={`card-${target.id}-${key}`} className="text-xs font-black text-white">
                  {key}<span className="block text-[9px] font-semibold normal-case text-slate-400">{label}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label={`Diminuisci ${label}`} onClick={() => setValue(key, value - 1)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white active:scale-95"><Minus className="h-3.5 w-3.5" /></button>
                  <input
                    id={`card-${target.id}-${key}`}
                    type="range"
                    min={CARD_RATING_MIN}
                    max={CARD_RATING_MAX}
                    step={1}
                    value={value}
                    onChange={(event) => setValue(key, Number(event.target.value))}
                    className="min-w-0 flex-1 accent-emerald-400"
                  />
                  <button type="button" aria-label={`Aumenta ${label}`} onClick={() => setValue(key, value + 1)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white active:scale-95"><Plus className="h-3.5 w-3.5" /></button>
                </div>
                <span className="rounded-xl bg-black/35 py-1 text-center text-sm font-black text-emerald-200">{value}</span>
              </div>
            );
          })}
          <div className={`grid gap-2 pt-1 ${own ? 'grid-cols-[1fr_auto]' : 'grid-cols-1'}`}>
            <button type="button" disabled={cardRatingSaving} onClick={() => void handleSaveCardRating(target.id, kind, values)} className="liquid-btn-emerald rounded-2xl py-2.5 text-xs font-extrabold text-white disabled:opacity-50">
              {cardRatingSaving ? 'Salvo…' : own ? 'Aggiorna valutazione' : 'Salva valutazione'}
            </button>
            {own && (
              <button type="button" disabled={cardRatingSaving} aria-label="Elimina la tua valutazione" onClick={() => void handleDeleteOwnCardRating(target.id)} className="flex items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 text-rose-100 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Minus, Plus, Star, Trash2 } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  CARD_RATING_MAX,
  CARD_RATING_MIN,
  GOALKEEPER_CARD_STATS,
  OUTFIELD_CARD_STATS,
  cardRatingKindForPlayer,
  hasCardStars,
  provisionalCardValues,
  type CardRatingStars,
  type CardRatingValues,
  type PlayerCardStatKey,
} from '../../domain/playerCard';
import type { Player } from '../../domain/types';
import { isTestAccountProfile } from '../../domain/testAccount';

/**
 * Valutazione carta di un compagno: sei slider FIFA 40-99 più Skill e
 * Piede debole da 0 a 5 stelle intere. Si vede solo la propria
 * valutazione; agli altri arriva la media aggregata sulla carta
 * (parametri arrotondati, stelle a 0,5), mai i voti singoli.
 * Le valutazioni legacy senza stelle vanno completate scegliendole.
 */
export function CardRatingEditor({ target, compact = false }: { target: Player; compact?: boolean }) {
  const { authUser, isTestAccountUser, cardRatings, cardRatingSaving, handleSaveCardRating, handleDeleteOwnCardRating } = useBrotherhood();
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
  const [stars, setStars] = useState<Partial<CardRatingStars>>(
    own && hasCardStars(own) ? { skillStars: own.skillStars, weakFootStars: own.weakFootStars } : {},
  );
  const [open, setOpen] = useState(!compact);
  const [dirty, setDirty] = useState(false);
  const [initialKey, setInitialKey] = useState('');
  const nextInitialKey = `${target.id}:${kind}:${JSON.stringify(initial)}:${own?.skillStars ?? ''}:${own?.weakFootStars ?? ''}`;
  if (initialKey !== nextInitialKey) {
    setInitialKey(nextInitialKey);
    // Uno snapshot realtime/ottimistico non deve azzerare slider o
    // stelle mentre l'utente sta ancora modificando la valutazione.
    if (!dirty) {
      setValues(initial);
      setStars(own && hasCardStars(own) ? { skillStars: own.skillStars, weakFootStars: own.weakFootStars } : {});
    }
  }
  const starsComplete = stars.skillStars !== undefined && stars.weakFootStars !== undefined;
  const legacyWithoutStars = Boolean(own) && !hasCardStars(own as { skillStars?: number; weakFootStars?: number });

  if (!authUser || authUser.uid === target.id) return null;
  if (isTestAccountUser || isTestAccountProfile(target)) {
    return (
      <section className="rounded-[24px] border border-cyan-300/25 bg-cyan-400/[0.07] p-3.5 text-left">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-white">
          <Star className="h-4 w-4 text-cyan-300" /> Carta in sola lettura
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
          {isTestAccountProfile(target)
            ? 'FlegreaTester è un account test e non è valutabile.'
            : 'Account test in sola lettura: puoi vedere overall e parametri, ma non valutare le carte.'}
        </p>
      </section>
    );
  }

  const setValue = (key: PlayerCardStatKey, value: number) => {
    setDirty(true);
    setValues((current) => ({ ...current, [key]: Math.min(CARD_RATING_MAX, Math.max(CARD_RATING_MIN, Math.round(value))) }));
  };
  const setStar = (key: keyof CardRatingStars, value: number) => {
    setDirty(true);
    setStars((current) => ({ ...current, [key]: value }));
  };

  return (
    <section className="rounded-[24px] border border-cyan-300/25 bg-cyan-400/[0.07] p-3.5 text-left">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-2 text-left">
        <span>
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-white"><Star className="h-4 w-4 text-amber-300" /> Valuta la sua carta</span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">
            {legacyWithoutStars
              ? 'Hai già votato i parametri: aggiungi Skill Moves e Weak Foot per completare la carta.'
              : own
                ? 'Hai già valutato: puoi modificare quando vuoi.'
                : 'Sei parametri FIFA da 40 a 99, più Skill Moves e Weak Foot da 0 a 5 stelle.'}{' '}
            Solo la media dei compagni è visibile.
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
          {([
            { key: 'skillStars', label: 'Skill Moves' },
            { key: 'weakFootStars', label: 'Weak Foot · piede debole' },
          ] as const).map(({ key, label }) => {
            const value = stars[key];
            return (
              <div key={key} className="flex items-center justify-between gap-2 rounded-2xl bg-black/25 px-3 py-2">
                <span className="min-w-0 text-xs font-black text-white">
                  {label}
                  <span className="block text-[9px] font-semibold text-slate-400">
                    {value === undefined ? 'Scegli da 0 a 5 stelle' : `${value}/5 stelle`}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1" role="radiogroup" aria-label={`${label}: scegli da 0 a 5 stelle`}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={value === 0}
                    aria-label={`${label}: 0 stelle`}
                    onClick={() => setStar(key, 0)}
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black active:scale-95 ${value === 0 ? 'bg-amber-300 text-slate-950' : 'bg-white/10 text-slate-300'}`}
                  >
                    0
                  </button>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={value === star}
                      aria-label={`${label}: ${star} ${star === 1 ? 'stella' : 'stelle'}`}
                      onClick={() => setStar(key, star)}
                      className="flex h-8 w-8 items-center justify-center rounded-full active:scale-95"
                    >
                      <Star className={`h-6 w-6 ${value !== undefined && star <= value ? 'fill-yellow-300 text-yellow-300' : 'fill-violet-300/35 text-violet-300/60'}`} />
                    </button>
                  ))}
                </span>
              </div>
            );
          })}
          {!starsComplete && (
            <p className="text-[11px] font-semibold text-amber-200">
              Scegli Skill Moves e Weak Foot per salvare la valutazione completa.
            </p>
          )}
          <div className={`grid gap-2 pt-1 ${own ? 'grid-cols-[1fr_auto]' : 'grid-cols-1'}`}>
            <button type="button" disabled={cardRatingSaving || !starsComplete} onClick={() => { if (!starsComplete) return; setDirty(false); void handleSaveCardRating(target.id, kind, values, stars as CardRatingStars); }} className="liquid-btn-emerald rounded-2xl py-2.5 text-xs font-extrabold text-white disabled:opacity-50">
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

import { useMemo, useState } from 'react';
import { Check, Download, MessageCircle, Share2, Trophy } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { StarRating } from '../../components/ui/StarRating';
import { buildMvpCardModels } from '../../domain/shareMvpCard';
import type { MatchRecord, Player } from '../../domain/types';
import { renderMvpCardPng } from '../../infrastructure/share/mvpCardImage';

/**
 * Carta speciale MVP della serata nel dettaglio partita.
 * Derivata a pagelle concluse: nessun dato nuovo su database.
 * MVP condivisi: selettore a pillole e condivisione singola.
 */
export function MvpSpecialCardSection({
  match,
  players,
}: {
  match: MatchRecord;
  players: readonly Player[];
}) {
  const { cardRatings } = useBrotherhood();
  const models = useMemo(
    () => buildMvpCardModels(match, players, cardRatings),
    [match, players, cardRatings],
  );
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showWhatsappFallback, setShowWhatsappFallback] = useState(false);

  const model = models.find((entry) => entry.playerId === selectedId) ?? models[0];
  if (!model) return null;

  const downloadPng = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = model.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const share = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setShowWhatsappFallback(false);
    try {
      const blob = await renderMvpCardPng(model);
      const file = new File([blob], model.fileName, { type: 'image/png' });
      const shareData: ShareData = {
        files: [file],
      };
      if (typeof navigator.share === 'function' && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setMessage(`Carta MVP di ${model.name} condivisa.`);
        return;
      }
      downloadPng(blob);
      const opened = window.open('https://wa.me/', '_blank', 'noopener,noreferrer');
      setShowWhatsappFallback(!opened);
      setMessage('Immagine PNG scaricata: allegala nella chat WhatsApp.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setMessage('Condivisione non riuscita: riprova tra un attimo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Carta speciale MVP della serata" className="space-y-3">
      {models.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-1" aria-label="Scegli MVP condiviso">
          {models.map((entry) => (
            <button
              key={entry.playerId}
              type="button"
              aria-pressed={entry.playerId === model.playerId}
              onClick={() => {
                setSelectedId(entry.playerId);
                setMessage('');
                setShowWhatsappFallback(false);
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold transition active:scale-95 ${
                entry.playerId === model.playerId
                  ? 'border-amber-200/70 bg-amber-400/25 text-amber-50'
                  : 'border-white/15 bg-white/[0.06] text-slate-300'
              }`}
            >
              🏆 {entry.name}
            </button>
          ))}
        </div>
      )}

      <article
        key={model.playerId}
        className="mvp-special-card relative mx-auto w-full max-w-[380px] overflow-hidden rounded-[34px] border border-amber-200/70 bg-[linear-gradient(155deg,rgba(251,191,36,.46),rgba(8,47,46,.92)_42%,rgba(146,64,14,.52)_74%,rgba(6,45,42,.95))] p-4 text-left shadow-[0_26px_65px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.38)] backdrop-blur-xl"
        aria-label={`Carta speciale MVP della serata di ${model.name}: overall ${model.overallLabel}, Skill Moves ${model.skillStarsLabel} stelle, Weak Foot ${model.weakFootStarsLabel} stelle, voto ${model.voteLabel}, ${model.goals} gol, fantavoto ${model.fantavotoLabel}`}
      >
        <div className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-amber-300/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-14 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="mvp-special-card__shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.28),transparent)]" />
        <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-white/70" />

        <div className="relative flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-100/70 bg-amber-400/25 px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
            <Trophy className="h-3.5 w-3.5" /> MVP della serata
          </span>
        </div>

        <div className="relative mt-3 flex min-h-[150px] items-start gap-2">
          <div className="w-[72px] shrink-0 pt-1 text-center">
            <span className="block text-[54px] font-black leading-[0.9] tracking-tighter text-amber-50 drop-shadow">
              {model.overall}
              {model.overallProvisional ? <span className="align-top text-2xl">*</span> : null}
            </span>
            <span className="mt-1.5 block text-sm font-black uppercase tracking-[0.18em] text-white">{model.role}</span>
            <span className="mx-auto my-2 block h-px w-9 bg-amber-100/60" />
            <span className="block text-xs font-extrabold text-white/80">#{model.jerseyNumber}</span>
            <span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-amber-100/70">Overall</span>
          </div>
          <div className="flex min-w-0 flex-1 justify-center pt-1">
            <PlayerAvatar
              name={model.name}
              color={model.color}
              avatarUrl={model.avatarUrl || undefined}
              className="h-[146px] w-[146px] max-w-full text-4xl shadow-[0_18px_42px_rgba(0,0,0,0.46)] ring-2 ring-amber-100/70"
            />
          </div>
          <div className="w-[44px] shrink-0 text-right text-[9px] font-black uppercase leading-tight tracking-wider text-white/65">
            Flegrea<br />Match
          </div>
        </div>

        <div className="relative mt-1 text-center">
          <p className="truncate px-2 text-[23px] font-black uppercase tracking-wide text-white drop-shadow">{model.name}</p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/65">
            {(model.favoriteRoles.length ? model.favoriteRoles.join(' • ') : model.role)}
            {model.isFixedGoalkeeper ? ' • Portiere fisso' : ''}
          </p>
        </div>

        <div className="relative mx-auto my-3 h-px w-[86%] bg-amber-100/50" />
        <div className="relative grid grid-cols-2 gap-x-8 gap-y-1.5 px-3">
          {model.stats.map((stat) => (
            <div key={stat.key} className="flex items-baseline gap-2" title={stat.label}>
              <span className="w-8 text-right text-[22px] font-black leading-none text-white">{stat.value}</span>
              <span className="text-sm font-black uppercase tracking-wider text-white/90">{stat.key}</span>
            </div>
          ))}
        </div>

        <div className="relative mx-auto my-3 h-px w-[86%] bg-amber-100/50" />
        <div className="relative space-y-1.5 px-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-bold text-white">Skill Moves</p>
            <StarRating value={model.skillStars} label="Skill Moves" starClassName="h-[18px] w-[18px]" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-bold text-white">Weak Foot</p>
            <StarRating value={model.weakFootStars} label="Weak Foot (piede debole)" starClassName="h-[18px] w-[18px]" />
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            { label: 'Voto', value: model.voteLabel },
            { label: 'Gol', value: String(model.goals) },
            { label: 'Fantavoto', value: model.fantavotoLabel },
          ].map((metric) => (
            <div key={metric.label} className="rounded-2xl border border-amber-100/35 bg-black/25 px-2 py-2">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-100/80">{metric.label}</span>
              <span className="block text-xl font-black text-white">{metric.value}</span>
            </div>
          ))}
        </div>

        <p className="relative mt-3 text-center text-[12px] font-bold text-white">
          {model.scoreLine}
        </p>
        <p className="relative mt-0.5 text-center text-[11px] font-medium text-white/65">
          {model.dateLine} • {model.locationLine}
          {model.overallProvisional ? ' • * overall provvisorio' : ''}
        </p>
      </article>

      <button
        type="button"
        disabled={busy}
        onClick={() => void share()}
        className="mx-auto flex w-full max-w-[380px] items-center justify-center gap-2 rounded-2xl border border-amber-200/55 bg-amber-400/20 py-3.5 text-sm font-extrabold text-amber-50 transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? <Download className="h-4 w-4 animate-pulse" /> : <Share2 className="h-4 w-4" />}
        {busy ? 'Creo carta MVP…' : `Condividi carta MVP${models.length > 1 ? ` di ${model.name}` : ''} su WhatsApp`}
      </button>
      {message && (
        <p className="flex items-center justify-center gap-1.5 text-center text-[12px] font-semibold text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </p>
      )}
      {showWhatsappFallback && (
        <a
          href="https://wa.me/"
          target="_blank"
          rel="noreferrer"
          className="mx-auto flex w-full max-w-[380px] items-center justify-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100"
        >
          <MessageCircle className="h-4 w-4" /> Apri WhatsApp
        </a>
      )}
    </section>
  );
}

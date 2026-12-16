import { useMemo, useState } from 'react';
import { Check, Download, Laugh, MessageCircle } from 'lucide-react';
import { buildFunnyPagelleModel } from '../../domain/shareFunnyPagelle';
import type { MatchRecord, Player } from '../../domain/types';
import type { MatchAwardVote } from '../../domain/awardVotes';
import { renderFunnyPagellePng } from '../../infrastructure/share/funnyPagelleImage';

/**
 * Pagella ironica dopo pagelle concluse: MVP/cucchiaio/bomber
 * automatici + premi divertenti votati. Nessun portiere automatico.
 * Stesso flusso share della pagella classica, nessun voto singolo.
 */
export function ShareFunnyPagelleButton({
  match,
  players,
  awardVotes = [],
}: {
  match: MatchRecord;
  players: readonly Player[];
  awardVotes?: readonly MatchAwardVote[];
}) {
  const model = useMemo(() => buildFunnyPagelleModel(match, players, awardVotes), [awardVotes, match, players]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showWhatsappFallback, setShowWhatsappFallback] = useState(false);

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
      const blob = await renderFunnyPagellePng(model);
      const file = new File([blob], model.fileName, { type: 'image/png' });
      const shareData: ShareData = {
        files: [file],
      };
      if (typeof navigator.share === 'function' && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setMessage('Pagella ironica condivisa.');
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
    <div className="space-y-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void share()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-400/15 py-3.5 text-sm font-extrabold text-amber-100 transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? <Download className="h-4 w-4 animate-pulse" /> : <Laugh className="h-4 w-4" />}
        {busy ? 'Creo pagella ironica…' : 'Condividi pagella ironica 😂'}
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
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100"
        >
          <MessageCircle className="h-4 w-4" /> Apri WhatsApp
        </a>
      )}
    </div>
  );
}

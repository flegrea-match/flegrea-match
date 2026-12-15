import { useMemo, useState } from 'react';
import { Check, Download, MessageCircle, Share2 } from 'lucide-react';
import { buildPagelleShareModel } from '../../domain/sharePagelle';
import type { MatchRecord, Player } from '../../domain/types';
import { renderPagellePng } from '../../infrastructure/share/pagelleImage';

/**
 * Condivisione pagelle concluse come PNG verticale.
 * iOS/Android: foglio di condivisione con file (WhatsApp incluso).
 * Fallback: download PNG + testo pronto su wa.me da allegare manualmente.
 */
export function SharePagelleButton({
  match,
  players,
}: {
  match: MatchRecord;
  players: readonly Player[];
}) {
  const model = useMemo(() => buildPagelleShareModel(match, players), [match, players]);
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
      const blob = await renderPagellePng(model);
      const file = new File([blob], model.fileName, { type: 'image/png' });
      const shareData: ShareData = {
        title: 'Pagelle FlegreaMatch',
        text: model.shareText,
        files: [file],
      };
      if (typeof navigator.share === 'function' && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setMessage('Pagelle condivise.');
        return;
      }
      downloadPng(blob);
      const opened = window.open(model.whatsappUrl, '_blank', 'noopener,noreferrer');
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
        className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? <Download className="h-4 w-4 animate-pulse" /> : <Share2 className="h-4 w-4" />}
        {busy ? 'Creo immagine pagelle…' : 'Condividi pagelle su WhatsApp'}
      </button>
      {message && (
        <p className="flex items-center justify-center gap-1.5 text-center text-[12px] font-semibold text-emerald-200">
          <Check className="h-3.5 w-3.5" /> {message}
        </p>
      )}
      {showWhatsappFallback && (
        <a
          href={model.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100"
        >
          <MessageCircle className="h-4 w-4" /> Apri WhatsApp con testo pagelle
        </a>
      )}
    </div>
  );
}

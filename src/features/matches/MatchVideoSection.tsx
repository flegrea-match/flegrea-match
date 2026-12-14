import { useState, type FormEvent } from 'react';
import { ExternalLink, PlaySquare, Plus, Trash2 } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { MAX_YOUTUBE_LINKS } from '../../domain/constants';
import { parseYoutubeLinksInput, youtubeEmbedUrl } from '../../domain/youtubeLinks';
import type { MatchRecord } from '../../domain/types';

/**
 * Video della partita: tutti vedono/aprono, solo Antonio aggiunge,
 * modifica o rimuove link. Il divieto è imposto anche da repository
 * e regole Firestore, non solo nascondendo i controlli.
 */
export function MatchVideoSection({ match }: { match: MatchRecord }) {
  const { isVideoEditor, matchSaving, handleSaveYoutubeLinks, triggerToast } = useBrotherhood();
  const [input, setInput] = useState('');
  const links = match.youtubeLinks ?? [];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseYoutubeLinksInput(input, links);
    if (!parsed.ok) {
      triggerToast(parsed.error);
      return;
    }
    const saved = await handleSaveYoutubeLinks(match.id, parsed.links);
    if (saved) setInput('');
  };

  const remove = async (linkToRemove: string) => {
    await handleSaveYoutubeLinks(
      match.id,
      links.filter((link) => link !== linkToRemove),
    );
  };

  return (
    <section className="liquid-glass rounded-[30px] p-4" aria-label="Video partita">
      <div className="flex items-start justify-between gap-3 px-1">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <PlaySquare className="h-4 w-4 text-rose-300" /> Video partita
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {links.length
              ? `${links.length} ${links.length === 1 ? 'video YouTube' : 'video YouTube'} della partita.`
              : 'Nessun video YouTube collegato a questa partita.'}
          </p>
        </div>
        {isVideoEditor && (
          <span className="shrink-0 rounded-full border border-rose-300/35 bg-rose-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-200">
            Video editor
          </span>
        )}
      </div>

      {links.length > 0 && (
        <div className="mt-3 space-y-3">
          {links.map((link, index) => {
            const embedUrl = youtubeEmbedUrl(link);
            return (
              <article
                key={link}
                className="overflow-hidden rounded-[22px] border border-white/10 bg-black/30"
              >
                {embedUrl && (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={embedUrl}
                      title={`Video partita ${index + 1}`}
                      className="h-full w-full"
                      loading="lazy"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-rose-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Apri video {index + 1} su YouTube</span>
                  </a>
                  {isVideoEditor && (
                    <button
                      type="button"
                      disabled={matchSaving}
                      onClick={() => void remove(link)}
                      aria-label={`Rimuovi video ${index + 1}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" /> Rimuovi
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isVideoEditor ? (
        <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-2">
          <label className="block text-[11px] font-semibold text-slate-300">
            Incolla uno o più link YouTube
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              rows={3}
              placeholder="https://youtu.be/…&#10;https://www.youtube.com/watch?v=…"
              className="liquid-input mt-1 w-full resize-none px-3 py-2.5 text-xs text-white placeholder-slate-500"
            />
          </label>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Puoi incollare più link separati da spazio o a capo. Massimo {MAX_YOUTUBE_LINKS} video
            per partita; duplicati rimossi automaticamente.
          </p>
          <button
            type="submit"
            disabled={matchSaving || !input.trim()}
            className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> {matchSaving ? 'Salvataggio…' : 'Aggiungi video'}
          </button>
        </form>
      ) : (
        links.length === 0 && (
          <p className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[11px] text-slate-400">
            Quando Antonio caricherà il video, comparirà qui per tutti i membri.
          </p>
        )
      )}
    </section>
  );
}

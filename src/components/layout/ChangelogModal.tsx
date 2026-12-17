import { Sparkles, X } from 'lucide-react';
import { CHANGELOG } from '../../domain/changelog';

export function ChangelogModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Novità aggiornamenti"
      onClick={onClose}
    >
      <div
        className="liquid-glass flex max-h-[calc(var(--app-height,100dvh)-32px)] w-full max-w-[430px] flex-col overflow-hidden rounded-[28px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="liquid-glass-subtle flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
              <Sparkles className="h-4.5 w-4.5 text-amber-300" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-white">Novità</h3>
              <p className="text-[11px] text-slate-400">Cosa cambia a ogni aggiornamento</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Chiudi novità"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
          {CHANGELOG.map((entry, entryIndex) => (
            <section
              key={entry.version}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-white">{entry.version}</h4>
                {entryIndex === 0 && (
                  <span className="rounded-full border border-amber-300/50 bg-amber-400/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-200">
                    New
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] font-semibold text-emerald-200">{entry.title}</p>
              <ul className="mt-2 list-disc space-y-2 pl-5 marker:text-emerald-300">
                {entry.items.map((item) => (
                  <li key={item.title} className="text-[12px] leading-relaxed text-slate-200">
                    <span className="font-bold text-white">{item.title}</span>
                    <span className="mt-0.5 block text-slate-300/90">{item.description}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

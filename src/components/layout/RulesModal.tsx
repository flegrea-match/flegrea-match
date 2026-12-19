import { X } from 'lucide-react';

interface RulesSection {
  title: string;
  items: string[];
}

const SECTIONS: RulesSection[] = [
  {
    title: 'Pagelle',
    items: [
      'Chi ha giocato vota gli altri da 4 a 10, a mezzi voti.',
      'I voti restano segreti fino alla chiusura.',
      'Chi non vota dà 6 a tutti.',
      'Il tuo voto è la media ricevuta, arrotondata al mezzo voto.',
    ],
  },
  {
    title: 'MVP',
    items: [
      'MVP: media voto più alta.',
      'A pari media, vince chi ha fatto più gol.',
      'A pagelle chiuse riceve la carta oro MVP della serata, condivisibile su WhatsApp.',
    ],
  },
  {
    title: 'Fantavoto',
    items: [
      'Fantavoto = voto + bonus − malus.',
      'Gol +0,25 (max +3) • MVP +0,50 • Parata clamorosa +0,25.',
      'Autogol −0,50.',
    ],
  },
  {
    title: 'Top, Flop e pagella ironica',
    items: [
      'Top 5 e Flop 5 seguono il fantavoto.',
      'Con le pagelle voti anche goffo, gasato, fantasma, teatrale e sfortunato.',
      'Premi opzionali e segreti fino a chiusura; vincitori nella pagella ironica.',
    ],
  },
  {
    title: 'Carta e Overall',
    items: [
      'I compagni votano i tuoi 6 parametri da 40 a 99.',
      'Ogni parametro è la media dei voti ricevuti.',
      'Overall = media dei 6 parametri.',
      'Skill Moves e Weak Foot: voti da 0 a 5 stelle, sulla carta la media a mezza stella (es. 3,5).',
      'Con * overall e parametri sono provvisori: nessuno ti ha ancora votato. Se mancano solo le stelle, overall e parametri restano quelli votati.',
    ],
  },
];

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-3 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Come funzionano i punteggi"
      onClick={onClose}
    >
      <div
        className="liquid-glass flex max-h-[calc(var(--app-height,100dvh)-32px)] w-full max-w-[430px] flex-col overflow-hidden rounded-[28px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold text-white">
              Come funzionano i punteggi
            </h3>
            <p className="text-[11px] text-slate-400">Pagelle, fantavoto e carte</p>
          </div>
          <button
            type="button"
            aria-label="Chiudi informazioni punteggi"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5"
            >
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                {section.title}
              </h4>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] leading-snug text-slate-200">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

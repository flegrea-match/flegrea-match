import { X } from 'lucide-react';

interface RulesSection {
  title: string;
  items: string[];
}

const SECTIONS: RulesSection[] = [
  {
    title: 'Pagelle',
    items: [
      'Dopo il risultato, ogni giocante ha 12 ore per confermare gol, autogol ed eventuali parate, anche se valgono 0; scadute le 12 ore, le dichiarazioni mancanti valgono 0 automatico e non bloccano le pagelle.',
      'Le pagelle le apre solo l’admin, con scadenza da 3 a 12 ore.',
      'Vota solo chi ha giocato: gli slider partono da 6, voto base da 4.0 a 10.0, step 0.5, niente voto a sé stessi o agli esterni.',
      'I voti sono segreti finché le pagelle sono aperte: si vede solo chi ha votato e la copertura esplicita.',
      'I voti si possono modificare fino a chiusura o scadenza.',
      'A chiusura, ogni voto mancante vale 6 implicito per ciascun altro giocante: se nessuno vota, tutti hanno media base 6.',
      'Il voto base è la media dei voti ricevuti dagli altri giocanti, arrotondata al mezzo voto più vicino: 6,61 diventa 6,5 e 6,76 diventa 7.',
      'Le pagelle si finalizzano automaticamente quando tutti hanno votato oppure alla scadenza, senza intervento dell’admin; medie, MVP, fantavoti e statistiche contano subito.',
    ],
  },
  {
    title: 'MVP',
    items: [
      'MVP è chi ha la media voto base più alta tra chi ha giocato.',
      'A parità di media spareggiano i gol fatti; se pari anche nei gol, MVP condiviso.',
      'Il bonus MVP si aggiunge dopo nel fantavoto e non influenza la scelta dell’MVP.',
    ],
  },
  {
    title: 'Fantavoto: bonus e malus',
    items: [
      'Fantavoto = media voto base + bonus/malus. Il voto base massimo è 10; il fantavoto può superare 10 con i bonus.',
      'Gol: +0,25 ciascuno, massimo +3.',
      'MVP: +0,50.',
      'Parata clamorosa del portiere fisso: +0,25 ciascuna.',
      'Autogol: −0,50 ciascuno.',
    ],
  },
  {
    title: 'Top 5 e Flop 5',
    items: [
      'A pagelle chiuse vengono mostrati Top 5 e Flop 5 per fantavoto della partita.',
      'Puoi condividere anche la pagella ironica: MVP, cucchiaio di legno, bomber, muro e fantasma della serata.',
    ],
  },
  {
    title: 'Carta giocatore',
    items: [
      'I sei parametri FIFA li votano i compagni, non le pagelle: movimento VEL velocità, TIR tiro, PAS passaggio, DRI dribbling, DIF difesa, FIS fisico.',
      'Portiere fisso o ruolo principale POR: TUF tuffo, PRE presa, RIN rinvio, RIF riflessi, VEL velocità, POS posizionamento.',
      'Ogni membro attivo può valutare ogni altro membro da 40 a 99, mai sé stesso, e modificare la valutazione quando vuole dalla scheda Classifiche o da Profilo → Valuta compagni.',
      'Sulla carta compare, per ogni parametro, la media aritmetica arrotondata dei voti ricevuti e il numero di votanti; i voti singoli non vengono mostrati. Overall = media dei sei parametri finali.',
      'Senza valutazioni la carta è provvisoria con valori base dal ruolo. Carta Oro da 80, Argento da 70, Bronzo da 60, Crisi sotto 60.',
    ],
  },
];

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Pagelle"
      onClick={onClose}
    >
      <div
        className="liquid-glass flex max-h-[calc(var(--app-height,100dvh)-32px)] w-full max-w-[430px] flex-col overflow-hidden rounded-[28px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold text-white">
              Pagelle
            </h3>
            <p className="text-[11px] text-slate-400">Fantavoto e punteggi</p>
          </div>
          <button
            type="button"
            aria-label="Chiudi pagelle e fantavoto"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-3"
            >
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                {section.title}
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-slate-200">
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

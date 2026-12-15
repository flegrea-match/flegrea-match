import { X } from 'lucide-react';

interface RulesSection {
  title: string;
  items: string[];
}

const SECTIONS: RulesSection[] = [
  {
    title: 'Convocati e lista d’attesa',
    items: [
      'I convocati sono i primi che confermano fino a capienza: 5v5 fino a 10 meno gli esterni, 8v8 fino a 8 Brotherhood.',
      'Chi conferma dopo va in lista d’attesa e sale automaticamente se qualcuno si tira fuori.',
      'Solo chi ha giocato riceve voti, statistiche e notifiche pagelle.',
    ],
  },
  {
    title: 'Squadre e slot',
    items: [
      'Tutti i membri possono spostare i giocatori negli slot liberi per formare Bianchi e Neri o la formazione 8v8.',
      'Non si può rubare uno slot occupato: prima va liberato.',
      'Gli esterni temporanei 5v5 sono Esterni 1–5 e possono essere spostati come gli altri.',
    ],
  },
  {
    title: 'Campi e quota',
    items: [
      'Campo di default: Innaro. Zeus e Maracanà sono alternative secondarie.',
      'Innaro, Zeus e Maracanà sono campi di calcio a 5 e costano 6 € a persona.',
      'Si può sempre scrivere manualmente un altro campo e un’altra quota.',
      'Se la partita è a Innaro, in Home compare il tasto WhatsApp per prenotare con Gennaro.',
    ],
  },
  {
    title: 'Sondaggi e passaggi',
    items: [
      'Solo l’admin crea i sondaggi: giorno/orario, doccia spogliatoio Sì/No e auto.',
      'Ogni sondaggio si riferisce alla prossima partita più vicina: uno solo per tipo, niente duplicati.',
      'Il voto è modificabile finché il sondaggio è aperto e i risultati mostrano i nomi.',
      'Chi prende la macchina si segnala come autista; gli altri possono richiedergli un passaggio e lui accetta o rifiuta.',
      'Puoi anche toccare “Richiedi passaggio a tutti”: arriva una notifica ai convocati, chi vuole si offre e tu scegli chi ti dà il passaggio.',
      'Accettazioni, rifiuti e conferme arrivano con notifica.',
    ],
  },
  {
    title: 'Risultato, gol e autogol',
    items: [
      'Il risultato lo segna il creatore della partita oppure l’admin.',
      'Ogni giocatore dichiara i propri gol e i propri autogol.',
      'La somma dei gol di ogni squadra deve quadrare con il risultato finale; gli autogol contano per la squadra avversaria.',
      'Se manca qualcuno o la somma non quadra, le pagelle non si aprono, salvo sblocco admin con motivo visibile.',
      'L’admin può correggere risultato, gol, autogol, presenze e tabellino in caso di errori o forfait.',
    ],
  },
  {
    title: 'Portieri fissi e parate clamorose',
    items: [
      'L’admin può designare anche 2 o più portieri fissi.',
      'Tutti vedono le loro statistiche: presenze in porta, clean sheet, gol subiti, parate clamorose, rigori parati e badge Muro.',
      'Solo il portiere fisso dichiara le proprie parate clamorose; creatore e admin possono correggerle.',
    ],
  },
  {
    title: 'Pagelle',
    items: [
      'Le pagelle le apre e le chiude solo l’admin, stile Fantacalcio.',
      'Scadenza impostabile da 3 a 12 ore; l’admin può terminarle manualmente in qualsiasi momento.',
      'Vota solo chi ha giocato: voto base da 4.0 a 10.0, step 0.5, niente voto a sé stessi o agli esterni.',
      'I voti sono segreti finché le pagelle sono aperte: si vede solo chi ha votato.',
      'I voti si possono modificare fino a chiusura o scadenza.',
      'Se tutti hanno votato, le pagelle si chiudono automaticamente e si rivelano medie, MVP, fantavoti, Top 5 e Flop 5.',
      'Se restano a metà, l’admin può prorogare, chiudere con voti parziali, riaprire o azzerare voti.',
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
    title: 'Colori dei voti',
    items: [
      'Sotto 6: rosso.',
      'Da 6 a 6,5: giallo.',
      'Sopra 6,5: verde.',
    ],
  },
  {
    title: 'Classifiche e statistiche',
    items: [
      'Presenze, gol, autogol, media voto, media fantavoto, MVP, miglior voto, forma ultime 5 e presenze consecutive.',
      'Confronto diretto tra due giocatori e statistiche portiere visibili a tutti.',
      'A pagelle chiuse puoi condividere le pagelle su WhatsApp come immagine.',
      'Solo Antonio può aggiungere i video YouTube della partita; tutti gli altri li guardano.',
    ],
  },
  {
    title: 'Notifiche',
    items: [
      'Nuova partita, cambio giorno/orario/campo, nuovi sondaggi e sondaggi chiusi.',
      'Richieste di passaggio, offerte, rifiuti e conferme.',
      'Pagelle aperte e pagelle chiuse con risultati rivelati.',
      'Ognuno riceve solo le notifiche che lo riguardano.',
    ],
  },
  {
    title: 'Admin',
    items: [
      'Domenico è l’admin: dal Profilo apre il Pannello admin e gestisce membri, partite, sondaggi e pagelle.',
      'Solo l’admin può cancellare partite, aprire/chiudere pagelle, sospendere membri e designare i portieri fissi.',
      'L’admin sblocca i colli di bottiglia: forfait ultimo minuto, pagelle a metà ed errori nei tabellini, senza aprire Firebase Console.',
      'Gli account email/password si creano in Firebase e le credenziali si mandano in privato, mai nel gruppo.',
      'Gli avatar campione sono unici: se uno è occupato, un altro non può prenderlo finché non viene liberato.',
    ],
  },
];

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Regolamento FlegreaMatch"
      onClick={onClose}
    >
      <div
        className="liquid-glass flex max-h-[calc(var(--app-height,100dvh)-32px)] w-full max-w-[430px] flex-col overflow-hidden rounded-[28px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold text-white">
              Regolamento FlegreaMatch
            </h3>
            <p className="text-[11px] text-slate-400">Brotherhood · regole del gioco</p>
          </div>
          <button
            type="button"
            aria-label="Chiudi regolamento"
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

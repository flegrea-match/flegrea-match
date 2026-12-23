/**
 * Changelog mostrato dal tasto "Novità" in alto.
 * Per una nuova versione aggiungi una voce in testa all'array:
 * la prima voce è quella con badge NEW.
 */
export interface ChangelogItem {
  title: string;
  description: string;
}

export interface ChangelogEntry {
  version: string;
  title: string;
  items: ChangelogItem[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'Beta 1.1',
    title: 'Partite simulate interattive, torneo da 8 e formazione alla creazione',
    items: [
      {
        title: 'Account test invisibile',
        description:
          'FlegreaTester è un account tecnico in sola lettura per verificare l’app da non admin: resta visibile solo nel suo Profilo e nel Pannello admin/Ultimi accessi, ma non è un giocatore Brotherhood. Non compare in conteggi membri, carte da valutare, presenze/convocati/formazione, Classifiche reali o Simulatore, pool draft, stanze e torneo; non può votare carte, pagelle, premi o sondaggi, chiedere passaggi o partecipare alle partite simulate.',
      },
      {
        title: 'Moduli nelle partite reali',
        description:
          'Solo nelle partite reali, non nel simulatore: alla creazione scegli il modulo tra 1-1-2-1, 1-2-1, 1-2-2, 1-3-1 e 1-1-1-2 nel calcio a 5, oppure tra 1-3-2-2, 1-3-3-1, 1-2-3-2, 1-3-1-3 e 1-2-4-1 nel calcio a 8. Nel 5v5 Bianchi e Neri hanno moduli separati; dopo la creazione creatore e admin possono cambiarli separatamente dal dettaglio partita (nell’8v8 si cambia il modulo Brotherhood). Campo, ruoli, squadre equilibrate e foto formazione seguono il modulo scelto e i giocatori già posizionati restano nella stessa squadra.',
      },
      {
        title: 'Ultimi accessi nel Pannello admin',
        description:
          'In Pannello admin → Panoramica, Domenico vede la lista degli ultimi accessi degli utenti dal più recente, con avatar, nome, email, tempo relativo e data/ora Europe/Rome. L’accesso viene registrato a login/apertura e al ritorno in primo piano, aggiornato al massimo ogni 5 minuti; i profili senza registrazione compaiono in fondo come Mai registrato. Anche la scheda membro mostra l’ultimo accesso.',
      },
      {
        title: 'Stelle Skill Moves e Weak Foot sulle carte',
        description:
          'Oltre ai 6 parametri, ogni compagno vota anche Skill Moves e Weak Foot (piede debole) da 0 a 5 stelle intere, dalla scheda giocatore in Classifiche. Sulla carta compare la media dei voti arrotondata alla mezza stella più vicina (ad esempio 3,5), con stelle gialle piene, mezza stella gialla e vuote lavanda come su FIFA; le vedi anche nel draft del simulatore e sulla carta MVP. I voti singoli restano segreti e le stelle non cambiano overall né probabilità. Se avevi già valutato i parametri, overall e parametri restano quelli votati: riapri la scheda e aggiungi solo le due stelle per completare la carta: il simulatore resta bloccato finché ogni compagno non è valutato per intero, parametri e stelle.',
      },
      {
        title: 'Partite simulate interattive',
        description:
          'In Solo, stanze online e torneo la partita si ferma in 4 momenti chiave e si apre un popup in sovraimpressione sopra la partita: leggi minuto, protagonista, situazione concreta e pericolo o opportunità sopra una mini-scena grafica sul campo, poi tocchi frecce/zone coerenti con Tira/Passa/Dribbla, Pressa/Temporeggia/Scivolata o Esci/Resta in porta/Intuisci. Hai 30 secondi reali per ogni tua decisione, con timer che riparte intero a ogni momento; in Solo il turno avversario mostra solo attesa chiara senza countdown né pulsanti scelta; la telecronaca sotto mostra solo l’esito dopo scelta e animazione, quando il popup si chiude. Ogni scelta ha vantaggi e rischi diversi secondo parametri carta, intesa, avversario e portiere: aumenta o riduce le probabilità, ma non garantisce gol o parata e non mostra percentuali. Online decide solo lo sfidante della propria squadra, la scelta si sincronizza e a tempo scaduto parte automatica senza bloccare se qualcuno è disconnesso. Un fallo in area può generare un rigore nello stesso popup: da tiratore scegli uno dei 6 punti e puoi cambiare tiratore tra i tuoi 5; se il rigore è avversario sei tu il portiere e scegli una delle 6 caselle dove buttarti, senza vedere dove tirerà. Hai sempre 30 secondi, animazione palla/tuffo ed esito gol/parata/fuori. Anche nei rigori spareggio del torneo tiratore e portiere scelgono insieme zona e tuffo, nascosti fino all’esito. Il popup evidenzia Tu controlli e Avversario con nome/avatar/squadra, badge TU/AVVERSARIO/COMPAGNO e parametri rilevanti: Tira usa TIR contro RIF/POS del portiere, Passa indica il compagno concreto e il suo TIR decide la conclusione, Dribbla confronta DRI con DIF avversario; difesa e portiere usano DIF/VEL/FIS e RIF/POS/PRE contro DRI/TIR avversario. Le scelte creano spesso vantaggio, occasione, gol o pericolo sventato, senza garanzia né scelta dominante. In Solo anche i momenti Neri aprono il popup in pausa con dicitura turno avversario e la telecronaca dice Tempo scaduto solo se scade davvero il tuo timer visibile. In Classifiche → Simulatore, solo admin vede il tasto compatto Reset a destra del testo storico: conferma forte con conteggio e promemoria backup, cancella solo le partite simulate e azzera la classifica simulatore.',
      },
      {
        title: 'Simulatore draft stile FIFA',
        description:
          'Da Partite apri il Simulatore draft: scegli un pool di 10 compagni, per ogni slot scegli 1 carta tra 3 proposte guardando overall, ruolo e intesa, poi i 5 rimasti diventano i Neri. La partita simulata scorre in 90 minuti velocizzati e si ferma nei popup interattivi; puoi mettere pausa, andare a 2x o saltare al risultato. A fine partita vedi risultato e telecronaca con un solo tasto Prosegui: si apre un riepilogo separato a tutto schermo con vincitore, MVP, marcatori, formazioni, pagelle simulate con nomi interi e statistiche. Salva solo voti e fantavoti nella Classifica Simulatore separata, senza modificare statistiche o pagelle reali.',
      },
      {
        title: 'Torneo online da 8',
        description:
          'Nel simulatore trovi Solo, Stanze e Torneo. Chi ha valutato tutte le carte può creare o unirsi a una lobby da 8; quando siete pieni, chi ha creato avvia e l’app sorteggia quarti, semifinali e finale con tabellone live. Ogni sfida usa la stanza online con draft a turni e partita simulata sincronizzata, si gioca quando entrambi siete pronti e il vincitore avanza da solo. Pareggio deciso ai rigori spareggio interattivi con porta a 6 punti, cambia tiratore e timer 30 secondi; abbandono o ritiro fanno passare l’avversario, stanza scaduta prima del draft riapribile, una sola partecipazione attiva e rientro dal tabellone o da Home. Risultati registrati una sola volta nella Classifica Simulatore. Il campione vede coppa e storico e può condividere su WhatsApp la foto vittoria con tabellone completo quarti → semifinali → finale → campione, nomi, risultati e data: solo immagine, senza descrizione.',
      },
      {
        title: 'Stanze online: sfida un compagno',
        description:
          'Nel simulatore scegli Solo o Stanze online. Un utente crea una stanza aperta e gli altri la vedono in tempo reale: chi tocca Unisciti diventa Neri, chi ha creato è Bianchi. Quando entrambi toccano Sono pronto parte il draft a turni senza doppioni negli slot POR/DIF/CEN/EST/ATT, con 30 secondi a scelta e scelta automatica migliore se scade il tempo. Formazioni, overall e intesa si aggiornano in tempo reale; la partita simulata parte sincronizzata per entrambi e, se rientri, riprende al minuto giusto. Il risultato viene registrato una sola volta nella Classifica Simulatore e nello storico sfida tra voi due; a fine partita potete chiedere la rivincita. Una sola stanza attiva per utente, scadenza 10 minuti se nessuno entra, chiudi/esci e gestione abbandono o avversario offline. In Home compare un avviso compatto quando c’è una stanza aperta o una tua sfida in corso.',
      },
      {
        title: 'Prima valuta tutte le carte',
        description:
          'In Home trovi una riga con due box compatti: a sinistra progresso carte e Valuta ora, a destra la novità Simulatore draft con accesso diretto. Il simulatore è bloccato finché non hai valutato per intero tutti gli altri membri attivi (6 parametri più Skill Moves e Weak Foot a stelle), con il tipo carta corrente; la sua schermata mostra progresso, compagni mancanti e Valuta ora verso il primo da valutare. Appena completi l’ultima carta, il draft si sblocca subito: in Home il box carte scompare e il Simulatore draft occupa tutta la larghezza, con la stessa altezza compatta e il tasto Gioca ora.',
      },
      {
        title: 'Classifica Simulatore separata',
        description:
          'In Classifiche trovi le tab Reali e Simulatore. Il simulatore assegna a ogni giocatore in campo un voto coerente con prestazione, gol, autogol, parate e infortunio, poi calcola il fantavoto con la stessa formula reale (gol +0,25 max +3, MVP +0,50, parata clamorosa del portiere fisso +0,25, autogol −0,50). La classifica simulata si ordina per Fantavoto, Media Voto, Gol o Presenze simulate e la scheda giocatore mostra lo storico simulato; niente vittorie/pareggi/sconfitte e nessun impatto sulle statistiche reali.',
      },
      {
        title: 'Presenti e formazione già alla creazione',
        description:
          'Quando crei una partita normale, Campo di gioco e Quota a persona stanno sulla stessa riga e i campi frequenti sono compatti. Puoi già scegliere chi viene, il numero di esterni 0-5 nel 5v5 e posizionare membri ed esterni toccando il giocatore e poi uno slot libero Bianchi/Neri (o Brotherhood nell’8v8). Alla pubblicazione presenti, convocati, esterni e ruoli sono già salvati; chi non posizioni viene messo automaticamente negli slot rimasti.',
      },
      {
        title: 'Schermata intera e telecronaca divertente',
        description:
          'Il simulatore si apre in una schermata separata a tutto schermo, con solo freccia indietro e contenuto del gioco, layout compatto e telecronaca a scroll interno. Gli eventi sono diradati: 10-14 eventi totali distanziati, con avatar del protagonista e icona accanto a ogni frase (⚽ gol, 🧤 parata, 🥅 palo/traversa, 🟨 fallo/cartellino, 🩹 infortunio, 😂 evento divertente, ⏱️ inizio/fine). Telecronaca assurda con gol in rovesciata, tiri sulle stelle, piccioni in aria, fiato finito, parate con la faccia, infortuni rari e frasi specifiche dei compagni, senza arbitro.',
      },
    ],
  },
  {
    version: 'Beta 1.0',
    title: 'Carte FIFA, squadre equilibrate, premi divertenti e carta MVP',
    items: [
      {
        title: 'Carte giocatore stile FIFA',
        description:
          'Ogni compagno vota i 6 parametri degli altri (VEL, TIR, PAS, DRI, DIF, FIS; portieri TUF, PRE, RIN, RIF, VEL, POS). Sulla carta compare la media aritmetica dei voti ricevuti e l’overall si aggiorna in tempo reale. Puoi modificare le tue valutazioni quando vuoi dalla scheda giocatore in Classifiche; il Profilo resta compatto, senza la lunga lista dei compagni. In Classifiche puoi anche ordinare tutti per Overall carta; l’ordinamento predefinito è Fantavoto e le statistiche sono sempre sull’intero storico, senza filtro date.',
      },
      {
        title: 'Avviso valuta le carte in Home',
        description:
          'Se ti mancano compagni da valutare, in Home compare un avviso compatto con il progresso (ad esempio 3/10) e il tasto Valuta ora, che apre direttamente la scheda del primo compagno non ancora valutato. Quando hai valutato tutti, l’avviso sparisce.',
      },
      {
        title: 'Squadre equilibrate automatiche',
        description:
          'Nel dettaglio partita 5v5 un tasto propone Bianchi e Neri bilanciati per overall carta, ruoli preferiti e portieri fissi, con anteprima prima di applicare.',
      },
      {
        title: 'Premi divertenti e pagella ironica',
        description:
          'Con le pagelle puoi votare in segreto Più goffo, Più gasato, Più fantasma, Più teatrale e Più sfortunato. Sono opzionali, senza autovoto e non bloccano la chiusura. A pagelle concluse i vincitori compaiono nel dettaglio e nella pagella ironica con MVP, cucchiaio di legno e bomber automatici; nessun portiere automatico. Le foto condivise su WhatsApp non hanno descrizione.',
      },
      {
        title: 'Carta speciale MVP',
        description:
          'A pagelle concluse, nel dettaglio partita compare la carta oro animata MVP della serata con avatar, overall, voto, gol, fantavoto, data e risultato. Puoi condividerla su WhatsApp come immagine; se gli MVP sono più di uno, scegli quale carta condividere.',
      },
      {
        title: 'Nuovi avatar',
        description:
          'Mertens e Hamšík entrano tra i campioni selezionabili (22 avatar unici) e Kvaratskhelia è stato aggiornato con un’inquadratura più zoommata.',
      },
      {
        title: 'Elimina membro in Admin',
        description:
          'Da Pannello admin → Membri l’admin può eliminare un membro dall’app con conferma forte: via profilo, avatar, valutazioni carta, push, convocazioni future e riferimenti a sondaggi/passaggi aperti, senza toccare partite e pagelle storiche. L’account Firebase Auth va poi eliminato separatamente in Console.',
      },
      {
        title: 'Informazioni più semplici',
        description:
          'Il tasto i in alto a destra spiega in poche righe pagelle, MVP, carta speciale MVP, fantavoto, Top/Flop, pagella ironica e Overall carta.',
      },
      {
        title: 'Avviso attiva notifiche',
        description:
          'Se apri l’app dalla Home e le notifiche non sono attive, in Home compare un avviso compatto: un tocco su Attiva notifiche e poi Consenti. Con Più tardi sparisce per 7 giorni; se già attive non compare. Su iPhone da Safari ti ricorda prima Aggiungi alla schermata Home.',
      },
      {
        title: 'Novità sempre a portata di mano',
        description:
          'Il tasto Novità in alto raccoglie i cambiamenti di ogni aggiornamento. Per uscire, il tasto Esci è in fondo al Profilo.',
      },
    ],
  },
  {
    version: 'Beta 0.9',
    title: 'Flusso partita semplificato e pagelle automatiche',
    items: [
      {
        title: 'Una sola fase chiara',
        description:
          'Da giocare → In corso → Risultato da segnare → Gol da dichiarare → Pronta per le pagelle → Pagelle aperte → Conclusa, uguale in Home, Partite, dettaglio e Admin.',
      },
      {
        title: 'Gol da dichiarare entro 12 ore',
        description:
          'Risultato solo creatore/admin; ognuno dichiara i propri gol e autogol entro 12 ore, poi i mancanti valgono 0 automatico. Le somme devono quadrare con il risultato.',
      },
      {
        title: 'Pagelle che si chiudono da sole',
        description:
          'Slider preimpostati a 6, voti mancanti che valgono 6 implicito e finalizzazione automatica alla scadenza o quando tutti hanno votato.',
      },
      {
        title: 'Fantavoto, MVP e portieri fissi',
        description:
          'Fantavoto con bonus gol, MVP e parate clamorose del portiere fisso, malus autogol; Top 5 e Flop 5 a pagelle chiuse e condivisione pagelle come immagine su WhatsApp.',
      },
      {
        title: 'Sondaggi della prossima partita',
        description:
          'Giorno/orario, Doccia e Auto riferiti solo alla prossima partita, creabili da tutti i membri, con richiesta passaggio anche a tutti i convocati.',
      },
      {
        title: 'Formazione libera e pannello admin',
        description:
          'Tutti possono spostare i giocatori negli slot liberi fino a fine partita; pannello admin a tutto schermo per forfait, tabellini, membri e backup.',
      },
    ],
  },
];

export const LATEST_CHANGELOG_VERSION = CHANGELOG[0]?.version ?? '';

# Flegrea Match — Brotherhood

PWA mobile-first per gestire le partite di calcetto/calcio del gruppo di
amici **Brotherhood**: partite 5v5 interne (Bianchi vs Neri) e 8v8 contro
squadre esterne, lavagne tattiche, pagelle post-partita (4.0–10.0) e
classifiche di presenze, gol e media voto con filtro temporale.

- App: **Flegrea Match** · Gruppo/spogliatoio: **Brotherhood**
- Stack: React + TypeScript + Vite + Tailwind CSS + lucide-react
- PWA: `vite-plugin-pwa` (installabile su iPhone e Android senza store)
- Backend: Firebase Auth (solo login, credenziali create dall'admin)
  e Cloud Firestore realtime; Firebase Storage non è usato
- Hosting: Vercel, con deploy continuo da GitHub

## Avvio in locale

```bash
npm install
npm run dev
```

Altri comandi:

```bash
npm run build      # typecheck + build di produzione in dist/
npm run typecheck  # solo controllo dei tipi
npm test           # test della logica statistiche (Vitest)
npm run lint       # lint
```

L'app usa dati reali: login Email/Password con sessione persistente,
onboarding al primo accesso, profili e partite Firestore in tempo reale,
presenze, esterni temporanei, risultato/marcatori, pagelle e statistiche
derivate dalle partite completate. Il gruppo è di circa 12 membri:
giocano i primi che confermano fino a capienza (5v5: 10 meno gli
esterni temporanei; 8v8: 8), gli altri restano in lista d'attesa.
Solo chi ha effettivamente giocato può votare, essere votato, ricevere
la push pagelle e accumulare presenze/gol/media voto. Nelle sole partite reali il creatore sceglie il modulo: 5v5
1-1-2-1/1-2-1/1-2-2/1-3-1/1-1-1-2 separatamente per Bianchi e Neri,
8v8 1-3-2-2/1-3-3-1/1-2-3-2/1-3-1-3/1-2-4-1 per Brotherhood; dopo la
creazione creatore e admin possono cambiarlo dal dettaglio, conservando
gli occupanti nella stessa squadra. Tutti i membri attivi possono formare Bianchi/Neri o la formazione 8v8:
toccano qualsiasi giocatore registrato o esterno e poi uno slot libero
(`slotOverrides`/`guestSlotOverrides`, `roleOverrides` aggiornato), in
transazione e senza rubare slot occupati o creare duplicati. Gli esterni
hanno identità stabile (`guest-1`..`guest-5`). Domenico
(`domenico.colandrea007@gmail.com`) è l'unico admin: sezione Admin in
Profilo per membri (nome/numero/ruoli, libera avatar, sospendi/riattiva,
reset password via email, elimina membro dall’app con conferma forte),
partite (giorno/ora/campo/formato sicuro,
correzioni presenze/giocanti/gol/risultato, elimina), sondaggi e pagelle. Il pulsante «Pannello admin» in Profilo apre una schermata separata full-screen con dock Admin (Panoramica, Membri, Partite, Sondaggi, Pagelle) e freccia indietro verso Profilo; in Panoramica Domenico vede anche gli ultimi accessi degli utenti dal più recente (avatar, nome, email, tempo relativo e data/ora Europe/Rome), registrati nel profilo (`lastSeenAt`) a login/apertura e ritorno in primo piano con throttle di 5 minuti, legacy «Mai registrato» in fondo. In alto a destra il pulsante «i» apre solo pagelle, MVP, fantavoto e Top/Flop.
Flusso unico con fase derivata coerente in Home, Partite, dettaglio e
Admin: **Da giocare → In corso → Risultato da segnare → Gol da
dichiarare → Pronta per le pagelle → Pagelle aperte → Conclusa**, con una
sola prossima azione per ruolo e tabellino unico nel dettaglio
(correzioni avanzate solo Admin). RSVP/formazione restano liberi fino a
fine partita. Creatore o Domenico segnano il risultato
(`resultEnteredAt`); ogni giocante ha 12 ore per confermare
esplicitamente gol, autogol ed eventuali parate/rigori, anche 0. Dopo
12 ore le dichiarazioni mancanti valgono 0 automatico e non bloccano le
pagelle, mentre un eccesso di gol resta da correggere. Solo Domenico
apre le pagelle 3–12 ore: slider preimpostati a 6, voti segreti e
modificabili, copertura esplicita visibile. A chiusura ogni voto
mancante vale 6 implicito per ciascun altro giocante (se nessuno vota,
media base 6 per tutti). Le pagelle si finalizzano automaticamente se
tutti votano tutti oppure alla scadenza, senza intervento admin;
statistiche, MVP e fantavoto contano subito. Chiusura anticipata,
proroga prima della scadenza, riapertura e reset restano correzioni
avanzate Admin.
Solo Antonio (`antoniopalumb34@gmail.com`) aggiunge/modifica i link
YouTube nel dettaglio; tutti gli altri, admin incluso, li vedono soltanto.
La sezione Partite è un elenco ordinato per data e ora decrescente;
toccando una partita si apre il dettaglio con formazione e, scorrendo
sotto, video YouTube e pagelle a barra scorrevole 4.0–10.0 (step 0.5, con tasti −/+ ai lati).
Nelle card dell'elenco il titolo principale è la data, con tipologia
5v5/8v8, ora, campo, fase e prossima azione. Una partita finisce un'ora
dopo l'inizio anche se su Firestore resta `scheduled`; RSVP/formazione
sono liberi fino a quel momento, poi si passa al tabellino. Gli avatar
campione preinstallati sono 22 (POR: Donnarumma, Courtois, Neuer; DIF:
Van Dijk, Sergio Ramos, Maldini; EST: Vinícius Júnior, Lamine Yamal,
Kvaratskhelia, Neymar, João Félix; CEN: Bellingham, Fabián Ruiz,
De Bruyne, Hamšík; ATT: Haaland, Lautaro Martínez, Lewandowski, Messi, CR7,
Mbappé, Mertens) e sono unici: un campione appartiene a un solo membro e torna
libero se il proprietario cambia avatar. In Classifiche si ordina in
modo decrescente per fantavoto (predefinito), overall carta, media voto, gol o presenze,
sempre sull’intero storico senza filtro date, con filtri compatti in una riga di pillole. Beta 0.8 ha aggiunto MVP della partita (media più alta,
spareggio gol, poi MVP condivisi), forma ultime 5 con V/P/S e voto,
miglior voto, serie presenze consecutive, confronto diretto tra due
giocatori con testa a testa 5v5 solo da slot espliciti affidabili,
sondaggi creabili da ogni membro attivo: giorno/orario 2–6 opzioni data/ora/luogo con voto
modificabile e creazione partita dall'opzione vincente, preset doccia
spogliatoio Sì/No e passaggi in auto. Giorno/orario è separato e esiste
solo finché non c’è una prossima partita; creata la partita si chiude.
Doccia/auto sono collegati alla prossima partita e scadono al calcio
d’inizio. Uno solo per tipo (id deterministico `next-{matchId}-{kind}`;
schedule senza partita `next-schedule-unlinked`), con duplicati legacy
nascosti ed eliminabili dall'admin, chiusura/eliminazione da creatore o
admin e ricreazione dopo chiusura/eliminazione da qualsiasi membro
attivo finché non è scaduto. In Home le tre icone sono un accordion esclusivo: sotto si vede solo il sondaggio/form selezionato, secondo tocco chiude, altra icona sostituisce. Per le auto non si indica il numero di
posti: chi prende la macchina si segnala, gli altri gli richiedono un
passaggio, l'autista accetta/rifiuta e entrambi possono modificare la
scelta. In più «Richiedi passaggio a tutti» notifica i convocati della
prossima partita: chi vuole si offre o rifiuta, il passeggero vede le
offerte e sceglie chi gli dà il passaggio (conferma notificata). In Home le pagelle aperte non scadute compaiono in card
prioritarie ordinate per scadenza, con risultato, campo, countdown,
copertura esplicita/chi ha votato, CTA Vota ora/modifica voti e finalizzazione automatica a votazione completa o scadenza (mancanti = 6).
A pagelle concluse «Condividi pagelle su WhatsApp» genera un PNG verticale
Liquid Glass con MVP, avatar, gol/autogol, voto base, fantavoto e breakdown; fallback download + testo wa.me.
Statistiche portiere per i **portieri fissi designati** da Domenico
nel Pannello admin Membri (`isFixedGoalkeeper`, anche più di uno): clean
sheet, gol subiti/media, parate clamorose, rigori parati e badge **Muro** (clean
sheet o voto da 7.5) sono visibili a tutti in Profilo, Classifiche/popup
e pagelle; ciascun designato dichiara le proprie parate clamorose/rigori
quando gioca POR, creatore/admin possono correggerle. I portieri
occasionali non hanno sezione.
**Fantavoto Beta 1.0** = media voto pagelle + gol +0,25 ciascuno
(bonus gol massimo +3,00) + MVP +0,50 + parate clamorose dei portieri
fissi designati +0,25 ciascuna − autogol 0,50 ciascuno. Niente bonus
assist/clean sheet/rigore parato/parate normali: clean sheet e rigori
parati restano statistiche dei portieri fissi designati. Ogni giocante conferma
propri gol, autogol ed eventuali parate/rigori
(`goalDeclarationPlayerIds`); le correzioni di tutti i gol/autogol/parate
sono avanzate Admin (esterni temporanei 5v5 inclusi). Nelle somme gli autogol contano per gli
avversari (5v5 Bianchi/Neri; in 8v8 un autogol Brotherhood conta per gli
Esterni e non rompe la somma Brotherhood). La somma deve quadrare
esattamente solo senza esterni temporanei in quella squadra: con esterni
può essere inferiore e i gol mancanti restano attribuiti a loro senza
bloccare le pagelle; dopo le 12 ore anche una differenza positiva da
dichiarazioni mancanti non blocca. Un eccesso resta invece un errore. Fantavoto con breakdown e
colori voto (<6 rosso, 6–6,5 giallo, >6,5 verde) in pagelle concluse,
Top 5/Flop 5 giornata, Classifiche (ordinamento Fantavoto), popup,
Profilo e immagine WhatsApp senza descrizione.
**Beta 1.0 divertimento**: carta giocatore stile FIFA in Profilo e
popup Classifiche (valutazione compagni solo dalla scheda giocatore in
Classifiche, Profilo compatto senza lunga lista; in Home un avviso
compatto mostra il progresso valutati/totale e con **Valuta ora** apre
direttamente la scheda del primo compagno non ancora valutato, poi
sparisce a completamento), con sei parametri votati dai compagni (movimento
VEL/TIR/PAS/DRI/DIF/FIS; portiere fisso/POR TUF/PRE/RIN/RIF/VEL/POS),
media aritmetica arrotondata per parametro, overall media dei sei parametri finali, provvisoria da ruolo
senza valutazioni e tier oro/argento/bronzo/crisi; in più Skill Moves e
Weak Foot votati da 0 a 5 stelle intere, media sulla carta arrotondata
alla mezza stella (gialle piene/mezze, vuote lavanda, in attesa se
nessuno le ha votate), senza effetto su overall o simulatore; le
valutazioni legacy senza stelle vanno completate e contano per lo
sblocco simulatore solo a carta intera; squadre
equilibrate automatiche 5v5 dal dettaglio partita (anteprima
Bianchi/Neri con forza media e differenza, conferma di tutti i membri
prima della fine) e pagella ironica condivisibile a pagelle concluse
(MVP, cucchiaio di legno e bomber automatici + premi votati Più goffo/gasato/fantasma/teatrale/sfortunato, opzionali e segreti con le pagelle; nessun portiere automatico) e carta
speciale oro animata **MVP della serata** nel dettaglio partita a pagelle
concluse (avatar, overall carta, voto, gol, fantavoto, data e risultato;
selettore se MVP condivisi e PNG WhatsApp 1080×1350 con fallback
download/WhatsApp senza testo, solo dati rivelati e nessuna scrittura su database).
**Elimina membro (solo admin)**: da Pannello admin → Membri, con nome/email
e digitazione dell’email per confermare. Prima scarica il backup admin.
La pulizia rimuove profilo, `avatarClaims`, `cardRatings` date/ricevute, `simulationResults` creati o giocati,
`pushSubscriptions`, uid da `groups/brotherhood.memberIds`, convocazioni/
slot/ruoli solo nelle partite non terminate (lista d’attesa promossa),
voti nei sondaggi aperti e riferimenti autista/passeggero nei passaggi
aperti. Non cancella partite terminate/concluse, tabellini o voti pagelle
storici e non altera le statistiche degli altri. L’account Firebase Auth
va eliminato separatamente in Firebase Console → Authentication.
Pulsanti calendario `.ics` e
Google Calendar (1 ora, Europe/Rome). Campo default creazione/sondaggio:
**Innaro · solito · 5v5** (attiva WhatsApp Gennaro); Zeus e Maracanà sono
suggerimenti secondari discreti, tutti campi calcio a 5 etichettati 5v5:
selezionarli imposta/suggerisce formato 5v5 senza bloccare il cambio
manuale, e il luogo resta testo libero. Innaro/Zeus/Maracanà costano
6€ a persona (`pricePerPerson` opzionale, default 6 anche per 'Da Innaro'
case-insensitive): quota e totale stimato su convocati/giocanti in dettaglio e calendario (non nell'anteprima Home); altro campo manuale quota modificabile o assente. Se la prossima partita in Home è al campo Innaro
(case-insensitive), vicino al luogo compare «Prenota su WhatsApp»:
apre la chat di Gennaro (`GENNARO_WHATSAPP_NUMBER` in
`src/domain/constants.ts`) con messaggio automatico oggi/stasera o
giorno della settimana, data e ora. Non ci sono giocatori, partite o voti
di esempio nel runtime.

Per lo sviluppo locale copia `.env.example` in `.env.local` e compila le
variabili `VITE_FIREBASE_*` con quelle della Web app Firebase. Su Vercel
le stesse variabili vanno impostate nelle Environment Variables.
Per le notifiche Web Push servono anche le variabili VAPID/cifratura
elencate in `.env.example`: le chiavi private restano solo server-side.
Gli account dei membri vanno creati dall'admin in Firebase Authentication:
nell'app non esiste registrazione pubblica.

## Struttura

La struttura è pensata per ridurre l'accoppiamento: ogni schermata vive
nella sua feature, la logica pura nel dominio, Firebase è isolato
nell'infrastructure. Dettagli e regole in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```text
api/
  send-push.ts     endpoint Vercel per invio Web Push verificato
src/
  sw.ts            service worker PWA: precache, push, deep link
  app/             composizione: App, stato condiviso, container
  components/      UI condivisa: layout (shell, top bar, dock), emblem
  domain/          tipi e logica pura (statistiche), con test
  data/            avatar preset preinstallati
  features/        una cartella per schermata
    auth/  onboarding/  home/  matches/  voting/  leaderboard/  profile/
    polls/  admin/
  infrastructure/  porte verso l'esterno, adapter Firebase, client Firebase
  styles/          tema Liquid Glass
docs/              documentazione di architettura
firestore.rules    regole di sicurezza Firestore da pubblicare in Console
storage.rules      Storage non usato: accesso negato
```

## Stato del progetto

- [x] Organizzazione e repository GitHub `flegrea-match/flegrea-match`
- [x] Struttura progetto e grafica Liquid Glass dal prototipo
- [x] Schermate: login, onboarding, home, partite 5v5/8v8, nuova
      partita, pagelle, classifiche, profilo
- [x] Collegamento reale a Firebase Auth / Firestore
- [x] Schermata inserimento risultato e tabellino gol
- [x] Deploy su Vercel
- [x] Notifiche Web Push mirate: partite, modifiche, sondaggi, passaggi, pagelle aperte/chiuse
- [x] Convocati ai primi che confermano, con lista d’attesa
- [x] Beta 0.4: slot giocatori/esterni, admin, modifica partita, video YouTube Antonio
- [x] Beta 0.6: pagelle −/+, filtri Classifiche, 20 avatar, WhatsApp Gennaro Innaro
- [x] Beta 0.7: Home con partita più vicina e countdown live, scheda giocatore popup da Classifiche
- [x] Beta 0.8: MVP/forma/streak/confronto, sondaggi, calendario, Admin completo, pagelle segrete solo admin 3–12h, formazione per tutti i membri, Innaro default 5v5
- [x] Beta 1.1: simulatore draft stile FIFA a schermata intera, telecronaca compatta 10-14 eventi distanziati con avatar/icona e frasi divertenti, Classifica Simulatore separata per voto/fantavoto/gol/presenze simulate; creazione partita con campo/quota affiancati, presenti, esterni e formazione già impostabili
- [x] Beta 1.0: carte giocatore stile FIFA, squadre equilibrate automatiche 5v5, pagella ironica con premi divertenti votati e carta speciale MVP condivisibili senza descrizione, 22 avatar con Mertens, Hamšík e Kvaratskhelia aggiornato
- [x] Beta 0.9: risultato creatore/admin, gol/autogol propri e somme per squadra, fantavoto con breakdown/Top5-Flop5, Pannello admin in Profilo con panoramica/forfait/pagelle a metà/correzioni tabellini, statistiche portieri fissi designati con badge Muro
- [x] Altezza PWA iOS da viewport reale (`--app-height`) senza banda nera
- [x] Avatar campione unici con claim Firestore transazionali
- [ ] Pubblicazione delle regole Firestore aggiornate in Firebase Console
- [ ] Creazione degli account dei membri in Firebase Authentication

## Notifiche push

Le notifiche sono Web Push standard con VAPID, senza Firebase Blaze:
vengono inviate dall'endpoint Vercel `api/send-push.ts` per eventi mirati:
nuova partita a tutti tranne creatore; modifica giorno/orario/campo ai
confermati; nuovo sondaggio/chiusura ai membri tranne il creatore (admin incluso se non creatore); richiesta
passaggio all'autista; richiesta a tutti ai convocati della prossima
partita; offerta/rifiuto al passeggero; conferma all'autista scelto;
risultato inserito ai giocanti (dichiara gol entro 12 ore), tabellino
pronto solo all'admin (apri pagelle), pagelle aperte e
chiuse/finalizzate solo ai giocanti. Dedupe per versione dell'evento, così
cambi scelta successivi notificano senza doppioni/spam. Ogni membro le attiva
sul proprio dispositivo dal Profilo o dall'avviso compatto in Home: se l'app
è installata e permesso/subscription mancano, il banner propone
**Attiva notifiche** (il permesso parte solo dal tap, mai in automatico) e
**Più tardi** lo rimanda di 7 giorni; se già attive non compare, se negate
indica Impostazioni → Notifiche → FlegreaMatch. Su iPhone la PWA deve essere
aggiunta alla schermata Home e aperta dalla sua icona; da Safari non
installata l'avviso ricorda Condividi → Aggiungi alla schermata Home ed è
chiudibile con lo stesso rimando. Le subscription sono
salvate su Firestore cifrate in modo ibrido AES-GCM + RSA-OAEP, così in
database resta solo ciphertext. Stato, attore, destinatari e versione
sono validati server-side; le regole Firestore compatte proteggono identità, admin e campi sensibili.
Le push restano client-triggered senza backend/Blaze: scadenza
pagelle/dichiarazioni viene finalizzata/notificata dal primo client che
apre l'app dopo la scadenza, con dedupe server; se nessuno apre l'app,
la derivata UI/statistiche è comunque corretta ma push e persistenza
possono aspettare la prima apertura.

**Beta 1.1 — Simulatore draft stile FIFA**: da **Partite → Simulatore draft** si apre una schermata separata a tutto schermo (solo freccia indietro e gioco, senza intestazione Partite/tab/dock), si sceglie un pool di 10 membri attivi (preselezionati convocati prossima 5v5 o primi attivi). Nel draft, per ciascuno dei 5 slot POR/DIF/CEN/EST/ATT si sceglie 1 carta tra 3 proposte con overall, ruolo, parametri e intesa; valutazione e intesa squadra si aggiornano a ogni scelta. I 5 rimasti diventano automaticamente i Neri, assegnati agli slot più sensati. È disponibile anche scelta manuale dei 5. La simulazione locale scorre in 90 minuti velocizzati e si ferma nei popup interattivi (pausa/riprendi, 1x/2x, salta al risultato), con telecronaca compatta a scroll interno di 10-14 eventi totali distanziati (inclusi inizio/intervallo/fine, gol, infortuni e una sola frase specifica), icone ⚽ gol, 🧤 parata, 🥅 palo/traversa, 🟨 fallo/cartellino, 🩹 infortunio, 😂 evento divertente/tiro assurdo e ⏱️ inizio/fine accanto ad avatar, nome, minuto e bordo squadra del protagonista (nelle parate portiere grande e tiratore piccolo), infortuni rari che lasciano la squadra in quattro, a fine partita solo risultato/telecronaca e tasto Prosegui, poi riepilogo separato full-screen con vincitore, MVP, marcatori, formazioni leggibili, pagelle simulate in una colonna con nomi interi voto/FV, statistiche tiri/possesso/parate, salvataggio/retry e rigioca/cambia draft. Probabilità da overall/parametri carta, ruoli, portiere e intesa. A fine simulazione ogni giocatore riceve voto simulato 4-10 a mezzi voti coerente con prestazione/eventi/gol/autogol/parate/infortunio e fantavoto con la stessa formula reale (gol +0,25 max +3, MVP +0,50, parata clamorosa solo portiere fisso +0,25, autogol −0,50; autogol rari inclusi). Il risultato aggregabile viene salvato una sola volta in `simulationResults/{creatorUid}_{runId}` (creatorUid, squadre/slot, gol/autogol/parate, voti/fantavoti/MVP, overall/intesa draft, timestamp); rigiocare con nuovo runId conta come nuova simulazione. In **Classifiche** le tab **Reali/Simulatore** sono separate: la simulata ordina per Fantavoto, Media Voto, Gol o Presenze simulate, scheda giocatore con storico simulato, niente vittorie/pareggi/sconfitte e nessuna modifica a statistiche/pagelle reali. Backup admin v6 include `simulationResults`, `simulationRooms` e `simulationTournaments`; eliminazione membro rimuove simulazioni create o giocate. **Le nuove regole Firestore `simulationResults` vanno pubblicate prima o insieme al codice.** **Vincolo di accesso:** ogni utente può giocare solo dopo aver valutato, con il tipo corrente, le carte di tutti gli altri membri attivi; se mancano valutazioni il simulatore mostra progresso/mancanti e **Valuta ora** verso il primo compagno, senza draft né simulazione, e si sblocca in tempo reale appena l’ultima valutazione è completa. In Home, se mancano valutazioni, una riga a due box compatti affianca progresso carte/**Valuta ora** (sinistra) e novità Simulatore draft bloccata con accesso diretto (destra); a carte complete il box carte scompare e il Simulatore draft occupa tutta la larghezza orizzontale con la stessa altezza compatta e **Gioca ora**.

**Stanze online (sempre Beta 1.1)**: nel simulatore, modalità **Solo / Stanze online**. Un membro con carte complete crea una stanza aperta in `simulationRooms`, visibile realtime agli altri membri sbloccati; chi tocca **Unisciti** diventa Neri, host Bianchi. Entrambi **Sono pronto** → draft a turni senza doppioni POR/DIF/CEN/EST/ATT, 30 secondi a pick con auto-pick migliore, formazioni/overall/intesa realtime, live sincronizzata con stesso seed e `startAt`, rientro al minuto giusto. Il risultato online è registrato una sola volta in `simulationResults/room_<roomId>_<round>` e alimenta Classifica Simulatore + storico testa a testa; rivincita con primo pick alternato. Una stanza attiva per utente (`simulationRoomMembers/{uid}`), scadenza 10 minuti open/ready, chiudi/esci, abbandono e claim avversario offline da 2 minuti. Home mostra avviso compatto stanza aperta/sfida in corso. Backup admin v6 include `simulationRooms` e `simulationTournaments`; eliminazione membro rimuove stanze/puntatori. **Regole Firestore nuove (`simulationRooms`, `simulationRoomMembers`, campi online `simulationResults`) da pubblicare prima o insieme al codice.**


**Torneo online da 8 (sempre Beta 1.1)**: nel simulatore, modalità **Torneo**. Solo utenti con carte complete creano/entrano in una lobby da 8 (`simulationTournaments`, una partecipazione attiva con `simulationTournamentMembers/{uid}`); l'host avvia a 8 e l'app sorteggia quarti/semifinali/finale con tabellone live. Ogni sfida apre una normale stanza online collegata (`tournamentId`/`tournamentMatchId`) con draft a turni e simulazione sincronizzata quando entrambi sono pronti; vincitore avanza automaticamente, pareggio deciso ai rigori spareggio interattivi (porta frontale a 6 zone, cambia tiratore, timer 30s, timeout automatico sincronizzato), abbandono/ritiro a tavolino, stanza scaduta prima del draft riapribile, lobby 30 minuti e torneo attivo con scadenza lunga. Risultato registrato una sola volta nella Classifica Simulatore. Campione/coppa e storico restano salvati; solo il campione può condividere su WhatsApp la foto vittoria PNG con tabellone classico completo quarti → semifinali → finale → campione, nomi/risultati/data, solo immagine senza descrizione (share nativo file o fallback download + `wa.me` senza testo). Backup admin v6 include `simulationTournaments`; eliminazione membro pulisce lobby/ritiro attivo e conserva storico finito. **Regole Firestore nuove (`simulationTournaments`, `simulationTournamentMembers`, campi torneo nelle stanze) da pubblicare prima o insieme al codice.**

**Beta 1.1 — Creazione partita con formazione iniziale**: nella schermata **Nuova Partita**, **Campo di gioco** è ristretto a sinistra e **Quota a persona (€)** sta a fianco sulla stessa riga; Innaro/Zeus/Maracanà restano suggerimenti compatti sotto. Il creatore (incluso di default) può già selezionare i membri presenti/convocati fino a capienza, scegliere **0-5 esterni** nel 5v5 e vedere subito il campo con **10 posti** Bianchi/Neri (8 posti Brotherhood nell'8v8): toccando un + sul campo e scegliendo giocatore/esterno stabilisce squadre e ruoli; toccando un occupante può spostarlo, sostituirlo o rimuoverlo. Alla pubblicazione il repository verifica in transazione che i presenti siano membri attivi e salva in modo coerente `attendance.in` nell'ordine scelto, `selectedPlayerIds`, `guestCount`, `slotOverrides`, `guestSlotOverrides` e `roleOverrides` derivati dagli slot; chi non è posizionato esplicitamente viene auto-assegnato dalla lavagna agli slot rimasti e la formazione resta modificabile da tutti fino a fine partita. Il backup admin include già questi campi perché esporta i documenti partita grezzi.


**Partite simulate interattive (Beta 1.1)**: Solo, stanze online e sfide torneo si fermano in 4 momenti chiave (due decisioni per squadra). Prima della scelta si apre un popup sopra la partita e la UI mostra minuto, protagonista con avatar, descrizione concreta della situazione e mini-scena grafica sul campo con compagni/avversari, pallone e frecce/zone cliccabili coerenti: attacco Tira/Passa/Dribbla, difesa Pressa/Temporeggia/Scivolata, portiere Esci/Resta in porta/Intuisci, popup in sovraimpressione con timer 30 secondi per ogni decisione e animazione dell'esito; telecronaca sotto solo con gli esiti. Non esiste una scelta giusta unica né percentuale mostrata: parametri carta, intesa, contesto, avversario, portiere e casualità deterministica da seed+scelta decidono conseguenza e telecronaca. Online decide solo lo sfidante della propria squadra; `simulationRooms.interactiveDecisions` sincronizza scelta/tiratore, a scadenza qualsiasi partecipante presente registra la scelta automatica e la finalizzazione ricalcola da seed+scelte registrando risultato/pagelle/Classifica una sola volta. Con probabilità circa 27% un fallo in area sostituisce un momento attacco con un rigore raro: porta frontale, avatar portiere rivale e tiratore, **Cambia tiratore** tra i 5 della propria squadra con avatar/nome/TIR, esattamente 6 punti alto/basso sinistra/centro/destra, timer visibile 30 secondi, evidenziazione zona e animazione tiratore/palla/tuffo; timeout con zona casuale ponderata. In alternativa il rigore può essere avversario: sei tu il portiere e scegli una delle 6 caselle del tuffo, con zona del tiratore nascosta e ponderata dal suo TIR; parata media circa 33% secondo zona e parametri. I pareggi torneo non avanzano finché la serie di rigori spareggio interattiva (`penaltyShootoutDecisions`, stessa porta/timer; tiratore e portiere scelgono insieme zona e tuffo nascosti) non decide il vincitore. Backup admin include già documenti stanza/risultato con decisioni; **nuove regole Firestore vanno pubblicate prima o insieme al codice**.


Beta 1.1 aggiornamento interattivo/reset: popup Solo/online/torneo con identità TU/AVVERSARIO/COMPAGNO e parametri specifici visibili (TIR/PAS/DRI protagonista, TIR destinatario concreto del passaggio, DIF/VEL avversario, RIF/POS/PRE portiere; difesa DIF/VEL/FIS vs DRI/TIR). Probabilità ribilanciate perché le scelte creino spesso vantaggio/occasione/gol o sventino il pericolo, con forte peso dei parametri specifici e nessuna garanzia/scelta dominante. Sequenza momenti corretta: ogni decisione propria nasce con popup e timer 30s reali interi, velocità 2x non consuma il timer, auto solo a scadenza vera e animazione esito separata; Solo mostra popup in pausa anche per i momenti Neri con attesa avversaria chiara, senza countdown breve né pulsanti scelta, online l’avversario ha i suoi 30s in attesa chiara e una registrazione tardiva ancora la finestra successiva a timer intero; `source` distingue manual/timeout/opponent/skipped/automatic e solo timeout vero viene raccontato come tempo scaduto. Rigore: portiere centrato prima del tuffo, zona tuffo nascosta variabile ponderata RIF/POS/PRE e lettura deterministica del tiratore, animazione verso zona reale. Classifiche → Simulatore: tasto compatto **Reset** solo admin a destra di “Tocca un giocatore per lo storico simulato.”, conferma digitando RESET con conteggio partite simulate e promemoria backup; repository cancella in batch solo `simulationResults` del gruppo (delete Firestore solo admin), senza toccare partite reali/pagelle/carte/stanze/tornei; backup admin continua a includere `simulationResults` prima del reset.

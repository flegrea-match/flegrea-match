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
la push pagelle e accumulare presenze/gol/media voto. Ogni confermato
convocato può spostarsi toccando uno slot libero della lavagna nel
dettaglio partita (`slotOverrides` sul documento partita, con `roleOverrides`
aggiornato al ruolo derivato), senza modificare i ruoli favoriti del
profilo; gli slot occupati non sono selezionabili. Gli esterni hanno
identità stabile (`guest-1`..`guest-5`, `guestSlotOverrides`) e creatore
o admin li spostano toccandoli e poi toccando uno slot libero. Domenico
(`domenico.colandrea007@gmail.com`) è admin: modifica qualsiasi partita,
sposta qualsiasi giocatore/esterno, gestisce risultato/pagelle ed elimina
partite. Il creatore modifica/gestisce la propria finché non è conclusa.
Solo Antonio (`antoniopalumb34@gmail.com`) aggiunge/modifica i link
YouTube nel dettaglio; tutti gli altri, admin incluso, li vedono soltanto.
La sezione Partite è un elenco ordinato per data e ora decrescente;
toccando una partita si apre il dettaglio con formazione e, scorrendo
sotto, video YouTube e pagelle a barra scorrevole 4.0–10.0 (step 0.5, con tasti −/+ ai lati).
Nelle card dell'elenco il titolo principale è la data, con tipologia
5v5/8v8, ora e campo sotto. Una partita è
automaticamente «Terminata» un'ora dopo l'inizio anche se su Firestore
resta `scheduled`; da quel momento la formazione è in sola lettura e si
può inserire il risultato per aprire le pagelle. Gli avatar
campione preinstallati sono 20 (POR: Donnarumma, Courtois, Neuer; DIF:
Van Dijk, Sergio Ramos, Maldini; EST: Vinícius Júnior, Lamine Yamal,
Kvaratskhelia, Neymar, João Félix; CEN: Bellingham, Fabián Ruiz,
De Bruyne; ATT: Haaland, Lautaro Martínez, Lewandowski, Messi, CR7,
Mbappé) e sono unici: un campione appartiene a un solo membro e torna
libero se il proprietario cambia avatar. In Classifiche si ordina in
modo decrescente per media voto, gol fatti o presenze, mantenendo il
filtro date. Se la prossima partita in Home è al campo Innaro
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
- [x] Notifiche Web Push: solo nuova partita e pagelle aperte
- [x] Convocati ai primi che confermano, con lista d’attesa
- [x] Beta 0.4: slot giocatori/esterni, admin, modifica partita, video YouTube Antonio
- [x] Beta 0.6: pagelle −/+, filtri Classifiche, 20 avatar, WhatsApp Gennaro Innaro
- [x] Beta 0.7: Home con partita più vicina e countdown live, scheda giocatore popup da Classifiche
- [x] Altezza PWA iOS da viewport reale (`--app-height`) senza banda nera
- [x] Avatar campione unici con claim Firestore transazionali
- [ ] Pubblicazione delle regole Firestore aggiornate in Firebase Console
- [ ] Creazione degli account dei membri in Firebase Authentication

## Notifiche push

Le notifiche sono Web Push standard con VAPID, senza Firebase Blaze:
vengono inviate dall'endpoint Vercel `api/send-push.ts` solo per
**nuova partita creata** e **pagelle aperte**. Ogni membro le attiva dal
Profilo sul proprio dispositivo; su iPhone la PWA deve essere aggiunta
alla schermata Home e aperta dalla sua icona. Le subscription sono
salvate su Firestore cifrate RSA-OAEP, così in database resta solo
ciphertext.

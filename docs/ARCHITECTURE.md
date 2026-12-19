# Architettura di Flegrea Match

Obiettivo: **basso accoppiamento e manutenibilità**. Il prototipo Gemini
era un unico file da oltre 2.000 righe (grafica, stato, dati e logica
mescolati). Qui ogni responsabilità ha un posto preciso, così una
modifica a una schermata non rischia di rompere le altre e il passaggio
Firebase resta isolato nell'infrastructure e le schermate non lo importano.

## Strati e direzione delle dipendenze

```text
features ──► app (stato) ──► domain
   │                            ▲
   └────► components            │
infrastructure ─────────────────┘  (implementa le porte, usa i tipi di dominio)
data (re-export avatar preset) ──► domain
```

Regola semplice: **le frecce vanno in una direzione sola**. Il dominio
non sa nulla di React o Firebase; le feature non importano mai Firebase.

| Cartella | Responsabilità | Può importare |
| --- | --- | --- |
| `src/domain` | Tipi (`Player`, `Role`, partite…) e logica pura: statistiche, medie voto, classifiche. Con test. | niente |
| `src/data` | Re-export compatibilità degli avatar preset definiti in `domain/avatars.ts`. | `domain` |
| `src/infrastructure` | Porte verso l'esterno (`repositories/ports.ts`), adapter Firebase Auth/Firestore, client Firebase. | `domain` |
| `src/app` | Composizione: `App.tsx` sceglie la schermata, `BrotherhoodContext` tiene lo stato condiviso, `container.ts` decide quali repository usare. | tutto |
| `src/components` | UI condivisa: guscio con sfondo/toast, top bar, bottom dock, emblema. | `app`, `domain` |
| `src/features/*` | Una schermata per cartella: `auth`, `onboarding`, `home`, `matches`, `voting`, `leaderboard`, `profile`. Solo grafica e interazioni di quella schermata. | `app`, `components`, `domain` |
| `src/styles` | Tema Liquid Glass: vetro, dock iOS, animazioni, slider. | — |

## Dove va una modifica tipica

- **Cambia una regola** (es. come si calcola la media voto): `src/domain/stats.ts` + test.
- **Cambia la grafica di una schermata**: solo il file in `src/features/<schermata>/`.
- **Cambia il vetro/dock/colori**: `src/styles/liquid-glass.css`.
- **Cambia il backend**: adapter in `src/infrastructure/repositories/`
  che implementa le porte di `ports.ts`, poi una riga in `src/app/container.ts`.
  Le schermate non cambiano.
- **Nuova schermata**: nuova cartella in `src/features/`, un valore in
  `ScreenMode` (`domain/types.ts`) e una riga in `src/app/App.tsx`.

## Stato condiviso

`BrotherhoodContext` espone stato e azioni (login, presenza, esterni,
voti, filtri…) tramite `useBrotherhood()`. Le feature lo consumano senza
prop drilling. Se una feature crescerà molto, il suo stato potrà essere
estratto in un hook dedicato (es. `features/voting/useVoting.ts`)
senza toccare le altre.

## Schema dati su Firestore

```text
users/{uid}                 name, email, groupId, jerseyNumber,
                            favoriteRoles[], avatarUrl, avatarGradient,
                            isProfileCompleted, suspended? (solo admin)
avatarClaims/{presetId}     uid, avatarUrl, createdAt, updatedAt;
                            possesso unico avatar campione
groups/{groupId}            name, memberIds[]
matches/{matchId}           groupId, mode (5v5|8v8), isoDate, dateLabel,
                            time, location, createdBy, createdByName,
                            status (scheduled|voting|completed),
                            attendance { in[], maybe[], out[] },
                            selectedPlayerIds[], playedPlayerIds[],
                            roleOverrides { uid: POR|DIF|EST|CEN|ATT },
                            slotOverrides { uid: slotId },
                            guestSlotOverrides { guest-1..5: slotId },
                            whiteFormation?/blackFormation? (5v5),
                            brotherhoodFormation? (8v8),
                            guestCount (0..5), youtubeLinks[] (max 10),
                            pricePerPerson? (default 6 Innaro/Zeus/Maracanà),
                            score { teamA, teamB }, goalsByUser{},
                            finalMatchVotes{} (vuoto durante voting),
                            votingDeadlineAt?, votedPlayerIds[],
                            createdAt, updatedAt
polls/{pollId}              id deterministico next-{matchId}-{kind}
                            (schedule senza partita: next-schedule-unlinked),
                            groupId, question, createdBy, createdByName,
                            status (open|closed), kind (schedule|yesNo|carpool),
                            linkedMatchId (obbligatorio doccia/auto),
                            options[0|2..6]
                            {id option-1..6, isoDate, time, location, label?},
                            votes {uid: optionId}, notificationVersion,
                            createdAt, updatedAt, closedAt?
polls/{pollId}/carDrivers/{uid}
                            uid, createdAt, updatedAt (nessun numero posti)
polls/{pollId}/rideRequests/{passengerUid}
                            passengerUid, driverUid (vuoto se broadcast
                            non assegnata), status (pending|accepted|rejected),
                            mode (direct|broadcast),
                            responses {uid: accepted|rejected} (broadcast),
                            version, createdAt, updatedAt
matches/{matchId}/votes/{voterUid}_{targetUid}
                            voterUid, targetUid, vote (4.0..10.0),
                            createdAt, updatedAt
matches/{matchId}/awardVotes/{voterUid}
                            voterUid, choices {goffo|gasato|fantasma|
                            teatrale|sfortunato: targetUid}, playedPlayerIds,
                            createdAt, updatedAt
pushSubscriptions/{sha256(endpoint)}
                            uid, ciphertext RSA-OAEP della subscription,
                            userAgent, createdAt, updatedAt
notificationEvents/{type}_{entityId}[_{passengerUid}]_v{version}
                            uid, type, matchId?/pollId?/passengerUid?/
                            driverUid?, eventVersion, createdAt;
                            dedupe push per versione sorgente
```

Le regole di sicurezza compatte sono in `firestore.rules` nella root
(circa 340 righe) e vanno pubblicate in Firebase Console. Proteggono
identità, admin, sospesi, campi sensibili e proprietà delle chiavi
personali; la validazione dettagliata resta in app/repository e
nell'endpoint push, per evitare regole enormi e fragili. Firebase Storage non è usato: gli avatar
preset sono file statici; la foto personale non è più selezionabile in
onboarding/Profilo (eventuali data URL legacy già salvate restano visibili
finché l'utente sceglie preset/iniziale).

## Note

- Solo login, nessun "Registrati": le credenziali le crea l'admin in
  Firebase Auth e le consegna ai membri. Se il profilo Firestore è assente
  o incompleto parte l'onboarding; la sessione è persistente sul device.
- Convocati: gruppo di circa 12 membri, giocano i primi che
  confermano. `attendance.in` è la coda ordinata delle conferme;
  `selectedPlayerIds` sono i primi fino a capienza (5v5: 10 meno
  `guestCount`; 8v8: 8), gli altri sono lista d'attesa. RSVP e cambio
  esterni aggiornano `selectedPlayerIds` in transazione Firestore;
  chi esce libera il posto al primo in attesa, chi rientra va in fondo.
- Elenco/dettaglio partite: Partite mostra tutte le partite ordinate
  per data+ora decrescente. `domain/matchPhase.ts` deriva una fase unica
  per Home/Partite/dettaglio/Admin: Da giocare, In corso, Risultato da
  segnare, Gol da dichiarare, Pronta per le pagelle, Pagelle aperte,
  Conclusa, con una prossima azione per ruolo. RSVP/formazione liberi
  fino a fine partita (inizio+1h). Il tap apre `MatchDetailScreen`:
  formazione sopra e sotto un unico tabellino (`ResultGoalsSection` +
  `MatchVotingSection`, slider preimpostati 6, 4.0–10.0 step 0.5);
  Gestione contiene solo dettagli/esterni/elimina, correzioni avanzate
  solo Admin. In Home `getOpenVotingMatches` mostra card prioritarie per
  ogni voting non scaduta, ordinate per scadenza, con copertura
  esplicita e CTA coerente. Deep link push
  `?view=voting&matchId=...` apre il dettaglio coerente; senza id Home.
  A pagelle concluse `domain/sharePagelle.ts` +
  `infrastructure/share/pagelleImage.ts` generano PNG verticale Canvas
  (avatar same-origin o iniziale) condivisibile con Web Share files o
  fallback download + wa.me; mai voti segreti.
- Slot/ruolo per partita: tutti i membri attivi possono toccare qualsiasi
  registrato/esterno e poi uno slot libero per formare Bianchi/Neri o
  l'8v8. Salvataggio transazionale e slot occupati non rubabili nel
  repository, `roleOverrides` aggiornato al ruolo derivato.
  Le scelte esplicite hanno precedenza, poi auto-assegnazione deterministica.
- Permessi Beta 1.0 (`domain/matchManagement.ts`, `domain/admin.ts`, `domain/resultGoals.ts`,
  `domain/voting.ts` + rules su email Auth): solo Domenico admin gestisce
  Pannello admin (pulsante in Profilo dopo modifica profilo, schermata separata full-screen con dock Admin inferiore Panoramica/Membri/Partite/Sondaggi/Pagelle e freccia indietro a Profilo; pulsante «i» in alto a destra con spiegazione breve e semplice di pagelle/MVP/carta speciale MVP/fantavoto/Top-Flop/pagella ironica/carta Overall; tab sotto
  header: Panoramica/Membri/Partite/Sondaggi/Pagelle), membri/
  sospensioni/avatar, forfait con promozione lista attesa, esterno
  sostituto, correzioni presenze/squadre/slot/tabellini, formato sicuro
  solo programmata e pagelle; sondaggi creabili/ricreabili da ogni membro attivo, chiusura/eliminazione creatore o admin. Creatore modifica la propria non
  conclusa, numero esterni e risultato; admin segna/modifica risultato e
  corregge gol di tutti; le correzioni tabellino complete sono avanzate Admin.
  Ogni giocante scrive solo le proprie chiavi `goalsByUser`,
  `ownGoalsByUser`, eventuali parate/rigori e la propria conferma in
  `goalDeclarationPlayerIds` prima delle pagelle (autogol <= gol avversari). Update Firestore a campi
  limitati. Sospeso: legge solo il proprio profilo, UI bloccata e rules
  negano dati/scritture; non può auto-sbloccarsi. Creazione/eliminazione
  account Auth e cambio password altrui restano Firebase Console senza
  backend Admin SDK/Blaze; in app l'admin invia email reset password.
  Solo Antonio
  (`antoniopalumb34@gmail.com`, `domain/youtubeLinks.ts`) scrive
  `youtubeLinks` (max 10, URL canonici, embed youtube-nocookie); admin e
  altri membri possono solo vedere/aprire i video.
- Ultimi accessi Beta 1.1 (`domain/lastSeen.ts` + `profiles.recordLastSeen`):
  `users/{uid}.lastSeenAt` è un timestamp server aggiornato solo dal
  proprietario a login/apertura e ritorno in primo piano, con throttle
  client di 5 minuti e nessun heartbeat continuo; primo salvataggio
  onboarding lo inizializza. Le rules consentono il cambio solo al
  proprietario e solo con `request.time` (anche sospeso, toccando solo
  quel campo), quindi l'admin non può falsificare accessi altrui. Il
  Pannello admin riusa `observeAllProfiles`: Panoramica mostra la lista
  ordinata dal più recente con avatar/nome/email, relativo e data/ora
  Europe/Rome; profili legacy senza campo in fondo come «Mai registrato»,
  e la scheda Membri ripete l'ultimo accesso.
- Eliminazione membro Beta 1.0 (`domain/memberDeletion.ts` +
  `profiles.adminDeleteMember`): solo admin Domenico, mai sé stesso o
  account admin, conferma forte con nome/email e digitazione email in
  Pannello admin → Membri. Prima va scaricato il backup admin v5
  (include utenti, avatarClaims, gruppi, partite/voti/premi conclusi, sondaggi/
  passaggi e cardRatings; esclude push/Auth). Repository raccoglie i
  riferimenti e li pulisce in batch da massimo 400 operazioni, profilo
  `users/{uid}` per ultimo per poter ritentare in caso di errore:
  `avatarClaims` del membro, `cardRatings` date/ricevute,
  `pushSubscriptions`, `notificationEvents` propri, `simulationResults` creati o giocati, `simulationRooms`/`simulationRoomMembers`,
  `groups/brotherhood.memberIds`, attendance/selected/slot/role/team
  solo in partite `scheduled` non terminate con promozione lista
  d’attesa, voti solo in sondaggi aperti, `carDrivers` e
  `rideRequests`/responses nei passaggi aperti. Partite terminate,
  voting/completed, tabellini e `matches/{id}/votes` e awardVotes storici non sono
  mai toccati. Account Firebase Auth resta separato e va eliminato in
  Console; senza quel passaggio l’utente potrebbe rifare onboarding.
  Rules compatte: delete `users` solo admin/non sé/non email admin,
  update `groups` solo admin su `memberIds/updatedAt`; le altre delete/
  update admin esistenti coprono la pulizia. Regole da pubblicare prima
  del codice.
- Altezza PWA iOS: `src/appHeight.ts` misura innerHeight,
  visualViewport e clientHeight, aggiorna `--app-height` su
  resize/orientation/visualViewport e, in standalone, colma scarti
  safe-area plausibili con lo schermo logico. HTML/body/root/AppShell
  usano la variabile e lo sfondo gradiente arriva al bordo inferiore;
  dock principale/Admin abbassate di circa 11px (`max(2px, safe-area - 3px)`, sopra home indicator) e padding contenuti ridotti in pari misura.
- Flusso partita Beta 1.0: `scheduled` terminata → creatore/admin
  segnano `score`, `resultEntered`, `resultEnteredAt` (solo prima volta),
  `playedPlayerIds`, `teamAssignments` e gol esterni espliciti → ogni
  giocante conferma gol/autogol/parate anche 0
  (`goalDeclarationPlayerIds`; legacy: chiave `goalsByUser` presente =
  dichiarato). Dopo 12 ore da `resultEnteredAt` i mancanti valgono 0
  automatico (`autoZeroPlayerIds`) e una differenza positiva non blocca;
  eccesso blocca sempre. Legacy senza timestamp non scade finché il
  risultato non viene risalvato/corretto. `domain/resultGoals.ts`
  verifica somme Bianchi/Neri o Brotherhood 8v8, autogol agli avversari
  e differenza esterni temporanei. Solo admin apre pagelle 3–12 ore
  (sblocco somme con `goalsOverrideReason` visibile) → `voting` segreto,
  slider default 6, copertura esplicita, voti modificabili. Medie finali
  = voti espliciti + 6 implicito per ogni voto mancante verso ciascun
  altro giocante; nessuno vota = media base 6 tutti, singolo giocante 6.
  Chiusura completa automatica nella transazione dell'ultimo voto.
  Scadenza = `completed` in derivata (`isEffectivelyCompleted`) anche se
  Firestore è ancora `voting`: statistiche/MVP/fantavoto/share contano
  subito; primo client autenticato che apre persiste finalizzazione
  (`finalizeExpiredVoting`, medie implicite, `votingAutoClosed`) e invia
  push dedupe. Legacy voting senza deadline resta aperta. Chiusura
  anticipata/proroga solo prima scadenza, riapertura/reset/azzeramento
  votante sono correzioni avanzate Admin.
- Portieri fissi Beta 1.0: `users/{uid}.isFixedGoalkeeper` è modificabile
  solo dall'admin Domenico dal Pannello admin Membri, con toggle per
  membro: possono esserci più designati contemporaneamente. Ciascuno,
  quando occupa lo slot POR, dichiara le proprie chiavi
  `savesByUser`/`penaltySavesByUser` insieme ai gol/autogol;
  creatore/admin correggono; le rules compatte limitano il giocatore
  alla propria chiave, mentre flag e coerenza li verifica il repository. Tutti i
  membri vedono clean sheet, gol subiti/media, parate clamorose, rigori parati e
  badge Muro (clean sheet o voto >=7.5) in Profilo, Classifiche/popup e
  pagelle; `domain/goalkeeper.ts` conta solo partite effettivamente concluse da POR.
- Fantavoto Beta 1.0: `domain/fantavoto.ts` calcola voto base pagelle
  + gol +0,25 ciascuno (cap bonus gol +3,00) + MVP +0,50 + parate
  clamorose dei portieri fissi designati +0,25 ciascuna - autogol 0,50
  ciascuno, con breakdown per linea. Nessun bonus assist/clean sheet/
  rigore parato/parate normali. Media fantavoto in statistiche,
  ordinamento Classifiche Fantavoto, Top 5/Flop 5 nel dettaglio a
  pagelle chiuse, colori voto condivisi e modello condivisione
  WhatsApp ordinato per fantavoto con autogol nel dettaglio.
- Divertimento Beta 1.0: carta FIFA votata dai compagni in
  `cardRatings/{voterUid}_{targetUid}` (groupId, voterUid, targetUid,
  kind outfield/goalkeeper, values sei interi 40-99, skillStars e
  weakFootStars interi 0-5, timestamp; legacy senza stelle ammesse
  dalle rules solo in coppia assente/valida, repository/UI le
  richiedono a ogni salvataggio). Movimento VEL/TIR/PAS/DRI/DIF/FIS;
  portiere fisso o POR principale TUF/PRE/RIN/RIF/VEL/POS.
  `domain/playerCard.ts` aggrega la media aritmetica arrotondata per
  parametro, overall media dei sei parametri finali, base provvisoria
  da ruolo senza voti, tier oro >=80/argento >=70/bronzo >=60/crisi
  <60; Skill Moves/Weak Foot media stelle arrotondata a 0,5
  (`roundToHalfStar`), null/in attesa senza voti stelle, nessun
  effetto su overall/probabilità. `components/ui/StarRating.tsx`
  rende le 5 stelle stile FIFA (gialle piene, mezza gialla, vuote
  lavanda) su carta, draft Solo/online (snapshot poolPlayers con
  skillStars/weakFootStars nullable, legacy normalizzati a null) e
  carta MVP/PNG.
  Repository realtime; lettura membri attivi per aggregazione client,
  UI mostra solo media aritmetica e numero votanti, mai voti singoli altrui.
  Editor slider solo nel popup/scheda giocatore di Classifiche; Profilo compatto senza sezione Valuta compagni.
  In Home, `features/home/CardRatingPromptBanner.tsx` +
  `domain/cardRatingPrompt.ts` mostrano un avviso compatto con progresso
  personale valutati/totale solo finché mancano compagni attivi da
  valutare per intero (parametri + stelle, tipo carta corrente;
  legacy senza stelle da completare, stesso criterio sblocco
  simulatore); il tasto
  **Valuta ora** apre direttamente la scheda del primo compagno non
  valutato in Classifiche e a completamento l'avviso sparisce.
  Admin azzera valutazioni ricevute/date da Pannello admin → Membri.
  Backup admin v6 include cardRatings (documenti grezzi, quindi anche skillStars/weakFootStars) e simulationResults; reset admin ed elimina membro cancellano gli stessi documenti, stelle incluse. Regole Firestore da pubblicare
  prima del codice.
  Moduli solo partite reali (`domain/matchRoles.ts`): 5v5
  1-1-2-1/1-2-1/1-2-2/1-3-1/1-1-1-2 separati Bianchi/Neri, 8v8
  1-3-2-2/1-3-3-1/1-2-3-2/1-3-1-3/1-2-4-1 Brotherhood; legacy senza
  campi = 1-1-2-1/1-3-2-2 con id slot storici, altri moduli id
  generici team-N canonicalizzati per squadra+indice. Creatore sceglie
  alla creazione; creatore/admin cambiano dopo dal dettaglio via
  `setMatchFormation` in transazione, con remapping occupanti nella
  stessa squadra per ruolo/linea/lato e `roleOverrides` ricalcolati.
  Campo, squadre equilibrate, risultato/squadre, portiere/statistiche
  e share formazione derivano dagli stessi slot dinamici. Regole
  Firestore `validFormationFields` + slot canonici per modulo vanno
  pubblicate prima o insieme al codice; backup grezzo include i campi.
  `domain/balancedTeams.ts` propone squadre 5v5 equilibrate con
  ricerca esaustiva deterministica su ripartizioni e slot
  (forza overall + penalità ruolo/portiere, esterni neutri 65);
  anteprima in dettaglio e conferma `applyBalancedTeams` in
  transazione su slotOverrides/guestSlotOverrides/roleOverrides
  esistenti, tutti i membri prima della fine partita.
  `domain/shareFunnyPagelle.ts` + `infrastructure/share/funnyPagelleImage.ts`
  generano la pagella ironica PNG (MVP, cucchiaio di legno e bomber
  automatici + premi votati goffo/gasato/fantasma/teatrale/sfortunato,
  frase deterministica) solo a pagelle concluse. Nessun portiere/Muro
  automatico. `domain/awardVotes.ts` sanitizza/calcola vincitori e
  pareggi; voti opzionali/segreti/modificabili, senza autovoto e senza
  bloccare chiusura. Backup include awardVotes solo a pagelle
  concluse/scadute; admin reset voti/partita elimina anche awardVotes.
  Tutte le condivisioni foto WhatsApp inviano solo il file PNG, senza
  titolo/testo; fallback download + wa.me senza testo precompilato.
  `domain/shareMvpCard.ts` deriva la carta speciale oro MVP della serata
  (uno o più MVP condivisi) da medie rivelate, gol, fantavoto, overall
  e stelle Skill Moves/Weak Foot correnti `cardRatings`; `features/matches/MvpSpecialCardSection.tsx`
  la mostra animata nel dettaglio partita con selettore e rispetto di
  `prefers-reduced-motion`, mentre
  `infrastructure/share/mvpCardImage.ts` genera il PNG WhatsApp
  1080×1350 con fallback download/WhatsApp senza testo. Nessuna scrittura su database
  e nessuna statistica alterata.
- Insight Beta 0.8/0.9: `domain/playerInsights.ts` deriva MVP (media più alta,
  spareggio gol, condiviso a parità), forma ultime 5, miglior voto, streak
  e testa a testa 5v5 solo con slot espliciti di entrambi.
  `domain/polls.ts` valida sondaggi schedule, yesNo e carpool, id
  deterministici anti-duplicato e selezione canonica: schedule separato
  solo senza prossima partita e chiuso quando la partita viene creata;
  doccia/auto collegati alla prossima partita e scaduti in derivata al
  calcio d'inizio (repository blocca azioni, regole compatte non
  impongono integralmente le scadenze temporali dei poll); `domain/carpool.ts`
  gestisce autisti senza numero posti, richiesta diretta/cambio autista,
  richiesta broadcast a tutti i convocati con offerte/rifiuti, scelta
  del passeggero, annullamento e accetta/rifiuta modificabili. `domain/calendar.ts` genera ICS
  Europe/Rome 1h e link Google Calendar. Campo default `Innaro` (solito,
  5v5, WhatsApp Gennaro); Zeus/Maracanà suggerimenti discreti 5v5,
  selezione imposta/suggerisce 5v5, testo libero e cambio manuale liberi.
- Home Beta 0.7: `getNearestMatch` (`domain/matchState.ts`) sceglie
  sempre la partita più vicina — priorità a quella in corso, poi la
  prossima futura per data+ora, escluse terminate/voting/completed e
  date non valide. RSVP e tasto WhatsApp Innaro seguono la stessa
  partita. `formatMatchCountdown` + componente locale in `HomeScreen`
  mostrano il countdown live (`Tra 2g 4h 12m`, `Tra 04:12:33`,
  `In corso · finisce tra MM:SS`) con tick di 1s limitato alla pillola.
- Scheda giocatore Beta 0.7: in Classifiche il tap su un giocatore apre
  un popup Liquid Glass (`PlayerInfoPopup`) con avatar grande,
  numero/nome, ruoli preferiti, email, badge Admin dell'app solo per
  l'admin e Presenze/Gol/Media Voto/Media Fantavoto/MVP/Autogol sull’intero storico, più storico voti compatto. Chiusura X, tap
  fuori o Esc; nessuna modifica dal popup.
- Classifiche: `rankPlayers` ordina sempre in modo decrescente per
  fantavoto (predefinito), overall carta, media voto, gol o presenze, sempre
  sull’intero storico senza filtro date; filtri UI compatti in una riga di
  pillole scorrevoli, altre metriche come spareggio e nome per stabilità.
- Prenotazione Innaro: `domain/whatsappBooking.ts` riconosce il luogo
  «innaro» case-insensitive e, solo in Home sulla prossima partita,
  mostra «Prenota su WhatsApp» verso Gennaro
  (`GENNARO_WHATSAPP_NUMBER` in `domain/constants.ts`, formato wa.me
  con sole cifre) con messaggio oggi/stasera oppure giorno della
  settimana italiano, data e ora. Numero vuoto = nessun link rotto.
- Avatar campione unici: 22 preset con ruolo suggerito
  POR/DIF/EST/CEN/ATT in `domain/avatars.ts` (file statici
  `public/avatars/*.webp` 512×512); un preset appartiene a un solo
  utente tramite
  `avatarClaims/{presetId}`. Onboarding/Profilo mostrano in realtime
  gli occupati disabilitati con proprietario; salvataggio profilo,
  claim del nuovo preset e rilascio del precedente avvengono in una
  transazione Firestore, e le rules richiedono che a fine transazione
  il claim del preset salvato sia dell'utente. Foto personale e
  iniziale/gradiente rilasciano il claim. Al login, un profilo
  completo preesistente con preset senza claim lo reclama
  automaticamente senza rubarlo se è di un altro.
- Gli esterni temporanei compaiono in formazione ma non vengono votati
  né salvati nelle statistiche: solo i membri fissi sono `Player`.
- Logo PWA e TopBar usano `public/icon-192.png` (pin verde con pallone);
  restano anche apple-touch-icon e icon-512 per installazione.

## Notifiche Web Push

Il service worker custom `src/sw.ts` (strategia `injectManifest`)
mantiene la precache Workbox e gestisce `push`/`notificationclick` con
deep link Home/sondaggi (`?view=polls`), partita (`?view=matches&matchId=`)
e pagelle (`?view=voting|pagelle&matchId=`). Il client
(`src/infrastructure/push`) chiede il permesso solo da tap esplicito
(Profilo o avviso Home), crea la subscription VAPID e la salva cifrata con
la chiave pubblica RSA. L'avviso Home (`features/home/PushPromptBanner.tsx`
+ logica pura `domain/pushPrompt.ts`) compare solo se serve: app standalone
con stato `default`/`granted-unsubscribed` → **Attiva notifiche**/**Più
tardi**; standalone `denied` → istruzioni Impostazioni; iOS non installata
(`needs-install`) → breve Aggiungi alla Home. `subscribed`/`unsupported`
non mostrano nulla; **Più tardi**/chiusura salvano uno snooze locale per
utente di 7 giorni, così non diventa spam.
L'endpoint Vercel `api/send-push.ts` verifica l'ID token Firebase,
valida evento/stato/attore/destinatari da Firestore, registra
`notificationEvents/{type}_{entity}_v{version}` per evitare duplicati e
consentire cambi scelta successivi, decifra le subscription con la chiave
privata server e invia con `web-push`. Eventi: `newMatch` a tutti tranne
creatore; `matchUpdated` ai confermati escluso editor; `newPoll`/
`pollClosed` ai membri escluso il creatore (admin incluso se non creatore); `rideRequested` all'autista;
`rideBroadcastRequested` ai convocati della prossima partita escluso
passeggero; `rideAccepted`/`rideRejected` al passeggero (diretta o
offerta/rifiuto broadcast); `rideConfirmed` all'autista scelto;
`resultEntered` ai giocanti escluso chiamante; `tabellinoReady` solo
admin escluso chiamante; `votingOpen`/`votingClosed` solo ai giocanti
escluso chiamante. Scadenze 12h dichiarazioni e pagelle sono
client-triggered: primo client dopo scadenza notifica/finalizza con
dedupe; senza apertura app push/persistenza aspettano, derivata resta
corretta. `notificationVersion` su match/poll e
`version` su rideRequests incrementano solo a cambi notificabili; regole
Firestore verificano ID dedupe, stato, attore e versione sorgente.

- Beta 1.1 — Simulatore draft stile FIFA: `domain/matchSimulator.ts` contiene logica pura locale (proposte draft 1-su-3 per slot, intesa ruolo 0-3, valutazione squadra, assegnazione avversari rimasti e motore eventi deterministico per seed). `features/matches/MatchSimulator.tsx` è una `screenMode` dedicata **simulator**, aperta dalla tab in `MatchesScreen` e renderizzata da `App` a tutto schermo senza TopBar, intestazione Partite, tab o dock (solo freccia indietro); layout compatto e telecronaca live/finale a scroll interno, fine partita con solo Prosegui e fase summary separata full-screen scorrevole con riepilogo completo e pagelle in una colonna nomi interi e usa membri attivi, prossima partita per preselezione pool e `cardRatings` per overall/parametri. `domain/matchSimulator.ts` assegna anche `playerLines` a tutti i 10: voto 4-10 a mezzi voti da overall/intesa/prestazione/eventi/gol/autogol rari/parate/infortunio/gol subiti e fantavoto via `computeFantavoto` (gol +0,25 cap +3, MVP +0,50, parate clamorose solo `isFixedGoalkeeper` +0,25, autogol −0,50). A fase finished la UI salva una sola volta tramite `SimulationRepository` in `simulationResults/{creatorUid}_{runId}` (transazione create-if-absent; rigioca genera nuovo runId e conta), con creatorUid, squadre/slot, mappe gol/autogol/parate/parate clamorose/voti/fantavoti, infortunati, MVP, overall/intesa draft e `createdAt` server. Repository valida attore, 10 membri attivi, partizione 5+5, mappe complete, coerenza score/gol/autogol e range voti. `domain/simulationStats.ts` aggrega presenze/gol/autogol/media voto/media fantavoto/MVP/storico senza vittorie/pareggi/sconfitte; `LeaderboardScreen` ha tab Reali/Simulatore, filtri simulati Fantavoto/Media Voto/Gol/Presenze simulate e popup storico simulato. Backup v6 include `simulationResults` e `simulationTournaments`; eliminazione membro elimina documenti creati o giocati. Rules `simulationResults` volutamente leggere: lettura membri attivi, create solo creatore attivo con id deterministico, chiavi esatte, liste 10/5/5, mappe da 10, slot validi, score/draft interi nei range e `createdAt == request.time`; coerenza completa validata dal repository con payload normalizzato (seed int32 positivo, conteggi interi, voto/FV due decimali); update/delete solo admin. **Regole da pubblicare prima o insieme al codice.** Nessuna statistica/pagella reale alterata. Commento eventi assurdo/divertente con budget totale 10-14 schede inclusi inizio/intervallo/fine, minuti giocatore distanziati almeno 5 minuti, una sola frase specifica a partita, tiri assurdi generici e infortuni rari; icone evento da `simulationEventIcon` (⚽/🧤/🥅/🟨/🩹/😂/⏱️) accanto ad avatar/frase; ogni evento giocatore porta protagonista/squadra e, nelle parate, tiratore secondario, così la UI mostra avatar grande con bordo Bianchi/Neri, nome/minuto ed eventuale avatar piccolo; playback UI 90' velocizzato con pause nei popup interattivi, pausa, velocità 1x/2x e salto al risultato; animazioni carte disattivate con `prefers-reduced-motion`. Vincolo accesso simulatore: `getCardRatingPromptState(authUid, friends, cardRatings)` (membri attivi = profilo completato/non sospesi, escluso sé stesso, solo valutazioni valide per tipo carta corrente) blocca `MatchSimulator` prima di pool/draft/simulazione con progresso, elenco mancanti e **Valuta ora** verso primo compagno in Classifiche; listener realtime di profili/`cardRatings` sbloccano immediatamente quando mancano zero valutazioni (anche se il vincolo scatta durante una live, la riproduzione si ferma finché resta attivo). In Home, se mancano valutazioni, una riga a due box compatti affianca progresso carte/**Valuta ora** (sinistra) e novità Simulatore draft bloccata con accesso diretto (destra); a carte complete il box carte scompare e il Simulatore draft occupa tutta la larghezza orizzontale con la stessa altezza compatta (`h-[116px]` in entrambi gli stati) e **Gioca ora**.
- Stanze online simulatore (Beta 1.1): `domain/simulationRooms.ts` contiene tipi/stati, TTL 10 minuti, pick 30 secondi, durata live con finestre decisionali da 30 secondi, seed/run/result deterministici, turni alternati (primo pick alternato in rivincita), validazione pick, auto-pick migliore per intesa/overall, minuto da `startAt`, presenza e claim disconnessione dopo 2 minuti. Firestore `simulationRooms/{roomId}` salva host/guest/participantIds, snapshot pool 10 carte, ready, turnUid/deadline, picks, seed/runId/round, score/winner/resultId, rematch, lastSeen e timestamp; `simulationRoomMembers/{uid}` è il puntatore transazionale una-stanza-attiva-per-utente. Repository crea/join/ready/pick/auto-pick/leave/expire/claim/heartbeat/finalize/rematch in transazioni anti-doppio join/pick, verifica carte complete per create/join/rematch e, alla finalizzazione, ricalcola deterministicamente `simulateMatch` da snapshot/pick/seed prima di creare una sola volta `simulationResults/room_<roomId>_<round>` con mode/host/guest/winner/round. UI `OnlineMatchSimulator` (lobby realtime, Unisciti, Pronto, draft/live/summary, storico testa a testa, rivincita) è integrata in `MatchSimulator` con segmented Solo/Stanze online; Home avvisa stanza aperta/sfida in corso. Backup admin v6 include `simulationRooms` e `simulationTournaments`; eliminazione membro rimuove stanze e puntatori. Rules: lettura membri attivi, create solo host attivo open, update partecipanti/join/expire con core immutabile/transizioni chiuse/pick append-or-rematch-reset, delete admin; puntatori propri o liberati da partecipante/scadenza; risultato online solo partecipante con stanza coerente. **Regole da pubblicare prima o insieme al codice.**

- Torneo online da 8 (Beta 1.1): `domain/simulationTournaments.ts` contiene lobby/tabellone puri, sorteggio deterministico da seed, avanzamento quarti→semifinali→finale, rigori spareggio interattivi su pareggio (legacy deterministici solo per sfide già decise), ritiro/forfait a cascata, scadenza e percorso campione. Firestore `simulationTournaments/{id}` salva host, 8 partecipanti, ritirati, snapshot pool 10 carte, 7 sfide con roomId/score/rigori/winner/resultId, campione e timestamp; `simulationTournamentMembers/{uid}` impone una partecipazione attiva (eliminati/ritirati liberati). Repository crea/join/leave/start/open-match/sync/expire in transazioni, verifica carte complete a create/join/start/open, apre stanze deterministiche `tournament-<id>-<matchId>` riusando draft/live/finalizzazione esistenti e sincronizza avanzamento nella stessa transazione di fine/abbandono/claim stanza; stanza ready scaduta riapribile, risultato `simulationResults` una sola volta. UI `SimulationTournament` full-screen compatta con lobby 8 slot, host avvia, tabellone live, apri/entra sfida, ritiro, campione/storico e avviso Home/rientro; `OnlineMatchSimulator` in modalità torneo nasconde rivincita e torna al tabellone. Solo campione: `domain/shareTournament.ts` + `infrastructure/share/tournamentVictoryImage.ts` generano PNG 1080×1350 coppa/avatar/nome/data e schema classico completo quarti→semifinali→finale→campione con nomi/risultati/rigori/forfait; share nativo solo file o fallback download + `https://wa.me/` senza testo. Backup admin v6 include `simulationTournaments`; eliminazione membro rimuove da lobby, ritira da attivo facendo avanzare avversario e conserva finito. Rules: shape/transizioni torneo chiuse, puntatori propri/partecipante/scadenza, stanza torneo create solo partecipanti torneo attivo con pool coerente, ready>abandoned ed expired>ready, niente rivincita torneo. **Regole da pubblicare prima o insieme al codice.**

- Beta 1.1 — Formazione iniziale alla creazione: `domain/createMatchSetup.ts` contiene logica pura locale per normalizzare presenti/convocati (creatore incluso primo, solo attivi, capienza da formato/esterni), numero esterni 0-5 solo 5v5, posizionamento diretto dal campo (tap + → selettore solo avatar+nome intero, senza ruoli; occupante → sposta/sostituisci/rimuovi), spostamento solo in slot libero e derivazione `roleOverrides` dagli slot espliciti. `features/matches/CreateMatchScreen.tsx` mostra Campo di gioco ristretto a sinistra con Quota a persona (€) a fianco, suggerimenti campo compatti (`LocationChips compact`), selettore esterni e `MatchPitch compact` più alto/proporzionato (560px 5v5, token ridotti, etichette slot solo POR/DC/ES/ED/ATT) con 10 posti 5v5 / 8 posti Brotherhood 8v8. Alla pubblicazione `useBrotherhoodState` passa lo setup a `CreateMatchInput`; il repository Firebase crea la partita in transazione leggendo i profili candidati, scartando non attivi/sospesi/non completati o fuori gruppo, normalizzando di nuovo lo setup e salvando `attendance.in` nell'ordine scelto, `selectedPlayerIds`, `guestCount`, `slotOverrides`, `guestSlotOverrides`, `roleOverrides`. Le regole Firestore `validInitialSetup`/`validNewMatch` richiedono partita `scheduled` pulita, creatore tra i presenti, capienza, `selectedPlayerIds == attendance.in`, slot validi/unici per formato, esterni coerenti e nessun campo tabellino/pagelle precompilato: **vanno pubblicate prima o insieme al codice**. Backup invariato: esporta documenti partita grezzi, quindi include già formazione iniziale.


- Partite simulate interattive (Beta 1.1): `domain/matchSimulator.ts` pianifica deterministicamente 4 momenti (2 per lato; attacco/difesa/portiere e, con probabilità 27%, un rigore raro da fallo in area), descrizioni concrete minuto/protagonista/situazione, scelte bilanciate senza percentuali né opzione etichettata corretta ed esiti probabilistici da parametri/intesa/contesto/avversario/portiere con roll hash seed+momento+scelta. `interactivePlaybackState` ferma il minuto nelle finestre popup da 30s per ogni decisione, rigore incluso; scelta anticipata lascia animazione e poi chiude il popup. UI condivisa `SimulationDecisionModal`/`InteractiveMomentCard`/`PenaltyGoal` in `SimulatorShared.tsx`: modal in sovraimpressione sopra la partita, descrizione sopra mini-scena campo, telecronaca sotto solo con gli esiti con avatar protagonista/compagni/avversari, pallone, frecce/zone cliccabili e animazione esito; rigore con porta frontale ed esattamente 6 zone: da tiratore selettore Cambia tiratore 5 avatar+nome+TIR, da portiere scelta della casella del tuffo contro zona tiratore nascosta ponderata TIR; palla/tuffo animati e parata media circa 33%. Solo decide i Bianchi e auto-risolve i Neri; online `simulationRooms.interactiveDecisions` è append-only in transazione, solo sfidante del lato in finestra, timeout auto da qualsiasi partecipante presente, finalizzazione ricalcolata da snapshot/seed/pick/scelte e risultato una sola volta con decisioni codificate in `simulationResults.interactiveDecisions`. Torneo eredita le stanze; pareggio resta live nel tabellone finché `penaltyShootoutDecisions` (tiri alternati; tiratore e portiere scelgono in contemporanea zona/tuffo nascosti, cambia tiratore, timer 30s unico, auto a scadenza per chi manca) non produce `penaltyShootoutWinnerUid`/punteggio rigori, poi sync avanza nella stessa transazione. Rules validano campi/limiti/transizioni append-only/reset rivincita-riapertura e compatibilità legacy; backup admin include interi documenti stanza/risultato. **Regole da pubblicare prima o insieme al codice.**


Beta 1.1 aggiornamento interattivo/reset: popup Solo/online/torneo con identità TU/AVVERSARIO/COMPAGNO e parametri specifici visibili (TIR/PAS/DRI protagonista, TIR destinatario concreto del passaggio, DIF/VEL avversario, RIF/POS/PRE portiere; difesa DIF/VEL/FIS vs DRI/TIR). Probabilità ribilanciate perché le scelte creino spesso vantaggio/occasione/gol o sventino il pericolo, con forte peso dei parametri specifici e nessuna garanzia/scelta dominante. Sequenza momenti corretta: ogni decisione propria nasce con popup e timer 30s reali interi, velocità 2x non consuma il timer, auto solo a scadenza vera e animazione esito separata; Solo mostra popup in pausa anche per i momenti Neri con attesa avversaria chiara, senza countdown breve né pulsanti scelta, online l’avversario ha i suoi 30s in attesa chiara e una registrazione tardiva ancora la finestra successiva a timer intero; `source` distingue manual/timeout/opponent/skipped/automatic e solo timeout vero viene raccontato come tempo scaduto. Rigore: portiere centrato prima del tuffo, zona tuffo nascosta variabile ponderata RIF/POS/PRE e lettura deterministica del tiratore, animazione verso zona reale. Classifiche → Simulatore: tasto compatto **Reset** solo admin a destra di “Tocca un giocatore per lo storico simulato.”, conferma digitando RESET con conteggio partite simulate e promemoria backup; repository cancella in batch solo `simulationResults` del gruppo (delete Firestore solo admin), senza toccare partite reali/pagelle/carte/stanze/tornei; backup admin continua a includere `simulationResults` prima del reset.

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
                            isProfileCompleted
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
                            guestCount (0..5), youtubeLinks[] (max 10),
                            score { teamA, teamB }, goalsByUser{},
                            finalMatchVotes{}, createdAt, updatedAt
matches/{matchId}/votes/{voterUid}_{targetUid}
                            voterUid, targetUid, vote (4.0..10.0),
                            createdAt, updatedAt
pushSubscriptions/{sha256(endpoint)}
                            uid, ciphertext RSA-OAEP della subscription,
                            userAgent, createdAt, updatedAt
notificationEvents/{matchId}_{type}
                            uid, type (newMatch|votingOpen), matchId,
                            createdAt; dedupe degli invii push
```

Le regole di sicurezza sono in `firestore.rules` nella root e vanno
pubblicate in Firebase Console. Firebase Storage non è usato: gli avatar
preset sono file statici e le foto caricate vengono compresse lato client
(256×256 JPEG) e salvate come data URL in `users/{uid}.avatarUrl`.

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
  per data+ora decrescente (`domain/matchState.ts`). Lo stato è derivato:
  Programmata, In corso nella prima ora, Terminata da inizio+1h anche
  con Firestore `scheduled`, Terminata · Pagelle aperte con `voting`,
  Conclusa con `completed`; `now` si aggiorna ogni 30 secondi e al
  ritorno in primo piano. Il tap apre `MatchDetailScreen`: formazione
  sopra (editabile solo prima di Terminata) e sotto `MatchVotingSection`
  con slider 4.0–10.0 step 0.5 e tasti −/+; esterni non registrati, sé stesso e
  non giocanti sono esclusi dai votabili. Deep link `?view=voting`
  apre il dettaglio della partita con pagelle aperte.
- Slot/ruolo per partita: `slotOverrides[uid]` è facoltativo e vale
  solo per quel match. Nel dettaglio i convocati toccano uno slot libero
  della lavagna per spostare il proprio avatar; il salvataggio è
  transazionale, impedisce duplicati sullo stesso slot e aggiorna anche
  `roleOverrides[uid]` con il ruolo derivato. Le scelte esplicite hanno
  precedenza, poi la lavagna auto-assegna gli altri convocati ed esterni.
  Senza slot si usa il primo ruolo favorito per l'auto-assegnazione.
  `domain/matchRoles.ts` definisce gli slot stabili 5v5/8v8 e calcola
  assegnazioni. Gli esterni sono `guest-1`..`guest-5` con
  `guestSlotOverrides`; assegnazione iniziale deterministica, poi
  creatore/admin li seleziona e li sposta in uno slot libero.
- Permessi Beta 0.4 (`domain/matchManagement.ts` + rules su email Auth):
  admin Domenico modifica qualsiasi partita (giorno/orario/campo),
  elimina partite/voti, sposta qualsiasi giocatore ed esterno, gestisce
  esterni/risultato/chiusura pagelle. Il creatore gestisce la propria e
  la modifica finché non è conclusa; eliminazione solo admin. Update
  Firestore a campi limitati per operazione. Solo Antonio
  (`antoniopalumb34@gmail.com`, `domain/youtubeLinks.ts`) scrive
  `youtubeLinks` (max 10, URL canonici, embed youtube-nocookie); admin e
  altri membri possono solo vedere/aprire i video.
- Altezza PWA iOS: `src/appHeight.ts` misura innerHeight,
  visualViewport e clientHeight, aggiorna `--app-height` su
  resize/orientation/visualViewport e, in standalone, colma scarti
  safe-area plausibili con lo schermo logico. HTML/body/root/AppShell
  usano la variabile e lo sfondo gradiente arriva al bordo inferiore;
  dock e contenuti mantengono `env(safe-area-inset-bottom)`.
- Flusso partita: `scheduled` → inserimento risultato/marcatori con
  conferma di `playedPlayerIds` (default convocati, correzioni last
  minute entro capienza) → `voting` → pagelle solo dei giocanti (o
  chiusura manuale) → `completed`. Presenze, gol e media voto in
  classifica derivano solo da `playedPlayerIds` delle partite
  `completed` (fallback selected/attendance per vecchie partite).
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
  l'admin e Presenze/Gol/Media Voto coerenti col filtro date corrente
  (indicato nel popup), più storico voti compatto. Chiusura X, tap
  fuori o Esc; nessuna modifica dal popup.
- Classifiche: `rankPlayers` ordina sempre in modo decrescente per
  media voto, gol fatti o presenze (filtro date invariato), con le
  altre metriche come spareggio e nome per stabilità.
- Prenotazione Innaro: `domain/whatsappBooking.ts` riconosce il luogo
  «innaro» case-insensitive e, solo in Home sulla prossima partita,
  mostra «Prenota su WhatsApp» verso Gennaro
  (`GENNARO_WHATSAPP_NUMBER` in `domain/constants.ts`, formato wa.me
  con sole cifre) con messaggio oggi/stasera oppure giorno della
  settimana italiano, data e ora. Numero vuoto = nessun link rotto.
- Avatar campione unici: 20 preset con ruolo suggerito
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
deep link `/?view=matches` e `/?view=voting`. Il client
(`src/infrastructure/push`) chiede il permesso solo da tap nel Profilo,
crea la subscription VAPID e la salva cifrata con la chiave pubblica RSA.
L'endpoint Vercel `api/send-push.ts` verifica l'ID token Firebase,
valida evento/destinatari da Firestore, registra
`notificationEvents/{matchId}_{type}` per evitare duplicati, decifra le
subscription con la chiave privata server e invia con `web-push`.
Eventi ammessi: solo `newMatch` e `votingOpen`. Per le pagelle i
destinatari sono calcolati da `getVotingPlayerIds` in
`src/domain/push.ts`, che usa `getPlayedPlayerIds` in
`src/domain/selection.ts`: solo chi ha effettivamente giocato riceve
la push; confermati esclusi/lista d'attesa sono fuori. Il salvataggio
risultato popola `playedPlayerIds` prima della chiamata all'endpoint.

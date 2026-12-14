# Flegrea Match — Brotherhood

PWA mobile-first per gestire le partite di calcetto/calcio del gruppo di
amici **Brotherhood**: partite 5v5 interne (Bianchi vs Neri) e 8v8 contro
squadre esterne, lavagne tattiche, pagelle post-partita (4.0–10.0) e
classifiche di presenze, gol e media voto con filtro temporale.

- App: **Flegrea Match** · Gruppo/spogliatoio: **Brotherhood**
- Stack: React + TypeScript + Vite + Tailwind CSS + lucide-react
- PWA: `vite-plugin-pwa` (installabile su iPhone e Android senza store)
- Backend previsto: Firebase Auth (solo login, credenziali create
  dall'admin), Cloud Firestore, Firebase Storage
- Hosting previsto: Vercel, con deploy continuo da GitHub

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

Senza configurazione Firebase l'app gira con i **dati mock** del
prototipo (vedi `src/data/mockFriends.ts`): login, onboarding, home,
partite, pagelle, classifiche e profilo sono già navigabili e
interattivi, ma nulla viene salvato online.

Per collegare Firebase: copia `.env.example` in `.env.local` e compila
le variabili `VITE_FIREBASE_*` con quelle del progetto Firebase.

## Struttura

La struttura è pensata per ridurre l'accoppiamento: ogni schermata vive
nella sua feature, la logica pura nel dominio, Firebase è isolato
nell'infrastructure. Dettagli e regole in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```text
src/
  app/             composizione: App, stato condiviso, container
  components/      UI condivisa: layout (shell, top bar, dock), emblem
  domain/          tipi e logica pura (statistiche), con test
  data/            dati mock del prototipo
  features/        una cartella per schermata
    auth/  onboarding/  home/  matches/  voting/  leaderboard/  profile/
  infrastructure/  porte verso l'esterno, adapter mock, client Firebase
  styles/          tema Liquid Glass
docs/              documentazione di architettura
firestore.rules    bozza regole di sicurezza Firestore
storage.rules      bozza regole Firebase Storage (foto profilo)
```

## Stato del progetto

- [x] Organizzazione e repository GitHub `flegrea-match/flegrea-match`
- [x] Struttura progetto e grafica Liquid Glass dal prototipo
- [x] Schermate: login, onboarding, home, partite 5v5/8v8, nuova
      partita, pagelle, classifiche, profilo
- [ ] Collegamento reale a Firebase Auth / Firestore / Storage
- [ ] Schermata inserimento risultato e tabellino gol
- [ ] Pubblicazione regole Firestore e deploy su Vercel

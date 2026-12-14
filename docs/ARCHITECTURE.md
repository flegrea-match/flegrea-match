# Architettura di Flegrea Match

Obiettivo: **basso accoppiamento e manutenibilità**. Il prototipo Gemini
era un unico file da oltre 2.000 righe (grafica, stato, dati e logica
mescolati). Qui ogni responsabilità ha un posto preciso, così una
modifica a una schermata non rischia di rompere le altre e il passaggio
dai dati mock a Firebase non richiede di riscrivere l'interfaccia.

## Strati e direzione delle dipendenze

```text
features ──► app (stato) ──► domain
   │                            ▲
   └────► components            │
infrastructure ─────────────────┘  (implementa le porte, usa i tipi di dominio)
data (mock) ──► domain
```

Regola semplice: **le frecce vanno in una direzione sola**. Il dominio
non sa nulla di React o Firebase; le feature non importano mai Firebase.

| Cartella | Responsabilità | Può importare |
| --- | --- | --- |
| `src/domain` | Tipi (`Player`, `Role`, partite…) e logica pura: statistiche, medie voto, classifiche. Con test. | niente |
| `src/data` | Dati mock del prototipo, in attesa di Firestore. | `domain` |
| `src/infrastructure` | Porte verso l'esterno (`repositories/ports.ts`), adapter mock, client Firebase. | `domain`, `data` |
| `src/app` | Composizione: `App.tsx` sceglie la schermata, `BrotherhoodContext` tiene lo stato condiviso, `container.ts` decide quali repository usare. | tutto |
| `src/components` | UI condivisa: guscio con sfondo/toast, top bar, bottom dock, emblema. | `app`, `domain` |
| `src/features/*` | Una schermata per cartella: `auth`, `onboarding`, `home`, `matches`, `voting`, `leaderboard`, `profile`. Solo grafica e interazioni di quella schermata. | `app`, `components`, `domain` |
| `src/styles` | Tema Liquid Glass: vetro, dock iOS, animazioni, slider. | — |

## Dove va una modifica tipica

- **Cambia una regola** (es. come si calcola la media voto): `src/domain/stats.ts` + test.
- **Cambia la grafica di una schermata**: solo il file in `src/features/<schermata>/`.
- **Cambia il vetro/dock/colori**: `src/styles/liquid-glass.css`.
- **Arriva Firebase**: nuovo adapter in `src/infrastructure/repositories/`
  che implementa le porte di `ports.ts`, poi una riga in `src/app/container.ts`.
  Le schermate non cambiano.
- **Nuova schermata** (es. inserimento risultato): nuova cartella in
  `src/features/`, un valore in `ScreenMode` (`domain/types.ts`) e una
  riga in `src/app/App.tsx`.

## Stato condiviso

`BrotherhoodContext` espone stato e azioni (login, presenza, esterni,
voti, filtri…) tramite `useBrotherhood()`. Le feature lo consumano senza
prop drilling. Se una feature crescerà molto, il suo stato potrà essere
estratto in un hook dedicato (es. `features/voting/useVoting.ts`)
senza toccare le altre.

## Schema dati previsto su Firestore

```text
users/{uid}                 name, email, groupId, jerseyNumber,
                            favoriteRoles[], avatarUrl, avatarGradient,
                            isProfileCompleted
groups/{groupId}            name, memberIds[]
matches/{matchId}           groupId, mode (5v5|8v8), date, isoDate, time,
                            location, createdBy, status
                            (scheduled|voting|completed),
                            attendance { in[], maybe[], out[] },
                            guestCount (0..5), lineups,
                            score { teamA, teamB }, goalsByUser{},
                            finalMatchVotes{}
matches/{matchId}/votes/{voterUid}_{targetUid}
                            voterUid, targetUid, vote (4.0..10.0), createdAt
```

Le bozze delle regole di sicurezza sono in `firestore.rules` e
`storage.rules` nella root: da rivedere e pubblicare in Firebase
Console quando il progetto Firebase sarà creato.

## Note

- Solo login, nessun "Registrati": le credenziali le crea l'admin in
  Firebase Auth e le consegna ai membri. Al primo accesso
  (`isProfileCompleted == false`) parte l'onboarding.
- Gli esterni temporanei compaiono in formazione ma non vengono votati
  né salvati nelle statistiche: solo i membri fissi sono `Player`.
- Le icone PWA sono per ora un unico SVG (`public/icon.svg`); prima del
  lancio conviene aggiungere le PNG 192/512 per la massima compatibilità.

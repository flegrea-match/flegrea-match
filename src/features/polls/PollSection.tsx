import { useState } from 'react';
import {
  BarChart3,
  Car,
  CalendarPlus,
  Droplets,
  Check,
  Lock,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { LocationChips } from '../../components/ui/LocationChips';
import { DEFAULT_MATCH_LOCATION } from '../../domain/constants';
import { formatMatchDateLabel } from '../../domain/matchManagement';
import { CARPOOL_POLL_QUESTION, getPollResults, getWinningPollOption, MAX_POLL_OPTIONS, selectCanonicalPolls, SHOWER_POLL_QUESTION } from '../../domain/polls';
import { getMatchStartTime } from '../../domain/matchState';
import { CarpoolCard } from './CarpoolCard';
import type { MatchPoll, PollKind } from '../../domain/types';

interface OptionDraft {
  isoDate: string;
  time: string;
  location: string;
}

function emptyOption(): OptionDraft {
  return { isoDate: '', time: '21:00', location: DEFAULT_MATCH_LOCATION };
}

function PollCard({ poll }: { poll: MatchPoll }) {
  const {
    authUser,
    friends,
    isAdmin,
    isTestAccountUser,
    pollSaving,
    handleVotePoll,
    handleClosePoll,
    handleDeletePoll,
    openCreateMatchFromPoll,
  } = useBrotherhood();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const results = getPollResults(poll);
  const winner = getWinningPollOption(poll);
  const totalVotes = results.reduce((sum, result) => sum + result.votes, 0);
  const myVote = authUser ? poll.votes[authUser.uid] : undefined;
  const nameById = new Map(friends.map((player) => [player.id, player.name]));
  const canManagePoll = !isTestAccountUser && (isAdmin || authUser?.uid === poll.createdBy);

  return (
    <article id={`poll-${poll.id}`} className="liquid-glass scroll-mt-4 rounded-[28px] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-sm font-bold leading-snug text-white">{poll.question}</h4>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Creato da {poll.createdByName}{poll.kind === 'carpool' ? ' • passaggi in auto' : ` • ${totalVotes} ${totalVotes === 1 ? 'voto' : 'voti'}`}{poll.linkedMatchId ? ' • collegato alla prossima partita' : ''}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
            poll.status === 'open'
              ? 'border-emerald-300/30 bg-emerald-400/15 text-emerald-200'
              : 'border-white/15 bg-white/10 text-slate-300'
          }`}
        >
          {poll.status === 'open' ? 'Aperto' : 'Chiuso'}
        </span>
      </div>

      {poll.kind === 'carpool' ? (
        <CarpoolCard poll={poll} />
      ) : (
      <>
      <div className="mt-3 space-y-2">
        {results.map(({ option, votes, voterIds }) => {
          const selected = myVote === option.id;
          const percent = totalVotes ? Math.round((votes / totalVotes) * 100) : 0;
          const isWinner = winner?.option.id === option.id && votes > 0;
          return (
            <button
              key={option.id}
              type="button"
              disabled={isTestAccountUser || poll.status !== 'open' || pollSaving}
              aria-pressed={selected}
              onClick={() => void handleVotePoll(poll.id, option.id)}
              className={`relative w-full overflow-hidden rounded-2xl border p-3 text-left transition active:scale-[0.99] disabled:cursor-default ${
                selected
                  ? 'border-emerald-300/60 bg-emerald-400/15'
                  : 'border-white/10 bg-white/[0.04]'
              }`}
            >
              <span
                className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-400/10"
                style={{ width: `${percent}%` }}
              />
              <span className="relative flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                    {option.label ? option.label : `${formatMatchDateLabel(option.isoDate)} • Ore ${option.time}`}
                    {isWinner && (
                      <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">
                        In testa
                      </span>
                    )}
                    {selected && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-200">
                        <Check className="h-3 w-3" /> Il tuo voto
                      </span>
                    )}
                  </span>
                  {option.location && (
                    <span className="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-slate-300">
                      <MapPin className="h-3.5 w-3.5 text-cyan-300" /> {option.location}
                    </span>
                  )}
                  {voterIds.length > 0 && (
                    <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">
                      {voterIds.map((uid) => nameById.get(uid) ?? 'Membro').join(', ')}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-base font-extrabold text-white">{votes}</span>
                  <span className="block text-[10px] font-semibold text-slate-400">{percent}%</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {poll.status === 'open' && (
        <p className="mt-2 text-[11px] text-slate-500">
          {isTestAccountUser
            ? 'Account test in sola lettura: risultati visibili, voto non consentito.'
            : 'Tocca un’opzione per votare; puoi cambiare voto finché il sondaggio è aperto.'}
        </p>
      )}
      </>
      )}

      {canManagePoll && (
        <div className="mt-3 flex flex-wrap gap-2">
          {poll.kind === 'schedule' && winner && totalVotes > 0 && (
            <button
              type="button"
              onClick={() => openCreateMatchFromPoll(winner.option)}
              className="liquid-btn-emerald inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-bold text-white active:scale-[0.98]"
            >
              <CalendarPlus className="h-4 w-4" /> Crea partita dall’opzione vincente
            </button>
          )}
          {poll.status === 'open' && (
            <button
              type="button"
              disabled={pollSaving}
              onClick={() => void handleClosePoll(poll.id)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              <Lock className="h-4 w-4" /> Chiudi sondaggio
            </button>
          )}
          {confirmDelete ? (
            <>
              <button
                type="button"
                disabled={pollSaving}
                onClick={() => void handleDeletePoll(poll.id)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-300/40 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> Conferma elimina
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white"
              >
                Annulla
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-300/25 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200"
            >
              <Trash2 className="h-4 w-4" /> Elimina
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function PollSection() {
  const {
    polls,
    isAdmin,
    isTestAccountUser,
    pollSaving,
    handleCreatePoll,
    handleDeleteDuplicatePolls,
    upcomingMatch,
    now,
  } = useBrotherhood();
  const canonical = selectCanonicalPolls(polls, upcomingMatch?.id, upcomingMatch, now);
  const upcomingStarted = Boolean(
    upcomingMatch && now >= getMatchStartTime(upcomingMatch),
  );
  const [confirmDeleteDuplicates, setConfirmDeleteDuplicates] = useState(false);
  // Accordion esclusivo: sotto le icone si vede solo il tipo selezionato;
  // toccare di nuovo la stessa icona chiude, un'altra sostituisce.
  const [selectedPollKind, setSelectedPollKind] = useState<PollKind | null>(null);
  const [recreatingKind, setRecreatingKind] = useState<PollKind | null>(null);
  const togglePollKind = (kind: PollKind) => {
    setRecreatingKind(null);
    setSelectedPollKind((current) => (current === kind ? null : kind));
  };
  const [question, setQuestion] = useState('Quando giochiamo la prossima partita?');
  const [options, setOptions] = useState<OptionDraft[]>([emptyOption(), emptyOption()]);

  const updateOption = (index: number, patch: Partial<OptionDraft>) => {
    setOptions((current) =>
      current.map((option, itemIndex) => (itemIndex === index ? { ...option, ...patch } : option)),
    );
  };

  const createShowerPoll = async () => {
    if (!upcomingMatch) return;
    const question = upcomingMatch
      ? `${SHOWER_POLL_QUESTION.replace('?', '')} dopo la partita di ${upcomingMatch.dateLabel.toLowerCase()} alle ${upcomingMatch.time} a ${upcomingMatch.location}?`
      : SHOWER_POLL_QUESTION;
    const created = await handleCreatePoll(
      question.slice(0, 120),
      [
        { isoDate: '', time: '', location: '', label: 'Sì' },
        { isoDate: '', time: '', location: '', label: 'No' },
      ],
      'yesNo',
      upcomingMatch?.id,
    );
    if (created) setRecreatingKind(null);
  };

  const createCarpoolPoll = async () => {
    if (!upcomingMatch) return;
    const question = upcomingMatch
      ? `${CARPOOL_POLL_QUESTION.replace('?', '')} per ${upcomingMatch.dateLabel.toLowerCase()} alle ${upcomingMatch.time} a ${upcomingMatch.location}?`
      : CARPOOL_POLL_QUESTION;
    const created = await handleCreatePoll(question.slice(0, 120), [], 'carpool', upcomingMatch?.id);
    if (created) setRecreatingKind(null);
  };

  const submit = async () => {
    if (upcomingMatch) return;
    const created = await handleCreatePoll(question, options, 'schedule');
    if (created) {
      setRecreatingKind(null);
      setOptions([emptyOption(), emptyOption()]);
      setQuestion('Quando giochiamo la prossima partita?');
    }
  };

  return (
    <section className="space-y-3" aria-label="Sondaggi Brotherhood">
      <div className="px-1">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          <BarChart3 className="h-4 w-4 text-emerald-300" /> Sondaggi
        </h4>
        <p className="mt-0.5 text-[12px] text-slate-400">
          Giorno/orario serve solo finché non c’è una partita fissata. Doccia e auto si riferiscono alla prossima partita e scadono al calcio d’inizio.
        </p>
      </div>

      {(
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Crea sondaggio">
          {(
            [
              {
                kind: 'schedule' as PollKind,
                icon: <CalendarPlus className="h-5 w-5 text-emerald-300" />,
                title: 'Giorno/orario',
                subtitle: upcomingMatch ? 'Partita già fissata' : 'Scegli la prossima',
              },
              {
                kind: 'yesNo' as PollKind,
                icon: <Droplets className="h-5 w-5 text-cyan-300" />,
                title: 'Doccia',
                subtitle: upcomingStarted ? 'Scaduto a inizio partita' : upcomingMatch ? 'Spogliatoio Sì/No' : 'Serve la partita',
              },
              {
                kind: 'carpool' as PollKind,
                icon: <Car className="h-5 w-5 text-amber-300" />,
                title: 'Auto',
                subtitle: upcomingStarted ? 'Scaduto a inizio partita' : upcomingMatch ? 'Richiedi passaggio' : 'Serve la partita',
              },
            ]
          ).map((action) => {
            const existing = canonical.byKind[action.kind];
            const isOpen = existing?.status === 'open';
            const selected = selectedPollKind === action.kind;
            return (
              <button
                key={action.kind}
                type="button"
                aria-expanded={selected}
                aria-pressed={selected}
                aria-controls="poll-accordion-panel"
                onClick={() => togglePollKind(action.kind)}
                className={`liquid-glass flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[22px] px-2 py-3 text-center text-white transition active:scale-[0.98] ${
                  selected
                    ? 'border-emerald-300/60 bg-emerald-400/15 ring-1 ring-emerald-300/50'
                    : 'border-white/10'
                }`}
              >
                {action.icon}
                <span className="text-xs font-extrabold leading-tight">{action.title}</span>
                <span className="text-[10px] font-semibold leading-tight text-slate-400">
                  {existing && isOpen
                    ? selected
                      ? 'Aperto · Tocca per chiudere'
                      : 'Aperto'
                    : existing
                      ? 'Chiuso'
                      : action.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!isTestAccountUser && selectedPollKind === 'schedule' && !upcomingMatch && (!canonical.byKind.schedule || recreatingKind === 'schedule') && (
        <div id="poll-accordion-panel" className="liquid-glass rounded-[28px] p-4">
          <label className="block text-[12px] font-semibold text-slate-300" htmlFor="poll-question">
            Domanda
          </label>
          <input
            id="poll-question"
            value={question}
            maxLength={120}
            onChange={(event) => setQuestion(event.target.value)}
            className="liquid-input mt-1 w-full rounded-2xl px-3 py-2.5 text-xs text-white"
          />
          <div className="mt-3 space-y-2.5">
            {options.map((option, index) => (
              <div key={index} className="rounded-2xl border border-white/10 bg-black/25 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Opzione {index + 1}
                  </span>
                  {options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Rimuovi opzione ${index + 1}`}
                      onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    required
                    aria-label={`Data opzione ${index + 1}`}
                    value={option.isoDate}
                    onChange={(event) => updateOption(index, { isoDate: event.target.value })}
                    className="liquid-input liquid-date-time min-w-0 rounded-xl px-2.5 py-2 text-white"
                  />
                  <input
                    type="time"
                    required
                    aria-label={`Orario opzione ${index + 1}`}
                    value={option.time}
                    onChange={(event) => updateOption(index, { time: event.target.value })}
                    className="liquid-input liquid-date-time min-w-0 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
                <input
                  type="text"
                  aria-label={`Luogo opzione ${index + 1}`}
                  value={option.location}
                  maxLength={120}
                  placeholder="Luogo (opzionale)"
                  onChange={(event) => updateOption(index, { location: event.target.value })}
                  className="liquid-input mt-2 w-full rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
                />
                <LocationChips value={option.location} onSelect={(location) => updateOption(index, { location })} />
              </div>
            ))}
          </div>
          {options.length < MAX_POLL_OPTIONS && (
            <button
              type="button"
              onClick={() => setOptions((current) => [...current, emptyOption()])}
              className="mt-3 w-full rounded-2xl border border-dashed border-emerald-300/30 bg-emerald-400/10 py-2.5 text-xs font-bold text-emerald-200"
            >
              + Aggiungi opzione ({options.length}/{MAX_POLL_OPTIONS})
            </button>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setRecreatingKind(null); setSelectedPollKind(null); }}
              className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={pollSaving}
              onClick={() => void submit()}
              className="liquid-btn-emerald rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {pollSaving ? 'Pubblicazione…' : 'Pubblica sondaggio'}
            </button>
          </div>
        </div>
      )}

      {selectedPollKind && (isTestAccountUser || !(selectedPollKind === 'schedule' && !upcomingMatch && (!canonical.byKind.schedule || recreatingKind === 'schedule'))) && (
        <div id="poll-accordion-panel" className="space-y-3">
          {(() => {
            const existing = canonical.byKind[selectedPollKind];
            const recreating = recreatingKind === selectedPollKind;
            if (selectedPollKind === 'schedule' && upcomingMatch) {
              return (
                <div className="liquid-glass rounded-[28px] p-4">
                  <h5 className="text-sm font-bold text-white">Giorno/orario chiuso</h5>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                    La prossima partita è già fissata: il sondaggio giorno/orario è separato e si riapre solo quando non ci sarà una partita in programma. Per questa partita usa Doccia e Auto.
                  </p>
                </div>
              );
            }
            if (existing && !recreating) {
              return (
                <>
                  <PollCard poll={existing} />
                  {!isTestAccountUser && existing.status !== 'open' && !upcomingStarted && (
                    <button
                      type="button"
                      disabled={pollSaving}
                      onClick={() => setRecreatingKind(selectedPollKind)}
                      className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Ricrea sondaggio
                    </button>
                  )}
                </>
              );
            }
            if (selectedPollKind === 'schedule') {
              return isTestAccountUser ? (
                <div className="liquid-glass rounded-[28px] p-4">
                  <h5 className="text-sm font-bold text-white">Sondaggio giorno/orario</h5>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                    Account test in sola lettura: puoi vedere il sondaggio quando
                    verrà creato, ma non crearne uno.
                  </p>
                </div>
              ) : null;
            }
            const needsMatch = !upcomingMatch || upcomingStarted;
            return (
              <div className="liquid-glass rounded-[28px] p-4">
                <h5 className="text-sm font-bold text-white">
                  {selectedPollKind === 'yesNo' ? 'Doccia spogliatoio Sì/No' : 'Chi viene in auto?'}
                </h5>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                  {upcomingStarted
                    ? 'Partita iniziata: doccia e auto sono scaduti al calcio d’inizio e non si possono ricreare per questa partita.'
                    : needsMatch
                      ? 'Serve prima la prossima partita: questo sondaggio si riferisce a quella.'
                    : selectedPollKind === 'yesNo'
                      ? `Sondaggio Sì/No per la partita di ${upcomingMatch.dateLabel.toLowerCase()} alle ${upcomingMatch.time} a ${upcomingMatch.location}.`
                      : `Passaggi per la partita di ${upcomingMatch.dateLabel.toLowerCase()} alle ${upcomingMatch.time} a ${upcomingMatch.location}: chi prende l’auto si segnala, gli altri richiedono un passaggio.`}
                </p>
                <button
                  type="button"
                  disabled={isTestAccountUser || pollSaving || needsMatch}
                  onClick={() =>
                    void (selectedPollKind === 'yesNo' ? createShowerPoll() : createCarpoolPoll())
                  }
                  className="liquid-btn-emerald mt-3 w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {isTestAccountUser
                    ? 'Account test: sola lettura'
                    : pollSaving
                      ? 'Pubblicazione…'
                      : selectedPollKind === 'yesNo'
                        ? 'Crea sondaggio doccia'
                        : 'Crea sondaggio auto'}
                </button>
              </div>
            );
          })()}
        </div>
      )}
      {isAdmin && canonical.duplicates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2.5">
          <p className="min-w-0 flex-1 text-[11px] font-semibold text-amber-100">
            {canonical.duplicates.length}{' '}
            {canonical.duplicates.length === 1
              ? 'sondaggio duplicato o di una vecchia partita è nascosto.'
              : 'sondaggi duplicati o di vecchie partite sono nascosti.'}
          </p>
          {confirmDeleteDuplicates ? (
            <>
              <button
                type="button"
                disabled={pollSaving}
                onClick={() =>
                  void handleDeleteDuplicatePolls(
                    canonical.duplicates.map((poll) => poll.id),
                  )
                }
                className="rounded-full bg-rose-500/25 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-100 disabled:opacity-50"
              >
                Conferma elimina
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteDuplicates(false)}
                className="rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white"
              >
                Annulla
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteDuplicates(true)}
              className="rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] font-extrabold text-white"
            >
              Elimina duplicati
            </button>
          )}
        </div>
      )}

    </section>
  );
}

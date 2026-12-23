import { Car, Check, Clock, Megaphone, Trash2, UserCheck, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  canRequestRide,
  getBroadcastOffers,
  getBroadcastRejections,
  getBroadcastRequests,
  getPassengerRequest,
  isBroadcastRideRequest,
  myBroadcastResponse,
  rideRequestStatusLabel,
  summarizeCarpool,
} from '../../domain/carpool';
import type { MatchPoll, RideRequestStatus } from '../../domain/types';

function statusClasses(status: RideRequestStatus): string {
  if (status === 'accepted') return 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200';
  if (status === 'rejected') return 'border-rose-300/40 bg-rose-500/15 text-rose-200';
  return 'border-amber-300/40 bg-amber-400/15 text-amber-200';
}

export function CarpoolCard({ poll }: { poll: MatchPoll }) {
  const {
    authUser,
    friends,
    isAdmin,
    isTestAccountUser,
    pollSaving,
    carpoolByPollId,
    handleSetCarDriver,
    handleRequestRide,
    handleCancelRideRequest,
    handleRespondRideRequest,
    handleRequestRideBroadcast,
    handleRespondRideBroadcast,
    handleChooseBroadcastDriver,
  } = useBrotherhood();
  const state = carpoolByPollId[poll.id] ?? { drivers: [], requests: [] };
  const summaries = summarizeCarpool(state.drivers, state.requests);
  const playerById = new Map(friends.map((player) => [player.id, player]));
  const myDriver = state.drivers.find((driver) => driver.uid === authUser?.uid);
  const myRequest = authUser ? getPassengerRequest(authUser.uid, state.requests) : null;
  const myBroadcast =
    myRequest && isBroadcastRideRequest(myRequest) ? myRequest : null;
  const broadcastRequests = getBroadcastRequests(state.requests);
  const open = poll.status === 'open' && !isTestAccountUser;
  const nameOf = (uid: string) => playerById.get(uid)?.name ?? 'Membro Brotherhood';

  return (
    <div className="mt-3 space-y-3">
      {!open && (
        <p className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-slate-300">
          {isTestAccountUser
            ? 'Account test in sola lettura: autisti e richieste visibili, nessuna partecipazione ai passaggi.'
            : 'Sondaggio auto chiuso/scaduto: passaggi in sola lettura.'}
        </p>
      )}
      {myRequest && !myBroadcast && (
        <div className={`rounded-2xl border p-3 ${statusClasses(myRequest.status)}`}>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              {myRequest.status === 'accepted' ? (
                <UserCheck className="h-4 w-4" />
              ) : myRequest.status === 'rejected' ? (
                <X className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              Passaggio con {nameOf(myRequest.driverUid)}: {rideRequestStatusLabel(myRequest.status)}
            </p>
            {open && (
              <button
                type="button"
                disabled={pollSaving}
                onClick={() => void handleCancelRideRequest(poll.id, myRequest.passengerUid)}
                className="shrink-0 rounded-full border border-white/20 bg-black/20 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
              >
                Annulla
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] opacity-80">
            Puoi annullare o richiedere il passaggio a un altro autista quando vuoi.
          </p>
        </div>
      )}

      {open && authUser && (
        <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3">
          <div className="flex items-start gap-3">
            <Megaphone className="mt-0.5 h-6 w-6 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white">Cerchi un passaggio?</p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                Invia la richiesta a tutti i convocati della prossima partita:
                chi può darti un passaggio si offre, poi scegli tu.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={pollSaving || Boolean(myBroadcast && myBroadcast.status === 'pending')}
            onClick={() => void handleRequestRideBroadcast(poll.id)}
            className="liquid-btn-emerald mt-3 w-full rounded-xl py-2.5 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            {myBroadcast?.status === 'pending'
              ? 'Richiesta inviata a tutti · in attesa di offerte'
              : myBroadcast?.status === 'accepted'
                ? 'Riapri richiesta passaggio a tutti'
                : 'Richiedi passaggio a tutti'}
          </button>
        </div>
      )}

      {broadcastRequests.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Richieste a tutti
          </p>
          {broadcastRequests.map((request) => {
            const offers = getBroadcastOffers(request);
            const rejections = getBroadcastRejections(request);
            const mine = request.passengerUid === authUser?.uid;
            const myResponse = authUser
              ? myBroadcastResponse(request, authUser.uid)
              : undefined;
            const passengerPlayer = playerById.get(request.passengerUid);
            return (
              <article
                key={request.passengerUid}
                className={`rounded-2xl border p-3 ${
                  mine
                    ? 'border-amber-300/40 bg-amber-400/10'
                    : 'border-white/10 bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <PlayerAvatar
                    name={nameOf(request.passengerUid)}
                    color={passengerPlayer?.color ?? 'from-amber-400 to-orange-600'}
                    avatarUrl={passengerPlayer?.avatarUrl || undefined}
                    className="h-11 w-11 text-sm shadow-md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {nameOf(request.passengerUid)}{mine ? ' (tu)' : ''} cerca un passaggio
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {request.status === 'accepted'
                        ? `Passaggio confermato con ${nameOf(request.driverUid)}`
                        : offers.length > 0
                          ? `${offers.length} ${offers.length === 1 ? 'offerta' : 'offerte'} ricevute`
                          : 'In attesa che qualcuno si offra'}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${statusClasses(request.status)}`}>
                    {request.status === 'accepted' ? 'Confermato' : 'Aperta'}
                  </span>
                </div>

                {offers.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <p className="text-[11px] font-bold text-emerald-200">
                      Si sono offerti:
                    </p>
                    {offers.map((uid) => (
                      <div
                        key={uid}
                        className="flex flex-wrap items-center gap-2 rounded-xl bg-black/20 px-2.5 py-2"
                      >
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                          {nameOf(uid)}
                          {request.driverUid === uid ? ' · scelto' : ''}
                        </span>
                        {open && mine && request.status === 'pending' && (
                          <button
                            type="button"
                            disabled={pollSaving}
                            onClick={() => void handleChooseBroadcastDriver(poll.id, uid)}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-100 disabled:opacity-40"
                          >
                            <Check className="h-3.5 w-3.5" /> Scegli {nameOf(uid)}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {rejections.length > 0 && (
                  <p className="mt-2 text-[11px] text-rose-200">
                    <strong>Non possono:</strong>{' '}
                    {rejections.map((uid) => nameOf(uid)).join(', ')}
                  </p>
                )}

                {open && authUser && !mine && request.status === 'pending' && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={pollSaving || myResponse === 'accepted'}
                      onClick={() =>
                        void handleRespondRideBroadcast(poll.id, request.passengerUid, true)
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-400/20 py-2.5 text-xs font-extrabold text-emerald-100 disabled:opacity-45"
                    >
                      <Check className="h-4 w-4" />
                      {myResponse === 'accepted' ? 'Ti sei offerto' : 'Gli do un passaggio'}
                    </button>
                    <button
                      type="button"
                      disabled={pollSaving || myResponse === 'rejected'}
                      onClick={() =>
                        void handleRespondRideBroadcast(poll.id, request.passengerUid, false)
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500/20 py-2.5 text-xs font-extrabold text-rose-100 disabled:opacity-45"
                    >
                      <X className="h-4 w-4" />
                      {myResponse === 'rejected' ? 'Hai rifiutato' : 'Non posso'}
                    </button>
                  </div>
                )}

                {open && (mine || isAdmin) && (
                  <button
                    type="button"
                    disabled={pollSaving}
                    onClick={() => void handleCancelRideRequest(poll.id, request.passengerUid)}
                    className="mt-2 text-[11px] font-bold text-rose-200 disabled:opacity-50"
                  >
                    {mine ? 'Annulla la mia richiesta a tutti' : 'Admin: annulla richiesta'}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {open && authUser && (
        <div className="flex items-center gap-3 rounded-2xl border border-cyan-300/25 bg-cyan-400/10 p-3">
          <Car className="h-6 w-6 shrink-0 text-cyan-300" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">
              {myDriver ? 'Prendi tu la macchina' : 'Prendi la macchina?'}
            </p>
            <p className="text-[11px] text-slate-300">
              {myDriver
                ? 'Gli altri possono richiederti un passaggio; accetti o rifiuti tu.'
                : 'Segnalalo e gli altri potranno richiederti un passaggio.'}
            </p>
          </div>
          <button
            type="button"
            disabled={pollSaving}
            onClick={() => void handleSetCarDriver(poll.id, authUser.uid, !myDriver)}
            className={`shrink-0 rounded-xl px-3 py-2.5 text-xs font-extrabold disabled:opacity-50 ${
              myDriver
                ? 'border border-rose-300/35 bg-rose-500/15 text-rose-100'
                : 'liquid-btn-emerald text-white'
            }`}
          >
            {myDriver ? 'Non prendo più la macchina' : 'Prendo la macchina'}
          </button>
        </div>
      )}

      {summaries.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center text-xs text-slate-300">
          Nessuno ha ancora segnalato di prendere la macchina.
        </div>
      ) : (
        summaries.map((summary) => {
          const driverPlayer = playerById.get(summary.driver.uid);
          const isMine = summary.driver.uid === authUser?.uid;
          const requestCheck = authUser
            ? canRequestRide({
                passengerUid: authUser.uid,
                driverUid: summary.driver.uid,
                drivers: state.drivers,
                requests: state.requests,
              })
            : { ok: false as const, error: '' };
          const incoming = [
            ...summary.pendingRequests,
            ...summary.acceptedRequests,
            ...summary.rejectedRequests,
          ];
          return (
            <article
              key={summary.driver.uid}
              className={`rounded-2xl border p-3 ${
                isMine ? 'border-cyan-300/40 bg-cyan-400/10' : 'border-white/10 bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center gap-3">
                <PlayerAvatar
                  name={nameOf(summary.driver.uid)}
                  color={driverPlayer?.color ?? 'from-emerald-400 to-teal-600'}
                  avatarUrl={driverPlayer?.avatarUrl || undefined}
                  className="h-11 w-11 text-sm shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">
                    {nameOf(summary.driver.uid)}{isMine ? ' (tu)' : ''}
                  </p>
                  <p className="text-[11px] text-slate-300">Prende la macchina</p>
                </div>
                <span className="shrink-0 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-1 text-[11px] font-extrabold text-cyan-100">
                  <Car className="mr-1 inline h-3.5 w-3.5" /> Autista
                </span>
              </div>

              {summary.acceptedRequests.length > 0 && (
                <p className="mt-2 text-[11px] text-emerald-200">
                  <strong>Passaggi accettati:</strong>{' '}
                  {summary.acceptedRequests.map((request) => nameOf(request.passengerUid)).join(', ')}
                </p>
              )}
              {summary.pendingRequests.length > 0 && (
                <p className="mt-1 text-[11px] text-amber-200">
                  <strong>In attesa:</strong>{' '}
                  {summary.pendingRequests.map((request) => nameOf(request.passengerUid)).join(', ')}
                </p>
              )}

              {open && authUser && !isMine && (
                <button
                  type="button"
                  disabled={pollSaving || !requestCheck.ok}
                  title={!requestCheck.ok ? requestCheck.error : undefined}
                  onClick={() => void handleRequestRide(poll.id, summary.driver.uid)}
                  className="liquid-btn-emerald mt-3 w-full rounded-xl py-2.5 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {myRequest?.driverUid === summary.driver.uid
                    ? `Richiesta ${rideRequestStatusLabel(myRequest.status).toLowerCase()}`
                    : myRequest
                      ? `Cambia autista: richiedi a ${nameOf(summary.driver.uid)}`
                      : `Richiedi passaggio a ${nameOf(summary.driver.uid)}`}
                </button>
              )}

              {(isMine || isAdmin) && incoming.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Richieste di passaggio
                  </p>
                  {incoming.map((request) => (
                    <div
                      key={request.passengerUid}
                      className="flex flex-wrap items-center gap-2 rounded-xl bg-black/20 px-2.5 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                        {nameOf(request.passengerUid)}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${statusClasses(request.status)}`}>
                        {rideRequestStatusLabel(request.status)}
                      </span>
                      {open && !isBroadcastRideRequest(request) && request.status !== 'accepted' && (
                        <button
                          type="button"
                          disabled={pollSaving}
                          onClick={() => void handleRespondRideRequest(poll.id, request.passengerUid, true)}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-100 disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" /> Accetta
                        </button>
                      )}
                      {open && !isBroadcastRideRequest(request) && request.status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={pollSaving}
                          onClick={() => void handleRespondRideRequest(poll.id, request.passengerUid, false)}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-100 disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" /> Rifiuta
                        </button>
                      )}
                      {isAdmin && request.passengerUid !== authUser?.uid && (
                        <button
                          type="button"
                          aria-label={`Annulla richiesta di ${nameOf(request.passengerUid)}`}
                          disabled={pollSaving}
                          onClick={() => void handleCancelRideRequest(poll.id, request.passengerUid)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isAdmin && !isMine && open && (
                <button
                  type="button"
                  disabled={pollSaving}
                  onClick={() => void handleSetCarDriver(poll.id, summary.driver.uid, false)}
                  className="mt-2 text-[11px] font-bold text-rose-200 disabled:opacity-50"
                >
                  Admin: rimuovi disponibilità auto
                </button>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}

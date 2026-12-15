import type { CarDriver, RideBroadcastResponse, RideRequest, RideRequestStatus } from './types.js';

/**
 * Passaggi in auto per la prossima partita.
 * Nessun numero di posti: un membro si dichiara autista, gli altri gli
 * richiedono un passaggio e lui accetta o rifiuta. Passeggero e autista
 * possono modificare la scelta finché il sondaggio è aperto.
 */

export interface CarDriverSummary {
  driver: CarDriver;
  acceptedRequests: RideRequest[];
  pendingRequests: RideRequest[];
  rejectedRequests: RideRequest[];
}

export function summarizeCarDriver(
  driver: CarDriver,
  requests: readonly RideRequest[],
): CarDriverSummary {
  const own = requests.filter((request) => request.driverUid === driver.uid);
  return {
    driver,
    acceptedRequests: own.filter((request) => request.status === 'accepted'),
    pendingRequests: own.filter((request) => request.status === 'pending'),
    rejectedRequests: own.filter((request) => request.status === 'rejected'),
  };
}

export function summarizeCarpool(
  drivers: readonly CarDriver[],
  requests: readonly RideRequest[],
): CarDriverSummary[] {
  return [...drivers]
    .sort((a, b) => a.uid.localeCompare(b.uid))
    .map((driver) => summarizeCarDriver(driver, requests));
}

export function getPassengerRequest(
  passengerUid: string,
  requests: readonly RideRequest[],
): RideRequest | null {
  return requests.find((request) => request.passengerUid === passengerUid) ?? null;
}

export function canRequestRide({
  passengerUid,
  driverUid,
  drivers,
  requests,
}: {
  passengerUid: string;
  driverUid: string;
  drivers: readonly CarDriver[];
  requests: readonly RideRequest[];
}): { ok: true } | { ok: false; error: string } {
  if (passengerUid === driverUid) {
    return { ok: false, error: 'Non puoi richiedere un passaggio a te stesso.' };
  }
  if (!drivers.some((driver) => driver.uid === driverUid)) {
    return { ok: false, error: 'Questo giocatore non prende più la macchina.' };
  }
  const existing = getPassengerRequest(passengerUid, requests);
  if (existing?.driverUid === driverUid && existing.status === 'pending') {
    return { ok: false, error: 'Richiesta già inviata a questo autista.' };
  }
  if (existing?.driverUid === driverUid && existing.status === 'accepted') {
    return { ok: false, error: 'Questo autista ti ha già accettato.' };
  }
  // Cambiare autista è sempre possibile: la nuova richiesta torna in attesa.
  return { ok: true };
}

export function canRespondRideRequest(
  driverUid: string,
  passengerUid: string,
  requests: readonly RideRequest[],
): boolean {
  const request = getPassengerRequest(passengerUid, requests);
  return Boolean(request && request.driverUid === driverUid);
}

export function rideRequestStatusLabel(status: RideRequestStatus): string {
  if (status === 'accepted') return 'Accettato';
  if (status === 'rejected') return 'Rifiutato';
  return 'In attesa';
}


export function isBroadcastRideRequest(request: RideRequest): boolean {
  return request.mode === 'broadcast';
}

export function getBroadcastRequests(requests: readonly RideRequest[]): RideRequest[] {
  return requests.filter(isBroadcastRideRequest);
}

/** Chi si è offerto di dare il passaggio alla richiesta broadcast. */
export function getBroadcastOffers(request: RideRequest): string[] {
  return Object.entries(request.responses ?? {})
    .filter(([, response]) => response === 'accepted')
    .map(([uid]) => uid)
    .sort();
}

export function getBroadcastRejections(request: RideRequest): string[] {
  return Object.entries(request.responses ?? {})
    .filter(([, response]) => response === 'rejected')
    .map(([uid]) => uid)
    .sort();
}

export function myBroadcastResponse(
  request: RideRequest,
  uid: string,
): RideBroadcastResponse | undefined {
  return request.responses?.[uid];
}

/** Risponde alla broadcast chiunque tranne il passeggero, finché è aperta. */
export function canRespondToBroadcast(
  request: RideRequest,
  responderUid: string,
): boolean {
  return (
    isBroadcastRideRequest(request) &&
    request.status === 'pending' &&
    responderUid !== request.passengerUid
  );
}

/** Il passeggero sceglie solo tra chi si è offerto (accepted). */
export function canChooseBroadcastDriver(
  request: RideRequest,
  driverUid: string,
): boolean {
  return (
    isBroadcastRideRequest(request) &&
    request.status === 'pending' &&
    getBroadcastOffers(request).includes(driverUid)
  );
}

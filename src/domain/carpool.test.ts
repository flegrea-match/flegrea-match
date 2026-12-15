import { describe, expect, it } from 'vitest';
import {
  canChooseBroadcastDriver,
  canRequestRide,
  canRespondRideRequest,
  canRespondToBroadcast,
  getBroadcastOffers,
  getBroadcastRejections,
  rideRequestStatusLabel,
  summarizeCarDriver,
} from './carpool';
import type { CarDriver, RideRequest } from './types';

const driver: CarDriver = { uid: 'driver' };
const request = (
  passengerUid: string,
  status: RideRequest['status'],
  driverUid = 'driver',
): RideRequest => ({ passengerUid, driverUid, status, version: 1 });

describe('passaggi in auto senza numero posti', () => {
  it('raggruppa richieste per stato', () => {
    const summary = summarizeCarDriver(driver, [
      request('a', 'accepted'),
      request('b', 'pending'),
      request('c', 'rejected'),
      request('d', 'accepted', 'altro'),
    ]);
    expect(summary.acceptedRequests.map((item) => item.passengerUid)).toEqual(['a']);
    expect(summary.pendingRequests.map((item) => item.passengerUid)).toEqual(['b']);
    expect(summary.rejectedRequests.map((item) => item.passengerUid)).toEqual(['c']);
  });

  it('passeggero può cambiare autista anche se già accettato', () => {
    expect(
      canRequestRide({
        passengerUid: 'a',
        driverUid: 'altro',
        drivers: [driver, { uid: 'altro' }],
        requests: [request('a', 'accepted')],
      }),
    ).toEqual({ ok: true });
  });

  it('blocca solo sé stesso, autista non disponibile e duplicati identici', () => {
    expect(canRequestRide({ passengerUid: 'driver', driverUid: 'driver', drivers: [driver], requests: [] }).ok).toBe(false);
    expect(canRequestRide({ passengerUid: 'a', driverUid: 'altro', drivers: [driver], requests: [] }).ok).toBe(false);
    expect(canRequestRide({ passengerUid: 'a', driverUid: 'driver', drivers: [driver], requests: [request('a', 'pending')] }).ok).toBe(false);
    expect(canRequestRide({ passengerUid: 'a', driverUid: 'driver', drivers: [driver], requests: [request('a', 'accepted')] }).ok).toBe(false);
    // Dopo un rifiuto può riprovare con lo stesso autista.
    expect(canRequestRide({ passengerUid: 'a', driverUid: 'driver', drivers: [driver], requests: [request('a', 'rejected')] })).toEqual({ ok: true });
  });

  it('autista può cambiare risposta in entrambe le direzioni', () => {
    expect(canRespondRideRequest('driver', 'a', [request('a', 'accepted')])).toBe(true);
    expect(canRespondRideRequest('driver', 'a', [request('a', 'rejected')])).toBe(true);
    expect(canRespondRideRequest('altro', 'a', [request('a', 'pending')])).toBe(false);
  });

  it('etichette stati visibili', () => {
    expect(rideRequestStatusLabel('pending')).toBe('In attesa');
    expect(rideRequestStatusLabel('accepted')).toBe('Accettato');
    expect(rideRequestStatusLabel('rejected')).toBe('Rifiutato');
  });
});


describe('richiesta passaggio a tutti (broadcast)', () => {
  const broadcast: RideRequest = {
    passengerUid: 'luca',
    driverUid: '',
    status: 'pending',
    mode: 'broadcast',
    responses: { andrea: 'accepted', matteo: 'rejected', domenico: 'accepted' },
    version: 3,
  };

  it('offerte e rifiuti separati e ordinati', () => {
    expect(getBroadcastOffers(broadcast)).toEqual(['andrea', 'domenico']);
    expect(getBroadcastRejections(broadcast)).toEqual(['matteo']);
  });

  it('rispondono tutti tranne il passeggero, solo finché è aperta', () => {
    expect(canRespondToBroadcast(broadcast, 'andrea')).toBe(true);
    expect(canRespondToBroadcast(broadcast, 'luca')).toBe(false);
    expect(canRespondToBroadcast({ ...broadcast, status: 'accepted', driverUid: 'andrea' }, 'matteo')).toBe(false);
  });

  it('il passeggero sceglie solo chi si è offerto', () => {
    expect(canChooseBroadcastDriver(broadcast, 'andrea')).toBe(true);
    expect(canChooseBroadcastDriver(broadcast, 'matteo')).toBe(false);
    expect(canChooseBroadcastDriver(broadcast, 'sconosciuto')).toBe(false);
  });
});

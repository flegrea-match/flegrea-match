import { constants, generateKeyPairSync, publicEncrypt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptPushSubscriptionCiphertext } from './subscriptionDecryption.js';
import { encryptPushSubscriptionJson } from './subscriptionEncryption.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const encodedPublicKeyJwk = Buffer.from(
  JSON.stringify(publicKey.export({ format: 'jwk' })),
  'utf8',
).toString('base64url');

// Subscription realistica: il JSON supera i 190 byte che RSA-OAEP
// 2048/SHA-256 può cifrare direttamente (causa del bug attivazione).
const subscriptionJson = JSON.stringify({
  endpoint:
    'https://web.push.apple.com/QH7exampleEndpointTokenThatKeepsGoing1234567890abcdefABCDEF',
  expirationTime: null,
  keys: {
    p256dh:
      'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
  },
});

describe('cifratura subscription push', () => {
  it('il JSON di prova supera davvero il limite RSA-OAEP di 190 byte', () => {
    expect(Buffer.byteLength(subscriptionJson, 'utf8')).toBeGreaterThan(190);
  });

  it('cifra in formato v2 ibrido e il server decifra lo stesso JSON', async () => {
    const ciphertext = await encryptPushSubscriptionJson(
      subscriptionJson,
      encodedPublicKeyJwk,
    );
    expect(ciphertext).toMatch(/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    // Limite imposto da firestore.rules su pushSubscriptions.ciphertext.
    expect(ciphertext.length).toBeGreaterThanOrEqual(100);
    expect(ciphertext.length).toBeLessThanOrEqual(4096);
    expect(decryptPushSubscriptionCiphertext(ciphertext, privateKeyPem)).toBe(
      subscriptionJson,
    );
  });

  it('usa IV e chiave casuali: due cifrature dello stesso JSON differiscono', async () => {
    const first = await encryptPushSubscriptionJson(subscriptionJson, encodedPublicKeyJwk);
    const second = await encryptPushSubscriptionJson(subscriptionJson, encodedPublicKeyJwk);
    expect(first).not.toBe(second);
    expect(decryptPushSubscriptionCiphertext(second, privateKeyPem)).toBe(subscriptionJson);
  });

  it('rifiuta un ciphertext v2 manomesso (tag GCM)', async () => {
    const ciphertext = await encryptPushSubscriptionJson(
      subscriptionJson,
      encodedPublicKeyJwk,
    );
    const parts = ciphertext.split('.');
    const data = Buffer.from(parts[3], 'base64url');
    data[0] ^= 0xff;
    parts[3] = data.toString('base64url');
    expect(() =>
      decryptPushSubscriptionCiphertext(parts.join('.'), privateKeyPem),
    ).toThrow();
  });

  it('continua a decifrare il formato legacy RSA-OAEP senza prefisso', () => {
    const legacyJson = JSON.stringify({ endpoint: 'https://example.com/push' });
    const legacyCiphertext = publicEncrypt(
      {
        key: publicKey,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(legacyJson, 'utf8'),
    ).toString('base64url');
    expect(decryptPushSubscriptionCiphertext(legacyCiphertext, privateKeyPem)).toBe(
      legacyJson,
    );
  });
});

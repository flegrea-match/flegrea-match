/**
 * Cifratura ibrida della PushSubscription (formato v2).
 *
 * RSA-OAEP con chiave da 2048 bit e SHA-256 può cifrare al massimo
 * 190 byte: il JSON completo della subscription (endpoint + chiavi)
 * supera quel limite. Perciò il JSON viene cifrato con una chiave
 * AES-GCM-256 casuale e RSA-OAEP cifra soltanto i 32 byte della
 * chiave AES.
 *
 * Formato salvato in Firestore:
 *   v2.<chiave AES cifrata RSA>.<IV>.<ciphertext AES-GCM+tag>
 * con ogni parte in base64url senza padding.
 */

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function encryptPushSubscriptionJson(
  plaintext: string,
  encodedPublicKeyJwk: string,
): Promise<string> {
  const jwk = JSON.parse(
    new TextDecoder().decode(base64UrlToBytes(encodedPublicKeyJwk)),
  ) as JsonWebKey;
  const rsaPublicKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );

  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    aesKey,
    new TextEncoder().encode(plaintext),
  );
  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);
  const wrappedKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    rsaPublicKey,
    rawAesKey,
  );

  return [
    'v2',
    bytesToBase64Url(new Uint8Array(wrappedKey)),
    bytesToBase64Url(iv),
    bytesToBase64Url(new Uint8Array(ciphertext)),
  ].join('.');
}

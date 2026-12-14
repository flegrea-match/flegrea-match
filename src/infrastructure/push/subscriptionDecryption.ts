import { constants, createDecipheriv, privateDecrypt } from 'node:crypto';

/**
 * Decifratura server-side della PushSubscription.
 *
 * Formato corrente v2 (cifratura ibrida):
 *   v2.<chiave AES cifrata RSA-OAEP>.<IV>.<ciphertext AES-GCM+tag>
 * parti in base64url senza padding; il tag GCM da 16 byte è in coda
 * al ciphertext, come prodotto da WebCrypto.
 *
 * Le subscription salvate prima del formato v2 (intero JSON cifrato
 * direttamente con RSA-OAEP, senza prefisso) restano leggibili.
 */

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const GCM_TAG_LENGTH = 16;
const AES_KEY_LENGTH = 32;
const IV_LENGTH = 12;

function decodeBase64UrlPart(value: string): Buffer {
  if (!BASE64URL_PATTERN.test(value)) {
    throw new Error('ciphertext subscription non valido');
  }
  return Buffer.from(value, 'base64url');
}

function rsaOaepDecrypt(privateKeyPem: string, ciphertext: Buffer): Buffer {
  return privateDecrypt(
    {
      key: privateKeyPem,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    ciphertext,
  );
}

export function decryptPushSubscriptionCiphertext(
  ciphertext: string,
  privateKeyPem: string,
): string {
  if (!ciphertext.startsWith('v2.')) {
    // Formato legacy: JSON cifrato direttamente con RSA-OAEP.
    return rsaOaepDecrypt(privateKeyPem, decodeBase64UrlPart(ciphertext)).toString('utf8');
  }

  const parts = ciphertext.split('.');
  if (parts.length !== 4) {
    throw new Error('ciphertext subscription non valido');
  }
  const wrappedKey = decodeBase64UrlPart(parts[1]);
  const iv = decodeBase64UrlPart(parts[2]);
  const encrypted = decodeBase64UrlPart(parts[3]);
  if (iv.length !== IV_LENGTH || encrypted.length <= GCM_TAG_LENGTH) {
    throw new Error('ciphertext subscription non valido');
  }

  const aesKey = rsaOaepDecrypt(privateKeyPem, wrappedKey);
  if (aesKey.length !== AES_KEY_LENGTH) {
    throw new Error('ciphertext subscription non valido');
  }

  const authTag = encrypted.subarray(encrypted.length - GCM_TAG_LENGTH);
  const data = encrypted.subarray(0, encrypted.length - GCM_TAG_LENGTH);
  const decipher = createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

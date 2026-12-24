/**
 * Client-side salted PBKDF2-SHA256 PIN hashing using the Web Crypto API.
 * Used on the Firebase Spark (Free) plan where Cloud Functions are unavailable.
 * Plaintext PINs are never persisted to Firestore or localStorage.
 */

const ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin.trim());
}

export async function hashPin(
  pin: string,
  saltHex?: string
): Promise<{ hash: string; salt: string; algorithm: 'pbkdf2-sha256' }> {
  const saltBytes = saltHex
    ? hexToBytes(saltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltCopy = new Uint8Array(saltBytes);

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: ITERATIONS,
      hash: 'SHA-256'
    },
    baseKey,
    KEY_LENGTH_BITS
  );

  return {
    hash: bytesToHex(new Uint8Array(derived)),
    salt: bytesToHex(saltCopy),
    algorithm: 'pbkdf2-sha256'
  };
}

export async function verifyPin(
  pin: string,
  saltHex: string,
  storedHashHex: string
): Promise<boolean> {
  if (!pin || !saltHex || !storedHashHex) return false;
  const { hash } = await hashPin(pin, saltHex);
  return constantTimeEqualHex(hash, storedHashHex);
}

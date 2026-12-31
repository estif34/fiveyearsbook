export const PBKDF2_ITERATIONS = 310_000;

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface CipherMeta {
  algorithm: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA-256';
  iterations: number;
  saltB64: string;
  ivB64: string;
}

export async function encryptBytes(
  plaintext: Uint8Array,
  password: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<{ data: Uint8Array; cipher: CipherMeta }> {
  if (!password || password.length < 4) {
    throw new Error('Please choose a backup password of at least 4 characters (8+ recommended).');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    key,
    plaintext as Uint8Array<ArrayBuffer>,
  );
  const cipher: CipherMeta = {
    algorithm: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA-256',
    iterations,
    saltB64: toBase64(salt),
    ivB64: toBase64(iv),
  };
  return { data: new Uint8Array(encrypted), cipher };
}

export async function decryptBytes(data: Uint8Array, password: string, cipher: CipherMeta): Promise<Uint8Array> {
  if (!password) {
    throw new Error('This backup is password-protected. Please enter its password.');
  }
  try {
    const key = await deriveKey(password, fromBase64(cipher.saltB64), cipher.iterations);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(cipher.ivB64) as Uint8Array<ArrayBuffer> },
      key,
      data as Uint8Array<ArrayBuffer>,
    );
    return new Uint8Array(decrypted);
  } catch {
    throw new Error('Incorrect password or damaged encrypted backup.');
  }
}

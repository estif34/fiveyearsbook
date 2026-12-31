import { fromBase64, toBase64 } from './crypto';
import type { VaultConfig } from './types';

/**
 * Encrypted Vault at rest:
 * - SQLite database bytes are AES-256-GCM encrypted before being written to IndexedDB.
 * - IndexedDB holds a binary envelope:
 *     [ 5-byte magic "FYBV1" ][ 16-byte salt ][ 12-byte random IV ][ ciphertext + GCM tag ]
 * - Key is derived once per unlocked session via PBKDF2-SHA-256 (non-extractable CryptoKey),
 *   and a FRESH 12-byte random IV is used on every encryption (AES-GCM nonce uniqueness).
 * - Decryption success itself proves passphrase correctness (GCM authentication tag) — no
 *   password verifier hash needs to be stored for vault mode.
 *
 * Quick PIN mode (optional lightweight alternative):
 * - Hides UI behind a PIN screen using a PBKDF2 hash stored locally; data on disk is not encrypted.
 */

export const VAULT_MAGIC = new Uint8Array([0x46, 0x59, 0x42, 0x56, 0x31]); // "FYBV1"
export const VAULT_MAGIC_LEN = VAULT_MAGIC.length;
export const SALT_LEN = 16;
export const IV_LEN = 12;
export const VAULT_ITERATIONS = 310_000;
export const PIN_ITERATIONS = 150_000;
export const VAULT_CONFIG_KEY = 'fyb.vault.config.v1';

export function isVaultBlob(bytes: Uint8Array | null | undefined): boolean {
  if (!bytes || bytes.byteLength < VAULT_MAGIC_LEN + SALT_LEN + IV_LEN + 16) return false;
  for (let i = 0; i < VAULT_MAGIC_LEN; i++) {
    if (bytes[i] !== VAULT_MAGIC[i]) return false;
  }
  return true;
}

export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(SALT_LEN));
}

export async function deriveVaultKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number = VAULT_ITERATIONS,
): Promise<CryptoKey> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable session key
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBlobWithKey(
  plaintext: Uint8Array,
  key: CryptoKey,
  salt: Uint8Array,
): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    key,
    plaintext as Uint8Array<ArrayBuffer>,
  );
  const out = new Uint8Array(VAULT_MAGIC_LEN + SALT_LEN + IV_LEN + encrypted.byteLength);
  out.set(VAULT_MAGIC, 0);
  out.set(salt.subarray(0, SALT_LEN), VAULT_MAGIC_LEN);
  out.set(iv, VAULT_MAGIC_LEN + SALT_LEN);
  out.set(new Uint8Array(encrypted), VAULT_MAGIC_LEN + SALT_LEN + IV_LEN);
  return out;
}

/** Throws if wrong key (GCM tag mismatch) or tampered ciphertext. */
export async function decryptBlobWithKey(envelope: Uint8Array, key: CryptoKey): Promise<Uint8Array> {
  if (!isVaultBlob(envelope)) {
    throw new Error('Data is not a Fiveyearsbook encrypted vault envelope.');
  }
  const saltStart = VAULT_MAGIC_LEN;
  const ivStart = saltStart + SALT_LEN;
  const ctStart = ivStart + IV_LEN;
  const iv = envelope.slice(ivStart, ivStart + IV_LEN);
  const ciphertext = envelope.slice(ctStart);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    key,
    ciphertext as Uint8Array<ArrayBuffer>,
  );
  return new Uint8Array(decrypted);
}

export async function hashPin(pin: string, salt: Uint8Array, iterations: number = PIN_ITERATIONS): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as Uint8Array<ArrayBuffer>, iterations, hash: 'SHA-256' },
    baseKey,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

export async function verifyPin(
  pin: string,
  saltB64: string,
  expectedHashB64: string,
  iterations: number = PIN_ITERATIONS,
): Promise<boolean> {
  try {
    if (!pin || !saltB64 || !expectedHashB64) return false;
    const actual = await hashPin(pin, fromBase64(saltB64), iterations);
    const a = fromBase64(actual);
    const b = fromBase64(expectedHashB64);
    if (a.byteLength !== b.byteLength) return false;
    let diff = 0;
    for (let i = 0; i < a.byteLength; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  } catch {
    return false;
  }
}

const DEFAULT_OFF_CONFIG: VaultConfig = {
  mode: 'off',
  autoLockMinutes: 0,
  updatedAt: '',
};

export function readVaultConfig(): VaultConfig {
  try {
    const raw = localStorage.getItem(VAULT_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_OFF_CONFIG, updatedAt: new Date().toISOString() };
    const parsed = JSON.parse(raw) as Partial<VaultConfig>;
    const mode: VaultConfig['mode'] =
      parsed.mode === 'pin' || parsed.mode === 'vault' ? parsed.mode : 'off';
    const autoLockMinutes =
      typeof parsed.autoLockMinutes === 'number' && Number.isFinite(parsed.autoLockMinutes)
        ? Math.min(120, Math.max(0, parsed.autoLockMinutes))
        : 0;
    if (mode === 'vault' && !parsed.saltB64) {
      // Keep vault mode rather than silently downgrading to unencrypted mode.
      return { mode: 'vault', autoLockMinutes, saltB64: parsed.saltB64, iterations: parsed.iterations || VAULT_ITERATIONS, updatedAt: parsed.updatedAt || '' };
    }
    return {
      mode,
      autoLockMinutes: mode === 'off' ? 0 : autoLockMinutes,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      saltB64: parsed.saltB64,
      iterations: parsed.iterations,
      pinSaltB64: parsed.pinSaltB64,
      pinHashB64: parsed.pinHashB64,
      pinIterations: parsed.pinIterations,
    };
  } catch {
    return { ...DEFAULT_OFF_CONFIG };
  }
}

export function writeVaultConfig(config: VaultConfig): void {
  localStorage.setItem(VAULT_CONFIG_KEY, JSON.stringify(config));
}

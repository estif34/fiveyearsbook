import { describe, it, expect } from 'vitest';
import { toBase64 } from '../src/lib/crypto';
import {
  SALT_LEN,
  VAULT_MAGIC,
  VAULT_MAGIC_LEN,
  decryptBlobWithKey,
  deriveVaultKey,
  encryptBlobWithKey,
  generateSalt,
  hashPin,
  isVaultBlob,
  verifyPin,
} from '../src/lib/vault';

describe('Encrypted Vault envelope & AES-GCM', () => {
  it('round-trips plaintext through encrypted envelope and embeds its salt', async () => {
    const salt = generateSalt();
    const key = await deriveVaultKey('correct horse battery staple', salt);
    const plain = new TextEncoder().encode('SQLite format 3 secret journal contents '.repeat(50));
    const envelope = await encryptBlobWithKey(plain, key, salt);

    expect(isVaultBlob(envelope)).toBe(true);
    expect(new TextDecoder('latin1').decode(envelope)).not.toContain('secret journal contents');
    expect(Array.from(envelope.slice(VAULT_MAGIC_LEN, VAULT_MAGIC_LEN + SALT_LEN))).toEqual(Array.from(salt));

    const decrypted = await decryptBlobWithKey(envelope, key);
    expect(decrypted).toEqual(plain);
  });

  it('uses a FRESH random IV on every encryption even with the same key & salt', async () => {
    const salt = generateSalt();
    const key = await deriveVaultKey('same-passphrase', salt);
    const plain = new TextEncoder().encode('identical plaintext');
    const e1 = await encryptBlobWithKey(plain, key, salt);
    const e2 = await encryptBlobWithKey(plain, key, salt);

    expect(e1).not.toEqual(e2); // ciphertext differs
    const iv1 = e1.slice(VAULT_MAGIC_LEN + SALT_LEN, VAULT_MAGIC_LEN + SALT_LEN + 12);
    const iv2 = e2.slice(VAULT_MAGIC_LEN + SALT_LEN, VAULT_MAGIC_LEN + SALT_LEN + 12);
    expect(Array.from(iv1)).not.toEqual(Array.from(iv2));
    expect(await decryptBlobWithKey(e1, key)).toEqual(plain);
    expect(await decryptBlobWithKey(e2, key)).toEqual(plain);
  });

  it('rejects wrong passphrases and tampered ciphertext via GCM authentication', async () => {
    const salt = generateSalt();
    const key = await deriveVaultKey('right-passphrase', salt);
    const envelope = await encryptBlobWithKey(new TextEncoder().encode('private data'), key, salt);

    const wrongKey = await deriveVaultKey('wrong-passphrase', salt);
    await expect(decryptBlobWithKey(envelope, wrongKey)).rejects.toThrow();

    const tampered = new Uint8Array(envelope);
    tampered[tampered.length - 1] ^= 0x01;
    await expect(decryptBlobWithKey(tampered, key)).rejects.toThrow();

    // Plain SQLite bytes are never mistaken for vault blobs.
    const sqliteHeader = new TextEncoder().encode('SQLite format 3\0' + '0'.repeat(100));
    expect(isVaultBlob(sqliteHeader)).toBe(false);
    expect(Array.from(VAULT_MAGIC).map((b) => String.fromCharCode(b)).join('')).toBe('FYBV1');
  });
});

describe('PIN lock hashing', () => {
  it('verifies correct PIN and rejects wrong PIN, salted per PIN', async () => {
    const saltA = generateSalt();
    const saltB = generateSalt();
    const hA = await hashPin('4821', saltA);
    const hB = await hashPin('4821', saltB);
    expect(hA).not.toBe(hB); // random salt produces distinct hashes

    expect(await verifyPin('4821', toBase64(saltA), hA, 50_000)).toBe(false); // iteration mismatch -> false
    const hA50k = await hashPin('4821', saltA, 50_000);
    expect(await verifyPin('4821', toBase64(saltA), hA50k, 50_000)).toBe(true);
    expect(await verifyPin('4822', toBase64(saltA), hA50k, 50_000)).toBe(false);
    expect(await verifyPin('', toBase64(saltA), hA50k, 50_000)).toBe(false);
    expect(await verifyPin('4821', 'not-valid-base64!!', hA50k, 50_000)).toBe(false); // malformed config safe-fails
  });
});

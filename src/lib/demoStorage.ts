import type { SnapshotMeta, StoredSnapshot, VaultConfig } from './types';

/**
 * Pure in-memory storage backend for the Demo sandbox (/demo).
 *
 * Implements the exact read/write surface used inside JournalProvider for
 * database bytes, rolling snapshots, and vault/PIN config — entirely in RAM.
 * Never touches IndexedDB, localStorage, cookies, or BroadcastChannel, so a
 * visitor's real journal can never be read, overwritten, or locked by the demo.
 */
export class DemoStorageBackend {
  private sqlite: Uint8Array | null = null;
  private vaultCfg: VaultConfig = { mode: 'off', autoLockMinutes: 0, updatedAt: '2027-01-01T00:00:00.000Z' };
  private snaps = new Map<string, StoredSnapshot>();

  loadDatabaseBytes(): Promise<Uint8Array | null> {
    return Promise.resolve(this.sqlite ? new Uint8Array(this.sqlite) : null);
  }

  saveDatabaseBytes(bytes: Uint8Array): Promise<void> {
    this.sqlite = new Uint8Array(bytes);
    return Promise.resolve();
  }

  listSnapshots(): Promise<SnapshotMeta[]> {
    const all = Array.from(this.snaps.values()).map(({ id, createdAt, reason, entryCount, sizeBytes }) => ({
      id,
      createdAt,
      reason,
      entryCount,
      sizeBytes,
    }));
    all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return Promise.resolve(all);
  }

  saveSnapshot(snapshot: StoredSnapshot): Promise<void> {
    this.snaps.set(snapshot.id, { ...snapshot, bytes: new Uint8Array(snapshot.bytes) });
    return Promise.resolve();
  }

  getSnapshot(id: string): Promise<StoredSnapshot | null> {
    const s = this.snaps.get(id);
    return Promise.resolve(s ? { ...s, bytes: new Uint8Array(s.bytes) } : null);
  }

  deleteSnapshot(id: string): Promise<void> {
    this.snaps.delete(id);
    return Promise.resolve();
  }

  readVaultConfig(): VaultConfig {
    return { ...this.vaultCfg };
  }

  writeVaultConfig(cfg: VaultConfig): void {
    this.vaultCfg = { ...cfg };
  }
}

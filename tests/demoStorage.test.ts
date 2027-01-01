import { describe, expect, it } from 'vitest';
import { DemoStorageBackend } from '../src/lib/demoStorage';

describe('DemoStorageBackend (RAM-only demo isolation)', () => {
  it('stores and retrieves SQLite bytes in memory only, defensively copied', async () => {
    const store = new DemoStorageBackend();
    expect(await store.loadDatabaseBytes()).toBeNull();

    const bytes = new Uint8Array([1, 2, 3, 4]);
    await store.saveDatabaseBytes(bytes);
    bytes[0] = 99; // mutating caller array must not affect stored copy

    const loaded = await store.loadDatabaseBytes();
    expect(loaded).toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it('supports isolated snapshots sorted newest first and vault config in memory', async () => {
    const store = new DemoStorageBackend();
    await store.saveSnapshot({ id: 's1', createdAt: '2027-01-01T10:00:00.000Z', reason: 'Before edit', entryCount: 3, sizeBytes: 10, bytes: new Uint8Array([1]) });
    await store.saveSnapshot({ id: 's2', createdAt: '2027-01-01T11:00:00.000Z', reason: 'Manual', entryCount: 5, sizeBytes: 20, bytes: new Uint8Array([2, 2]) });

    const list = await store.listSnapshots();
    expect(list.map((s) => s.id)).toEqual(['s2', 's1']);
    const s1 = await store.getSnapshot('s1');
    expect(Array.from(s1!.bytes)).toEqual([1]);
    expect(s1 && 'bytes' in s1).toBe(true);

    await store.deleteSnapshot('s1');
    expect((await store.listSnapshots()).map((s) => s.id)).toEqual(['s2']);

    expect(store.readVaultConfig().mode).toBe('off');
    store.writeVaultConfig({ mode: 'pin', autoLockMinutes: 5, updatedAt: '2027-01-01T12:00:00.000Z' });
    expect(store.readVaultConfig().mode).toBe('pin');

    // Separate instances are fully independent (demo reset gives clean state)
    const fresh = new DemoStorageBackend();
    expect(await fresh.loadDatabaseBytes()).toBeNull();
    expect(fresh.readVaultConfig().mode).toBe('off');
    expect(await fresh.listSnapshots()).toEqual([]);
  });
});

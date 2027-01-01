import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ImportMode,
  ImportPreview,
  JournalEntry,
  JournalSettings,
  SnapshotMeta,
  StoredSnapshot,
  VaultConfig,
} from '../lib/types';
import { DEFAULT_JOURNAL_SETTINGS, JournalDatabase, createId, type EntryInput, type MergeSummary } from '../lib/db';
import { buildSampleEntries, isSampleEntry, SAMPLE_SETTINGS_PATCH } from '../lib/sampleData';
import { DemoStorageBackend } from '../lib/demoStorage';
import { notifyFirstEntrySaved, sendTelemetry } from '../lib/telemetry';
import {
  clearAllLocalData,
  deleteSnapshot as deleteRealSnapshot,
  getSnapshot as getRealSnapshot,
  getStorageBackend,
  listSnapshots as listRealSnapshots,
  loadDatabaseBytes as loadRealDatabaseBytes,
  saveDatabaseBytes as saveRealDatabaseBytes,
  saveSnapshot as saveRealSnapshot,
} from '../lib/storage';
import {
  createBackupZip,
  createJsonBackup,
  createMarkdownArchive,
  downloadBlob,
  formatFileTimestamp,
  parseJsonBackup,
  previewBackupArchive,
  readBackupArchive,
} from '../lib/backup';
import { recordBackupCompleted } from '../lib/backupReminder';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { StorageWarningBanner } from '../components/StorageWarningBanner';
import { fromBase64, toBase64 } from '../lib/crypto';
import {
  PIN_ITERATIONS,
  SALT_LEN,
  VAULT_ITERATIONS,
  VAULT_MAGIC_LEN,
  decryptBlobWithKey,
  deriveVaultKey,
  encryptBlobWithKey,
  generateSalt,
  hashPin,
  isVaultBlob,
  readVaultConfig as readRealVaultConfig,
  verifyPin,
  writeVaultConfig as writeRealVaultConfig,
} from '../lib/vault';
import { requestPersistentStorage } from '../lib/storageHealth';
import { LockScreen } from '../components/LockScreen';

interface ImportSummary {
  mode: ImportMode;
  entryCount: number;
  merge?: MergeSummary;
}

interface JournalContextValue {
  isDemo: boolean;
  ready: boolean;
  locked: boolean;
  storageBackend: 'indexeddb' | 'memory-only';
  vaultConfig: VaultConfig;
  unlock: (credential: string) => Promise<boolean>;
  lockNow: () => Promise<void>;
  enablePin: (pin: string, autoLockMinutes: number) => Promise<void>;
  enableVault: (passphrase: string, autoLockMinutes: number) => Promise<void>;
  changePin: (currentPin: string, newPin: string) => Promise<void>;
  changeVaultPassphrase: (newPassphrase: string) => Promise<void>;
  updateAutoLock: (minutes: number) => void;
  disableProtection: () => Promise<void>;
  initError: string | null;
  entries: JournalEntry[];
  entriesByDate: Map<string, JournalEntry[]>;
  entriesByYear: Map<number, JournalEntry[]>;
  settings: JournalSettings;
  lastSavedAt: string | null;
  saveState: 'saved' | 'saving' | 'pending';
  snapshots: SnapshotMeta[];
  hasSampleData: boolean;
  sampleCount: number;
  getEntriesForDate: (date: string) => JournalEntry[];
  saveEntry: (input: EntryInput) => JournalEntry | null;
  deleteEntry: (id: string) => void;
  deleteEntriesByDate: (date: string) => void;
  updateSettings: (patch: Partial<JournalSettings>) => void;
  saveNow: () => Promise<void>;
  createLocalSnapshot: (reason: string) => Promise<string>;
  restoreSnapshot: (id: string) => Promise<void>;
  removeSnapshot: (id: string) => Promise<void>;
  refreshSnapshots: () => Promise<void>;
  exportZip: (password?: string) => Promise<Uint8Array>;
  exportJson: () => string;
  exportMarkdown: () => Uint8Array;
  previewImport: (bytes: Uint8Array, password?: string, kind?: 'auto' | 'json') => Promise<ImportPreview>;
  importData: (bytes: Uint8Array, mode: ImportMode, password?: string, kind?: 'auto' | 'json') => Promise<ImportSummary>;
  loadSampleJournal: () => Promise<number>;
  clearSampleJournal: () => Promise<number>;
  clearJournal: () => Promise<void>;
}

const JournalContext = createContext<JournalContextValue | null>(null);
const TAB_ID = createId();
const CHANNEL_NAME = 'fiveyearsbook-sync-v1';

function toProjection(entries: JournalEntry[]) {
  const byDate = new Map<string, JournalEntry[]>();
  const byYear = new Map<number, JournalEntry[]>();
  for (const e of entries) {
    if (!e.content.trim()) continue;
    const dList = byDate.get(e.date) || [];
    dList.push(e);
    byDate.set(e.date, dList);
    const y = Number(e.date.slice(0, 4));
    const yList = byYear.get(y) || [];
    yList.push(e);
    byYear.set(y, yList);
  }
  return { byDate, byYear };
}

export function JournalProvider({ children, demo = false }: { children: React.ReactNode; demo?: boolean }) {
  const isDemo = demo;
  // Isolated in-memory storage for Demo mode: shadows every storage/vault-config helper inside
  // this provider so NO code path can read or write the user's real IndexedDB, snapshots, or
  // localStorage vault config. Non-demo providers pass straight through to the real functions.
  const demoBackendRef = useRef<DemoStorageBackend | null>(null);
  if (isDemo && !demoBackendRef.current) demoBackendRef.current = new DemoStorageBackend();

  function loadDatabaseBytes(): Promise<Uint8Array | null> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.loadDatabaseBytes() : loadRealDatabaseBytes();
  }
  function saveDatabaseBytes(bytes: Uint8Array): Promise<void> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.saveDatabaseBytes(bytes) : saveRealDatabaseBytes(bytes);
  }
  function listSnapshots(): Promise<SnapshotMeta[]> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.listSnapshots() : listRealSnapshots();
  }
  function saveSnapshot(snapshot: StoredSnapshot): Promise<void> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.saveSnapshot(snapshot) : saveRealSnapshot(snapshot);
  }
  function getSnapshot(id: string): Promise<StoredSnapshot | null> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.getSnapshot(id) : getRealSnapshot(id);
  }
  function deleteSnapshot(id: string): Promise<void> {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.deleteSnapshot(id) : deleteRealSnapshot(id);
  }
  function readVaultConfig(): VaultConfig {
    return isDemo && demoBackendRef.current ? demoBackendRef.current.readVaultConfig() : readRealVaultConfig();
  }
  function writeVaultConfig(cfg: VaultConfig): void {
    if (isDemo && demoBackendRef.current) demoBackendRef.current.writeVaultConfig(cfg);
    else writeRealVaultConfig(cfg);
  }

  const initialConfig = useMemo(() => readVaultConfig(), []);

  const dbRef = useRef<JournalDatabase | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());

  const vaultConfigRef = useRef<VaultConfig>(initialConfig);
  const vaultKeyRef = useRef<CryptoKey | null>(null);
  const vaultSaltRef = useRef<Uint8Array | null>(null);
  const lockedRef = useRef<boolean>(initialConfig.mode !== 'off');
  const lastActivityRef = useRef<number>(Date.now());

  const [vaultConfig, setVaultConfig] = useState<VaultConfig>(initialConfig);
  const [locked, setLocked] = useState<boolean>(initialConfig.mode !== 'off');
  const [ready, setReady] = useState(false);
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'memory-only'>('indexeddb');
  const [initError, setInitError] = useState<string | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [settings, setSettings] = useState<JournalSettings>(DEFAULT_JOURNAL_SETTINGS);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'pending'>('saved');
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);

  const syncVaultConfig = useCallback((cfg: VaultConfig) => {
    vaultConfigRef.current = cfg;
    setVaultConfig(cfg);
  }, []);

  const syncProjectionFromDb = useCallback(() => {
    const db = dbRef.current;
    if (!db) return;
    const all = db.getAllEntries();
    setEntries(all);
    setSettings(db.getSettings());
  }, []);

  // Serialize payload (encrypted envelope in vault mode, plain SQLite otherwise).
  const encodeForStorage = useCallback(async (plainBytes: Uint8Array): Promise<Uint8Array> => {
    if (vaultConfigRef.current.mode === 'vault') {
      const key = vaultKeyRef.current;
      const salt = vaultSaltRef.current;
      if (!key || !salt) {
        throw new Error('Vault is locked — refusing to write unencrypted data.');
      }
      return encryptBlobWithKey(plainBytes, key, salt);
    }
    return plainBytes;
  }, []);

  // Serialized persistence queue — never concurrent or out-of-order, never writes while locked.
  const persistNow = useCallback(
    (broadcast = true): Promise<void> => {
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const run = async () => {
        if (lockedRef.current) return;
        const db = dbRef.current;
        if (!db) return;
        setSaveState('saving');
        const plain = db.exportBytes();
        const payload = await encodeForStorage(plain);
        await saveDatabaseBytes(payload);
        setStorageBackend(getStorageBackend());
        setLastSavedAt(new Date().toISOString());
        setSaveState('saved');
        if (broadcast && channelRef.current) {
          channelRef.current.postMessage({ type: 'saved', senderId: TAB_ID, at: Date.now() });
        }
      };
      const next = persistChainRef.current.then(run, run);
      persistChainRef.current = next.catch(() => {});
      return next;
    },
    [encodeForStorage],
  );

  const schedulePersist = useCallback(() => {
    if (lockedRef.current) return;
    setSaveState('pending');
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistNow(true).catch((err) => console.error('Autosave failed', err));
    }, 150);
  }, [persistNow]);

  const attachDatabase = useCallback(
    async (db: JournalDatabase) => {
      const old = dbRef.current;
      dbRef.current = db;
      syncProjectionFromDb();
      if (old && old !== db) old.close();
      setSnapshots(await listSnapshots());
      lockedRef.current = false;
      setLocked(false);
      setReady(true);
      setInitError(null);
      lastActivityRef.current = Date.now();
    },
    [syncProjectionFromDb],
  );

  // Initial load: open plain DB when protection off; otherwise wait at LockScreen for unlock.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (isDemo) {
          // Fresh RAM-only database seeded with believable sample entries every mount.
          const cfg = readVaultConfig();
          syncVaultConfig(cfg);
          lockedRef.current = false;
          setLocked(false);
          const db = await JournalDatabase.createEmpty();
          db.mergeEntries(buildSampleEntries(), SAMPLE_SETTINGS_PATCH);
          if (cancelled) {
            db.close();
            return;
          }
          await attachDatabase(db);
          await persistNow(false);
          return;
        }

        const cfg = readVaultConfig();
        syncVaultConfig(cfg);
        // Best-effort request for durable storage so browsers don't evict IndexedDB.
        void requestPersistentStorage().catch(() => {});

        if (cfg.mode !== 'off') {
          lockedRef.current = true;
          setLocked(true);
          setReady(false);
          return;
        }

        const saved = await loadDatabaseBytes();
        if (saved && isVaultBlob(saved)) {
          throw new Error('Encrypted vault data found without vault configuration. Restore from a .zip backup.');
        }
        setStorageBackend(getStorageBackend());
        const db = saved ? await JournalDatabase.fromBytes(saved) : await JournalDatabase.createEmpty();
        if (cancelled) {
          db.close();
          return;
        }
        await attachDatabase(db);
        if (!saved) {
          await persistNow(false);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setInitError(err instanceof Error ? err.message : 'Could not initialize the local database.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachDatabase, persistNow, syncVaultConfig, isDemo]);

  // Multi-tab BroadcastChannel: lives for entire provider lifetime (including while locked).
  const lockLocal = useCallback(
    async (broadcast: boolean) => {
      if (vaultConfigRef.current.mode === 'off' || lockedRef.current) return;
      // Flush latest data before tearing down handles/keys.
      try {
        await persistNow(true);
      } catch (err) {
        console.error('Flush before lock failed', err);
      }
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const db = dbRef.current;
      dbRef.current = null;
      if (db) db.close();
      // Drop session key reference and plaintext projection.
      vaultKeyRef.current = null;
      vaultSaltRef.current = null;
      setEntries([]);
      setReady(false);
      lockedRef.current = true;
      setLocked(true);
      setSaveState('saved');
      if (broadcast && channelRef.current) {
        channelRef.current.postMessage({ type: 'vault-lock', senderId: TAB_ID, at: Date.now() });
      }
    },
    [persistNow],
  );

  const lockNow = useCallback(() => lockLocal(true), [lockLocal]);

  useEffect(() => {
    if (isDemo || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;
    channel.onmessage = async (ev) => {
      const msg = ev.data;
      if (!msg || msg.senderId === TAB_ID) return;

      if (msg.type === 'vault-lock') {
        await lockLocal(false);
        return;
      }
      if (msg.type !== 'saved' || lockedRef.current || !dbRef.current) return;

      try {
        const saved = await loadDatabaseBytes();
        if (!saved) return;
        const cfg = readVaultConfig();
        syncVaultConfig(cfg);

        let plain: Uint8Array = saved;
        if (isVaultBlob(saved)) {
          if (cfg.mode !== 'vault' || !vaultKeyRef.current) {
            // Another tab enabled vault or changed passphrase: lock so user re-authenticates cleanly.
            await lockLocal(false);
            return;
          }
          plain = await decryptBlobWithKey(saved, vaultKeyRef.current);
        }
        const fresh = await JournalDatabase.fromBytes(plain);
        const old = dbRef.current;
        dbRef.current = fresh;
        syncProjectionFromDb();
        if (old) old.close();
        setSnapshots(await listSnapshots());
      } catch (err) {
        console.warn('Cross-tab reload skipped', err);
      }
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [lockLocal, syncProjectionFromDb, syncVaultConfig, isDemo]);

  // Lifecycle flush when switching away/closing tab (persistNow no-ops when locked).
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void persistNow(false).catch(() => {});
    };
    const onPageHide = () => void persistNow(false).catch(() => {});
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [persistNow]);

  // Auto-lock on inactivity when protection enabled.
  useEffect(() => {
    if (!ready || locked || vaultConfig.mode === 'off' || vaultConfig.autoLockMinutes <= 0) return;
    lastActivityRef.current = Date.now();
    const bump = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 400) lastActivityRef.current = now;
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    for (const ev of events) window.addEventListener(ev, bump, { passive: true });
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= vaultConfig.autoLockMinutes * 60_000) {
        void lockLocal(true);
      }
    }, 4000);
    return () => {
      for (const ev of events) window.removeEventListener(ev, bump);
      window.clearInterval(timer);
    };
  }, [ready, locked, vaultConfig.mode, vaultConfig.autoLockMinutes, lockLocal]);

  const unlock = useCallback(
    async (credential: string): Promise<boolean> => {
      const cfg = vaultConfigRef.current;
      if (cfg.mode === 'off') return true;

      if (cfg.mode === 'pin') {
        if (!cfg.pinSaltB64 || !cfg.pinHashB64) return false;
        const ok = await verifyPin(credential, cfg.pinSaltB64, cfg.pinHashB64, cfg.pinIterations || PIN_ITERATIONS);
        if (!ok) return false;
        const saved = await loadDatabaseBytes();
        const db = saved ? await JournalDatabase.fromBytes(saved) : await JournalDatabase.createEmpty();
        await attachDatabase(db);
        return true;
      }

      // Vault mode: derive key, decrypt envelope (GCM tag verifies passphrase), open SQLite.
      // Salt comes from the envelope itself when present (self-describing, crash-safe format).
      const saved = await loadDatabaseBytes();
      let plain: Uint8Array | null = null;
      let keySalt: Uint8Array;

      if (saved && isVaultBlob(saved)) {
        keySalt = saved.slice(VAULT_MAGIC_LEN, VAULT_MAGIC_LEN + SALT_LEN);
        const iterations = cfg.iterations || VAULT_ITERATIONS;
        const key = await deriveVaultKey(credential, keySalt, iterations);
        try {
          plain = await decryptBlobWithKey(saved, key);
        } catch {
          return false; // wrong passphrase or tampered ciphertext
        }
        vaultKeyRef.current = key;
        vaultSaltRef.current = keySalt;
      } else {
        // Transition state (e.g. interrupted enable/change): plain SQLite bytes — encrypt immediately after opening.
        keySalt = cfg.saltB64 ? fromBase64(cfg.saltB64) : generateSalt();
        const iterations = cfg.iterations || VAULT_ITERATIONS;
        const key = await deriveVaultKey(credential, keySalt, iterations);
        plain = saved && saved.byteLength >= 100 ? saved : null;
        vaultKeyRef.current = key;
        vaultSaltRef.current = keySalt;
      }

      const db = plain ? await JournalDatabase.fromBytes(plain) : await JournalDatabase.createEmpty();
      await attachDatabase(db);
      await persistNow(true); // persist encrypted envelope immediately
      return true;
    },
    [attachDatabase, persistNow],
  );

  const rekeySnapshots = useCallback(
    async (oldKey: CryptoKey | null, newKey: CryptoKey | null, newSalt: Uint8Array | null) => {
      const metas = await listSnapshots();
      for (const meta of metas) {
        const snap = await getSnapshot(meta.id);
        if (!snap) continue;
        let plain: Uint8Array;
        if (isVaultBlob(snap.bytes)) {
          if (!oldKey) throw new Error('Old vault key unavailable to read snapshot.');
          plain = await decryptBlobWithKey(snap.bytes, oldKey);
        } else {
          plain = snap.bytes;
        }
        const out = newKey && newSalt ? await encryptBlobWithKey(plain, newKey, newSalt) : plain;
        await saveSnapshot({ ...snap, bytes: out, sizeBytes: out.byteLength });
      }
      setSnapshots(await listSnapshots());
    },
    [],
  );

  const createLocalSnapshot = useCallback(
    async (reason: string): Promise<string> => {
      const db = dbRef.current;
      if (!db) throw new Error('Journal is still loading.');
      const meta = db.getStatsMeta();
      const id = createId();
      const plain = db.exportBytes();
      const bytes = await encodeForStorage(plain);
      await saveSnapshot({
        id,
        createdAt: new Date().toISOString(),
        reason,
        entryCount: meta.entryCount,
        sizeBytes: bytes.byteLength,
        bytes,
      });
      setSnapshots(await listSnapshots());
      return id;
    },
    [encodeForStorage],
  );

  const enablePin = useCallback(
    async (pin: string, autoLockMinutes: number) => {
      if (pin.length < 4) throw new Error('PIN must be at least 4 characters.');
      const salt = generateSalt();
      const hash = await hashPin(pin, salt, PIN_ITERATIONS);
      await persistNow(true); // ensure current data flushed before enabling
      const cfg: VaultConfig = {
        mode: 'pin',
        autoLockMinutes,
        pinSaltB64: toBase64(salt),
        pinHashB64: hash,
        pinIterations: PIN_ITERATIONS,
        updatedAt: new Date().toISOString(),
      };
      writeVaultConfig(cfg);
      syncVaultConfig(cfg);
      lastActivityRef.current = Date.now();
    },
    [persistNow, syncVaultConfig],
  );

  const enableVault = useCallback(
    async (passphrase: string, autoLockMinutes: number) => {
      if (passphrase.length < 8) throw new Error('Vault passphrase must be at least 8 characters.');
      const db = dbRef.current;
      if (!db) throw new Error('Journal is not ready.');

      // Pre-enable safety snapshot (encrypted below along with all others).
      await createLocalSnapshot('Before enabling encrypted vault');

      const salt = generateSalt();
      const key = await deriveVaultKey(passphrase, salt, VAULT_ITERATIONS);
      const cfg: VaultConfig = {
        mode: 'vault',
        autoLockMinutes,
        saltB64: toBase64(salt),
        iterations: VAULT_ITERATIONS,
        updatedAt: new Date().toISOString(),
      };

      // Persist config with salt; envelope also embeds its own salt so any interruption is recoverable.
      writeVaultConfig(cfg);
      syncVaultConfig(cfg);
      vaultKeyRef.current = key;
      vaultSaltRef.current = salt;

      // Encrypt all existing snapshots (including the pre-enable snapshot) with new key.
      await rekeySnapshots(null, key, salt);

      // Write encrypted SQLite bytes and verify decryption round-trip from IndexedDB.
      const envelope = await encryptBlobWithKey(db.exportBytes(), key, salt);
      await saveDatabaseBytes(envelope);
      const check = await loadDatabaseBytes();
      if (!check || !isVaultBlob(check)) throw new Error('Encrypted vault could not be verified in storage.');
      await decryptBlobWithKey(check, key);
      sendTelemetry('vault_enabled', 'settings');
      lastActivityRef.current = Date.now();
    },
    [createLocalSnapshot, rekeySnapshots, syncVaultConfig],
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string) => {
      const cfg = vaultConfigRef.current;
      if (cfg.mode !== 'pin' || !cfg.pinSaltB64 || !cfg.pinHashB64) throw new Error('PIN lock is not enabled.');
      const ok = await verifyPin(currentPin, cfg.pinSaltB64, cfg.pinHashB64, cfg.pinIterations || PIN_ITERATIONS);
      if (!ok) throw new Error('Current PIN is incorrect.');
      if (newPin.length < 4) throw new Error('New PIN must be at least 4 characters.');
      const salt = generateSalt();
      const hash = await hashPin(newPin, salt, PIN_ITERATIONS);
      const next: VaultConfig = {
        ...cfg,
        pinSaltB64: toBase64(salt),
        pinHashB64: hash,
        pinIterations: PIN_ITERATIONS,
        updatedAt: new Date().toISOString(),
      };
      writeVaultConfig(next);
      syncVaultConfig(next);
    },
    [syncVaultConfig],
  );

  const changeVaultPassphrase = useCallback(
    async (newPassphrase: string) => {
      const cfg = vaultConfigRef.current;
      if (cfg.mode !== 'vault' || lockedRef.current) throw new Error('Unlock the encrypted vault first.');
      if (newPassphrase.length < 8) throw new Error('New passphrase must be at least 8 characters.');
      const oldKey = vaultKeyRef.current;
      if (!oldKey) throw new Error('Session key unavailable.');
      const newSalt = generateSalt();
      const newKey = await deriveVaultKey(newPassphrase, newSalt, VAULT_ITERATIONS);

      // Re-encrypt stored snapshots with new key/salt, then live DB envelope.
      await rekeySnapshots(oldKey, newKey, newSalt);
      const db = dbRef.current;
      if (db) {
        const envelope = await encryptBlobWithKey(db.exportBytes(), newKey, newSalt);
        await saveDatabaseBytes(envelope);
      }

      const next: VaultConfig = {
        ...cfg,
        saltB64: toBase64(newSalt),
        iterations: VAULT_ITERATIONS,
        updatedAt: new Date().toISOString(),
      };
      vaultKeyRef.current = newKey;
      vaultSaltRef.current = newSalt;
      writeVaultConfig(next);
      syncVaultConfig(next);

      // Verify new passphrase decrypts stored envelope cleanly.
      const check = await loadDatabaseBytes();
      if (check && isVaultBlob(check)) {
        await decryptBlobWithKey(check, newKey);
      }
    },
    [rekeySnapshots, syncVaultConfig],
  );

  const updateAutoLock = useCallback(
    (minutes: number) => {
      const cfg = vaultConfigRef.current;
      if (cfg.mode === 'off') return;
      const clean = Math.min(120, Math.max(0, Math.round(minutes)));
      const next: VaultConfig = { ...cfg, autoLockMinutes: clean, updatedAt: new Date().toISOString() };
      writeVaultConfig(next);
      syncVaultConfig(next);
      lastActivityRef.current = Date.now();
    },
    [syncVaultConfig],
  );

  const disableProtection = useCallback(async () => {
    const cfg = vaultConfigRef.current;
    if (cfg.mode === 'off') return;
    const db = dbRef.current;

    if (cfg.mode === 'vault') {
      if (lockedRef.current || !db) throw new Error('Unlock the vault before disabling encryption.');
      // Write plaintext SQLite back to IndexedDB and decrypt snapshots BEFORE clearing config/key.
      const plain = db.exportBytes();
      await saveDatabaseBytes(plain);
      await rekeySnapshots(vaultKeyRef.current, null, null);
    }

    vaultKeyRef.current = null;
    vaultSaltRef.current = null;
    const next: VaultConfig = {
      mode: 'off',
      autoLockMinutes: 0,
      updatedAt: new Date().toISOString(),
    };
    writeVaultConfig(next);
    syncVaultConfig(next);
    setSnapshots(await listSnapshots());
  }, [rekeySnapshots, syncVaultConfig]);

  const refreshSnapshots = useCallback(async () => {
    if (lockedRef.current) return;
    setSnapshots(await listSnapshots());
  }, []);

  const restoreSnapshot = useCallback(
    async (id: string) => {
      const stored = await getSnapshot(id);
      if (!stored) throw new Error('That snapshot no longer exists.');
      let plain: Uint8Array = stored.bytes;
      if (isVaultBlob(stored.bytes)) {
        if (!vaultKeyRef.current) throw new Error('Unlock the vault to restore an encrypted snapshot.');
        try {
          plain = await decryptBlobWithKey(stored.bytes, vaultKeyRef.current);
        } catch {
          throw new Error('Could not decrypt snapshot with current vault passphrase.');
        }
      }
      const candidate = await JournalDatabase.fromBytes(plain);
      await createLocalSnapshot('Before snapshot restore');
      const old = dbRef.current;
      dbRef.current = candidate;
      syncProjectionFromDb();
      if (old) old.close();
      await persistNow(true);
      setSnapshots(await listSnapshots());
    },
    [createLocalSnapshot, persistNow, syncProjectionFromDb],
  );

  const removeSnapshot = useCallback(async (id: string) => {
    await deleteSnapshot(id);
    setSnapshots(await listSnapshots());
  }, []);

  const projection = useMemo(() => toProjection(entries), [entries]);
  const byDate = projection.byDate;
  const byYear = projection.byYear;
  const getEntriesForDate = useCallback((date: string) => byDate.get(date) || [], [byDate]);

  const saveEntry = useCallback(
    (input: EntryInput) => {
      const db = dbRef.current;
      if (!db || lockedRef.current) throw new Error('Journal is locked or still loading.');
      const saved = db.saveEntry(input);
      if (saved && !isSampleEntry(saved)) notifyFirstEntrySaved();
      syncProjectionFromDb();
      schedulePersist();
      return saved;
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      const db = dbRef.current;
      if (!db || lockedRef.current) return;
      db.deleteEntry(id);
      syncProjectionFromDb();
      schedulePersist();
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const deleteEntriesByDate = useCallback(
    (date: string) => {
      const db = dbRef.current;
      if (!db || lockedRef.current) return;
      db.deleteEntriesByDate(date);
      syncProjectionFromDb();
      schedulePersist();
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const updateSettings = useCallback(
    (patch: Partial<JournalSettings>) => {
      const db = dbRef.current;
      if (!db || lockedRef.current) return;
      const next = db.saveSettings(patch);
      setSettings(next);
      schedulePersist();
    },
    [schedulePersist],
  );

  const exportZip = useCallback(
    async (password?: string) => {
      const db = dbRef.current;
      if (!db) throw new Error('Journal is still loading.');
      await persistNow(false);
      const bytes = db.exportBytes();
      const meta = db.getStatsMeta();
      return createBackupZip(bytes, meta.entryCount, { min: meta.minDate, max: meta.maxDate }, password);
    },
    [persistNow],
  );

  const exportJson = useCallback(() => {
    const db = dbRef.current;
    if (!db) throw new Error('Journal is still loading.');
    return createJsonBackup(db.getAllEntries(), db.getSettings());
  }, []);

  const exportMarkdown = useCallback(() => {
    const db = dbRef.current;
    if (!db) throw new Error('Journal is still loading.');
    return createMarkdownArchive(db.getAllEntries());
  }, []);

  const previewImport = useCallback(
    async (bytes: Uint8Array, password?: string, kind: 'auto' | 'json' = 'auto') => {
      if (kind === 'json') {
        const parsed = parseJsonBackup(new TextDecoder().decode(bytes));
        const nonEmpty = parsed.entries.filter((e) => e.content.trim());
        const currentDates = new Set(entries.map((e) => e.date));
        const overlappingDates = new Set(nonEmpty.map((e) => e.date).filter((d) => currentDates.has(d))).size;
        const dates = nonEmpty.map((e) => e.date).sort();
        return {
          manifest: null,
          entries: nonEmpty,
          settings: parsed.settings,
          dateRange: { min: dates[0] || null, max: dates[dates.length - 1] || null },
          encrypted: false,
          overlappingDates,
        } as ImportPreview;
      }
      return previewBackupArchive(bytes, password, entries);
    },
    [entries],
  );

  const importData = useCallback(
    async (bytes: Uint8Array, mode: ImportMode, password?: string, kind: 'auto' | 'json' = 'auto'): Promise<ImportSummary> => {
      const db = dbRef.current;
      if (!db || lockedRef.current) throw new Error('Journal is locked or still loading.');

      let incomingEntries: JournalEntry[];
      let incomingSettings: JournalSettings | null;
      let incomingDb: JournalDatabase | null = null;
      if (kind === 'json') {
        const parsed = parseJsonBackup(new TextDecoder().decode(bytes));
        incomingEntries = parsed.entries;
        incomingSettings = parsed.settings;
      } else {
        incomingDb = await readBackupArchive(bytes, password);
        incomingEntries = incomingDb.getAllEntries();
        incomingSettings = incomingDb.getSettings();
      }

      try {
        await createLocalSnapshot(`Before ${mode === 'replace' ? 'replace' : 'merge'} import`);
        if (mode === 'replace') {
          db.replaceAllData(incomingEntries, incomingSettings);
          syncProjectionFromDb();
          await persistNow(true);
          return { mode, entryCount: db.getStatsMeta().entryCount };
        } else {
          const summary = db.mergeEntries(incomingEntries, incomingSettings);
          syncProjectionFromDb();
          await persistNow(true);
          return { mode, entryCount: db.getStatsMeta().entryCount, merge: summary };
        }
      } finally {
        if (incomingDb) incomingDb.close();
      }
    },
    [createLocalSnapshot, persistNow, syncProjectionFromDb],
  );

  const loadSampleJournal = useCallback(async () => {
    const db = dbRef.current;
    if (!db || lockedRef.current) throw new Error('Journal is locked or still loading.');
    await createLocalSnapshot('Before loading sample journal');
    const sample = buildSampleEntries();
    const summary = db.mergeEntries(sample, { spanPreset: 'past-ending-this', journalTitle: 'Five Years of Us' });
    syncProjectionFromDb();
    await persistNow(true);
    return summary.added;
  }, [createLocalSnapshot, persistNow, syncProjectionFromDb]);

  const clearSampleJournal = useCallback(async () => {
    const db = dbRef.current;
    if (!db || lockedRef.current) throw new Error('Journal is locked or still loading.');
    await createLocalSnapshot('Before removing sample entries');
    const sampleIds = db.getAllEntries().filter(isSampleEntry).map((e) => e.id);
    db.db.run('BEGIN TRANSACTION');
    try {
      for (const id of sampleIds) db.deleteEntry(id);
      db.db.run('COMMIT');
    } catch (err) {
      db.db.run('ROLLBACK');
      throw err;
    }
    syncProjectionFromDb();
    await persistNow(true);
    return sampleIds.length;
  }, [createLocalSnapshot, persistNow, syncProjectionFromDb]);

  const clearJournal = useCallback(async () => {
    const db = dbRef.current;
    if (!db || lockedRef.current) throw new Error('Journal is locked or still loading.');
    await createLocalSnapshot('Before clearing journal');
    db.clearAllEntries();
    syncProjectionFromDb();
    await persistNow(true);
    setSnapshots(await listSnapshots());
  }, [createLocalSnapshot, persistNow, syncProjectionFromDb]);

  const sampleCount = useMemo(() => entries.filter(isSampleEntry).length, [entries]);

  // One-time upgrade (v1.1): switch installs still on the old default span (past 5 years ending
  // this year) to "Five years starting this year" so today's year is Year 1. Explicit choices made
  // after this run stick; sample-data demo span is intentionally left untouched.
  useEffect(() => {
    if (isDemo || !ready) return;
    try {
      const flag = 'fyb.spanDefaultMigrated.v2';
      if (localStorage.getItem(flag) === '1') return;
      localStorage.setItem(flag, '1');
      if (sampleCount === 0 && settings.spanPreset === 'past-ending-this') {
        updateSettings({ spanPreset: 'next-starting-this' });
      }
    } catch {
      // Ignore storage errors — default still applies for fresh installs.
    }
  }, [ready, sampleCount, settings.spanPreset, updateSettings]);

  const value = useMemo<JournalContextValue>(
    () => ({
      isDemo,
      ready,
      locked,
      storageBackend,
      vaultConfig,
      unlock,
      lockNow,
      enablePin,
      enableVault,
      changePin,
      changeVaultPassphrase,
      updateAutoLock,
      disableProtection,
      initError,
      entries,
      entriesByDate: byDate,
      entriesByYear: byYear,
      settings,
      lastSavedAt,
      saveState,
      snapshots,
      hasSampleData: sampleCount > 0,
      sampleCount,
      getEntriesForDate,
      saveEntry,
      deleteEntry,
      deleteEntriesByDate,
      updateSettings,
      saveNow: () => persistNow(true),
      createLocalSnapshot,
      restoreSnapshot,
      removeSnapshot,
      refreshSnapshots,
      exportZip,
      exportJson,
      exportMarkdown,
      previewImport,
      importData,
      loadSampleJournal,
      clearSampleJournal,
      clearJournal,
    }),
    [
      isDemo,
      ready,
      locked,
      storageBackend,
      vaultConfig,
      unlock,
      lockNow,
      enablePin,
      enableVault,
      changePin,
      changeVaultPassphrase,
      updateAutoLock,
      disableProtection,
      initError,
      entries,
      byDate,
      byYear,
      settings,
      lastSavedAt,
      saveState,
      snapshots,
      sampleCount,
      getEntriesForDate,
      saveEntry,
      deleteEntry,
      deleteEntriesByDate,
      updateSettings,
      persistNow,
      createLocalSnapshot,
      restoreSnapshot,
      removeSnapshot,
      refreshSnapshots,
      exportZip,
      exportJson,
      exportMarkdown,
      previewImport,
      importData,
      loadSampleJournal,
      clearSampleJournal,
      clearJournal,
    ],
  );

  const downloadEmergencyBackup = useCallback(async () => {
    const db = dbRef.current;
    if (!db) throw new Error('Database is currently unavailable.');
    const plain = db.exportBytes();
    const meta = db.getStatsMeta();
    const zip = await createBackupZip(plain, meta.entryCount, { min: meta.minDate, max: meta.maxDate });
    downloadBlob(zip, `fiveyearsbook-emergency-${formatFileTimestamp()}.zip`, 'application/zip');
    recordBackupCompleted();
  }, []);

  if (locked) {
    const mode = vaultConfig.mode === 'pin' ? 'pin' : 'vault';
    return (
      <JournalContext.Provider value={value}>
        <LockScreen mode={mode} onUnlock={unlock} />
      </JournalContext.Provider>
    );
  }

  return (
    <JournalContext.Provider value={value}>
      {storageBackend === 'memory-only' && <StorageWarningBanner onDownloadBackup={downloadEmergencyBackup} />}
      <ErrorBoundary onDownloadBackup={downloadEmergencyBackup}>{children}</ErrorBoundary>
    </JournalContext.Provider>
  );
}

export { clearAllLocalData };

export function useJournal(): JournalContextValue {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error('useJournal must be used inside JournalProvider');
  return ctx;
}

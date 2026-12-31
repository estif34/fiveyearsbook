import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ImportMode,
  ImportPreview,
  JournalEntry,
  JournalSettings,
  SnapshotMeta,
} from '../lib/types';
import { JournalDatabase, type EntryInput, type MergeSummary } from '../lib/db';
import { buildSampleEntries, isSampleEntry } from '../lib/sampleData';
import {
  clearAllLocalData,
  deleteSnapshot,
  getSnapshot,
  listSnapshots,
  loadDatabaseBytes,
  MAX_SNAPSHOTS,
  saveDatabaseBytes,
  saveSnapshot,
} from '../lib/storage';
import {
  createBackupZip,
  createJsonBackup,
  createMarkdownArchive,
  parseJsonBackup,
  previewBackupArchive,
  readBackupArchive,
} from '../lib/backup';
import { createId } from '../lib/db';

interface ImportSummary {
  mode: ImportMode;
  entryCount: number;
  merge?: MergeSummary;
}

interface JournalContextValue {
  ready: boolean;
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

export function JournalProvider({ children }: { children: React.ReactNode }) {
  const dbRef = useRef<JournalDatabase | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [settings, setSettings] = useState<JournalSettings>({
    spanPreset: 'past-ending-this',
    customStartYear: new Date().getFullYear() - 4,
    entryStyle: 'spacious',
    promptMode: 'classic',
    customPrompts: [],
    weekConvention: 'iso',
    weekStart: 'monday',
    journalTitle: 'My Five-Year Journal',
    heatmapMetric: 'activity',
  });
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'pending'>('saved');
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);

  const syncProjectionFromDb = useCallback(() => {
    const db = dbRef.current;
    if (!db) return;
    const all = db.getAllEntries();
    setEntries(all);
    setSettings(db.getSettings());
  }, []);

  // Serialized persistence queue: writes never run concurrently or out of order.
  // Each queued step reads the LATEST SQLite bytes when its turn runs.
  const persistNow = useCallback((broadcast = true): Promise<void> => {
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const run = async () => {
      const db = dbRef.current;
      if (!db) return;
      setSaveState('saving');
      const bytes = db.exportBytes();
      await saveDatabaseBytes(bytes);
      setLastSavedAt(new Date().toISOString());
      setSaveState('saved');
      if (broadcast && channelRef.current) {
        channelRef.current.postMessage({ type: 'saved', senderId: TAB_ID, at: Date.now() });
      }
    };
    const next = persistChainRef.current.then(run, run);
    persistChainRef.current = next.catch(() => {});
    return next;
  }, []);

  const schedulePersist = useCallback(() => {
    setSaveState('pending');
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistNow(true).catch((err) => console.error('Autosave failed', err));
    }, 150);
  }, [persistNow]);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await loadDatabaseBytes();
        const db = saved ? await JournalDatabase.fromBytes(saved) : await JournalDatabase.createEmpty();
        if (cancelled) {
          db.close();
          return;
        }
        dbRef.current = db;
        syncProjectionFromDb();
        setReady(true);
        if (!saved) {
          await persistNow(false);
        }
        setSnapshots(await listSnapshots());
      } catch (err) {
        console.error(err);
        if (!cancelled) setInitError(err instanceof Error ? err.message : 'Could not initialize the local database.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncProjectionFromDb, persistNow]);

  // Multi-tab sync + lifecycle flush
  useEffect(() => {
    if (!ready || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;
    channel.onmessage = async (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'saved' || msg.senderId === TAB_ID) return;
      // Another tab saved: reload the SQLite file from IndexedDB into this tab.
      try {
        const saved = await loadDatabaseBytes();
        if (!saved) return;
        const fresh = await JournalDatabase.fromBytes(saved);
        const old = dbRef.current;
        dbRef.current = fresh;
        syncProjectionFromDb();
        if (old) old.close();
      } catch (err) {
        console.warn('Cross-tab reload failed', err);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void persistNow(false).catch(() => {});
      }
    };
    const onPageHide = () => {
      // Best-effort synchronous write is queued; IndexedDB transaction starts immediately.
      void persistNow(false).catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      channel.close();
      channelRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [ready, persistNow, syncProjectionFromDb]);

  const projection = useMemo(() => toProjection(entries), [entries]);
  const byDate = projection.byDate;
  const byYear = projection.byYear;

  const getEntriesForDateStable = useCallback((date: string) => byDate.get(date) || [], [byDate]);

  const saveEntry = useCallback(
    (input: EntryInput) => {
      const db = dbRef.current;
      if (!db) throw new Error('Journal is still loading.');
      const saved = db.saveEntry(input);
      syncProjectionFromDb();
      schedulePersist();
      return saved;
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      const db = dbRef.current;
      if (!db) return;
      db.deleteEntry(id);
      syncProjectionFromDb();
      schedulePersist();
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const deleteEntriesByDate = useCallback(
    (date: string) => {
      const db = dbRef.current;
      if (!db) return;
      db.deleteEntriesByDate(date);
      syncProjectionFromDb();
      schedulePersist();
    },
    [syncProjectionFromDb, schedulePersist],
  );

  const updateSettings = useCallback(
    (patch: Partial<JournalSettings>) => {
      const db = dbRef.current;
      if (!db) return;
      const next = db.saveSettings(patch);
      setSettings(next);
      // Coalesce rapid typing (e.g. journal title input) into one serialized IndexedDB write.
      schedulePersist();
    },
    [schedulePersist],
  );

  const createLocalSnapshot = useCallback(async (reason: string) => {
    const db = dbRef.current;
    if (!db) throw new Error('Journal is still loading.');
    const meta = db.getStatsMeta();
    const id = createId();
    await saveSnapshot({
      id,
      createdAt: new Date().toISOString(),
      reason,
      entryCount: meta.entryCount,
      sizeBytes: db.exportBytes().byteLength,
      bytes: db.exportBytes(),
    });
    const list = await listSnapshots();
    setSnapshots(list);
    void MAX_SNAPSHOTS;
    return id;
  }, []);

  const refreshSnapshots = useCallback(async () => {
    setSnapshots(await listSnapshots());
  }, []);

  const restoreSnapshot = useCallback(
    async (id: string) => {
      const stored = await getSnapshot(id);
      if (!stored) throw new Error('That snapshot no longer exists.');
      const candidate = await JournalDatabase.fromBytes(stored.bytes);
      // Snapshot the current state before rolling back so restore itself is reversible.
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
      if (!db) throw new Error('Journal is still loading.');

      // Parse and validate in an isolated database BEFORE touching current data.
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
        // Always take a safety snapshot before any import.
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
    if (!db) throw new Error('Journal is still loading.');
    await createLocalSnapshot('Before loading sample journal');
    const sample = buildSampleEntries();
    const summary = db.mergeEntries(sample, { spanPreset: 'past-ending-this', journalTitle: 'Five Years of Us' });
    syncProjectionFromDb();
    await persistNow(true);
    return summary.added;
  }, [createLocalSnapshot, persistNow, syncProjectionFromDb]);

  const clearSampleJournal = useCallback(async () => {
    const db = dbRef.current;
    if (!db) throw new Error('Journal is still loading.');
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
    if (!db) throw new Error('Journal is still loading.');
    await createLocalSnapshot('Before clearing journal');
    db.clearAllEntries();
    syncProjectionFromDb();
    await persistNow(true);
    setSnapshots(await listSnapshots());
  }, [createLocalSnapshot, persistNow, syncProjectionFromDb]);

  const sampleCount = useMemo(() => entries.filter(isSampleEntry).length, [entries]);

  const value = useMemo<JournalContextValue>(
    () => ({
      ready,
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
      getEntriesForDate: getEntriesForDateStable,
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
      ready,
      initError,
      entries,
      byDate,
      byYear,
      settings,
      lastSavedAt,
      saveState,
      snapshots,
      sampleCount,
      getEntriesForDateStable,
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

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal(): JournalContextValue {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error('useJournal must be used inside JournalProvider');
  return ctx;
}

export { clearAllLocalData };

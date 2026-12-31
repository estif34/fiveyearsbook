export interface StorageHealth {
  supported: boolean;
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export async function getStorageHealth(): Promise<StorageHealth> {
  if (typeof navigator === 'undefined' || !('storage' in navigator)) {
    return { supported: false, persisted: null, usageBytes: null, quotaBytes: null };
  }
  const s = navigator.storage;
  let persisted: boolean | null = null;
  try {
    if ('persisted' in s && typeof s.persisted === 'function') persisted = await s.persisted();
  } catch {
    persisted = null;
  }
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if ('estimate' in s && typeof s.estimate === 'function') {
      const est = await s.estimate();
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    // ignore estimate failures
  }
  return {
    supported: Boolean('persist' in s),
    persisted,
    usageBytes,
    quotaBytes,
  };
}

/** Call from a user gesture (button click) for best chance of browser granting persistence. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('storage' in navigator) || typeof navigator.storage.persist !== 'function') {
      return false;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const LAST_BACKUP_KEY = 'fyb.lastBackupAt';
export const BACKUP_REMINDER_DAYS = 14;
export const MIN_ENTRIES_FOR_FIRST_NUDGE = 5;

export interface BackupReminderState {
  lastBackupAtMs: number | null;
  daysSince: number | null;
  due: boolean;
}

/** Pure decision logic for gentle, non-nagging backup reminders. */
export function computeBackupReminder(input: {
  lastBackupAtMs: number | null;
  nonEmptyEntryCount: number;
  nowMs: number;
}): BackupReminderState {
  const { lastBackupAtMs, nonEmptyEntryCount, nowMs } = input;
  if (nonEmptyEntryCount <= 0) {
    return { lastBackupAtMs, daysSince: lastBackupAtMs != null ? Math.max(0, Math.floor((nowMs - lastBackupAtMs) / 86400000)) : null, due: false };
  }
  const daysSince = lastBackupAtMs != null ? Math.max(0, Math.floor((nowMs - lastBackupAtMs) / 86400000)) : null;
  let due = false;
  if (lastBackupAtMs == null) {
    due = nonEmptyEntryCount >= MIN_ENTRIES_FOR_FIRST_NUDGE;
  } else {
    due = daysSince != null && daysSince >= BACKUP_REMINDER_DAYS;
  }
  return { lastBackupAtMs, daysSince, due };
}

export function getLastBackupAtMs(): number | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function recordBackupCompleted(): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fyb:backup-done'));
  }
}

export function getNonEmptyEntryCount(entries: { content: string }[]): number {
  return entries.filter((e) => e.content.trim().length > 0).length;
}

export function formatLastBackupLabel(lastBackupAtMs: number | null, nowMs = Date.now()): string {
  if (!lastBackupAtMs) return 'No .zip backup exported yet on this browser';
  const days = Math.max(0, Math.floor((nowMs - lastBackupAtMs) / 86400000));
  if (days === 0) return 'Last .zip backup: today';
  if (days === 1) return 'Last .zip backup: yesterday';
  return `Last .zip backup: ${days} days ago`;
}

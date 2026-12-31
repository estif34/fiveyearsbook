import { describe, it, expect } from 'vitest';
import { computeBackupReminder, BACKUP_REMINDER_DAYS } from '../src/lib/backupReminder';

const DAY = 86400000;
const now = Date.UTC(2027, 0, 15);

describe('backup reminder logic', () => {
  it('never nudges an empty journal', () => {
    expect(computeBackupReminder({ lastBackupAtMs: null, nonEmptyEntryCount: 0, nowMs: now }).due).toBe(false);
  });

  it('gives new writers breathing room before suggesting a first backup', () => {
    expect(computeBackupReminder({ lastBackupAtMs: null, nonEmptyEntryCount: 2, nowMs: now }).due).toBe(false);
    expect(computeBackupReminder({ lastBackupAtMs: null, nonEmptyEntryCount: 5, nowMs: now }).due).toBe(true);
  });

  it('only nudges once 14+ days have passed since the last exported backup', () => {
    const recent = now - (BACKUP_REMINDER_DAYS - 1) * DAY;
    const old = now - BACKUP_REMINDER_DAYS * DAY;
    expect(computeBackupReminder({ lastBackupAtMs: recent, nonEmptyEntryCount: 30, nowMs: now }).daysSince).toBe(13);
    expect(computeBackupReminder({ lastBackupAtMs: recent, nonEmptyEntryCount: 30, nowMs: now }).due).toBe(false);
    expect(computeBackupReminder({ lastBackupAtMs: old, nonEmptyEntryCount: 30, nowMs: now }).daysSince).toBe(14);
    expect(computeBackupReminder({ lastBackupAtMs: old, nonEmptyEntryCount: 30, nowMs: now }).due).toBe(true);
  });
});

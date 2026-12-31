export interface JournalEntry {
  id: string;
  /** Local calendar date in YYYY-MM-DD format. Never UTC-shifted. */
  date: string;
  content: string;
  /** Optional mood rating 1 (heavy) .. 5 (bright), or null. */
  mood: number | null;
  tags: string[];
  promptId: string | null;
  /** Snapshot of the prompt at write time so history stays intact. */
  promptText: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SpanPreset =
  | 'past-ending-this' // Y-4 … Y (today is the last column)
  | 'past-complete' // Y-5 … Y-1 (five complete past years)
  | 'next-starting-this' // Y … Y+4 (five years starting this year)
  | 'next-starting-next' // Y+1 … Y+5 (the next five years ahead)
  | 'custom';

export type PromptMode = 'classic' | 'custom' | 'off';
export type WeekConvention = 'iso' | 'simple';
export type WeekStart = 'monday' | 'sunday';

export interface JournalSettings {
  spanPreset: SpanPreset;
  customStartYear: number;
  /** Compact = one-line-a-day feel; spacious = generous page editor. */
  entryStyle: 'compact' | 'spacious';
  promptMode: PromptMode;
  customPrompts: string[];
  weekConvention: WeekConvention;
  weekStart: WeekStart;
  journalTitle: string;
  heatmapMetric: 'activity' | 'words';
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'teal' | 'indigo' | 'forest' | 'plum' | 'burgundy' | 'ink';
export type EntryFontSize = 'small' | 'medium' | 'large';

export const ACCENT_THEMES: { id: AccentColor; label: string; swatch: string; description: string }[] = [
  { id: 'teal', label: 'Teal', swatch: '#17746d', description: 'Calm blue-green — fresh and neutral' },
  { id: 'indigo', label: 'Indigo', swatch: '#4454b8', description: 'Classic notebook blue' },
  { id: 'forest', label: 'Forest', swatch: '#2f6b4f', description: 'Botanical green' },
  { id: 'plum', label: 'Plum', swatch: '#7a4488', description: 'Soft purple with warm depth' },
  { id: 'burgundy', label: 'Burgundy', swatch: '#8c2d44', description: 'Deep wine, like a leather diary cover' },
  { id: 'ink', label: 'Ink', swatch: '#363c44', description: 'Mostly monochrome graphite' },
];

export interface AppearanceSettings {
  mode: ThemeMode;
  accent: AccentColor;
  fontSize: EntryFontSize;
}

export type ProtectionMode = 'off' | 'pin' | 'vault';

export interface VaultConfig {
  mode: ProtectionMode;
  /** Auto-lock inactivity timeout in minutes (0 = manual lock only). */
  autoLockMinutes: number;
  updatedAt: string;
  /** Encrypted vault mode: PBKDF2 salt + iterations (key is derived from user passphrase). */
  saltB64?: string;
  iterations?: number;
  /** PIN lock mode: PBKDF2 hash + salt of PIN (never plaintext PIN, and data itself is not encrypted). */
  pinSaltB64?: string;
  pinHashB64?: string;
  pinIterations?: number;
}

export interface DailyPrompt {
  id: string;
  text: string;
  category: 'gratitude' | 'reflection' | 'memories' | 'dreams' | 'self' | 'relationships' | 'growth' | 'joy';
}

export interface SnapshotMeta {
  id: string;
  createdAt: string;
  reason: string;
  entryCount: number;
  sizeBytes: number;
}

export interface StoredSnapshot extends SnapshotMeta {
  bytes: Uint8Array;
}

export interface BackupManifest {
  format: 'fiveyearsbook-backup';
  formatVersion: 1;
  appVersion: string;
  exportedAt: string;
  entryCount: number;
  dateRange: { min: string | null; max: string | null };
  encrypted: boolean;
  cipher?: {
    algorithm: 'AES-GCM-256';
    kdf: 'PBKDF2-SHA-256';
    iterations: number;
    saltB64: string;
    ivB64: string;
  };
  files: {
    database: string;
    checksumSha256: string;
  };
}

export type ImportMode = 'replace' | 'merge';

export interface ImportPreview {
  manifest: BackupManifest | null;
  entries: JournalEntry[];
  settings: JournalSettings | null;
  dateRange: { min: string | null; max: string | null };
  encrypted: boolean;
  overlappingDates: number;
}

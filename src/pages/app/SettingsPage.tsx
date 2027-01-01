import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileJson,
  FileText,
  HardDriveDownload,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ImportMode, ImportPreview, SpanPreset } from '../../lib/types';
import { useJournal } from '../../context/JournalContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/Modal';
import { StorageHealthCard, VaultSettingsCard } from '../../components/VaultSettings';
import { APP_VERSION } from '../../lib/schema';
import { computeSpan } from '../../lib/date';
import { downloadBlob, formatFileTimestamp, peekBackupEncryption } from '../../lib/backup';
import type { AppearanceSettings, EntryFontSize, ThemeMode } from '../../lib/types';
import { ACCENT_THEMES } from '../../lib/types';
import { computeBackupReminder, formatLastBackupLabel, getLastBackupAtMs, getNonEmptyEntryCount, recordBackupCompleted } from '../../lib/backupReminder';
import { canPromptInstall, isRunningStandalone, promptInstall, subscribeInstallPrompt } from '../../lib/installPrompt';
import { getTelemetryOptOut, isDntActive, isTelemetryHost, sendTelemetry, setTelemetryOptOut } from '../../lib/telemetry';

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    entries,
    exportZip,
    exportJson,
    exportMarkdown,
    previewImport,
    importData,
    snapshots,
    createLocalSnapshot,
    restoreSnapshot,
    removeSnapshot,
    refreshSnapshots,
    hasSampleData,
    sampleCount,
    loadSampleJournal,
    clearSampleJournal,
    clearJournal,
  } = useJournal();
  const { appearance, setMode, setAccent, setFontSize } = useTheme();
  const { toast } = useToast();

  // Export encryption state
  const [exportPassword, setExportPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showExportPassword, setShowExportPassword] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  // Import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<{ name: string; bytes: Uint8Array; kind: 'auto' | 'json'; encrypted: boolean } | null>(null);
  const [importPassword, setImportPassword] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importBusy, setImportBusy] = useState(false);

  // Snapshot & danger zone state
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [eraseModalOpen, setEraseModalOpen] = useState(false);
  const [eraseConfirmText, setEraseConfirmText] = useState('');
  const [customYearInput, setCustomYearInput] = useState(String(settings.customStartYear));
  const [customPromptsText, setCustomPromptsText] = useState(settings.customPrompts.join('\n'));
  const [titleDraft, setTitleDraft] = useState(settings.journalTitle);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // Sync external journal title changes (e.g. after import) only when user is not typing in it.
  React.useEffect(() => {
    if (document.activeElement !== titleInputRef.current) {
      setTitleDraft(settings.journalTitle);
    }
  }, [settings.journalTitle]);
  const [lastBackupMs, setLastBackupMs] = useState<number | null>(() => getLastBackupAtMs());
  const [installAvailable, setInstallAvailable] = useState(() => canPromptInstall());
  const [installed, setInstalled] = useState(() => isRunningStandalone());

  React.useEffect(() => {
    const onBackupDone = () => setLastBackupMs(getLastBackupAtMs());
    const unsubInstall = subscribeInstallPrompt(() => {
      setInstallAvailable(canPromptInstall());
      setInstalled(isRunningStandalone());
    });
    window.addEventListener('fyb:backup-done', onBackupDone);
    return () => {
      window.removeEventListener('fyb:backup-done', onBackupDone);
      unsubInstall();
    };
  }, []);

  const thisYear = new Date().getFullYear();
  const presetList: { preset: SpanPreset; title: string; desc: string }[] = [
    { preset: 'next-starting-this', title: 'Five years starting this year (default)', desc: `${thisYear} is Year 1 — today's year comes first.` },
    { preset: 'past-ending-this', title: 'This year + past 4 years', desc: `${thisYear - 4} – ${thisYear}: this year is Year 5.` },
    { preset: 'past-complete', title: 'Five complete past years', desc: 'Five finished years before this one.' },
    { preset: 'next-starting-next', title: 'The next five years', desc: 'Five years ahead, starting next year.' },
    { preset: 'custom', title: 'Custom start year', desc: 'Pick any starting year.' },
  ];

  const handleExportZip = async () => {
    if (exportPassword) {
      if (exportPassword.length < 4) {
        toast('Use a password of at least 4 characters (8+ recommended), or leave blank for an unencrypted backup.', 'error');
        return;
      }
      if (exportPassword !== confirmPassword) {
        toast('Password and confirmation do not match.', 'error');
        return;
      }
    }
    setExportingZip(true);
    try {
      const zip = await exportZip(exportPassword || undefined);
      downloadBlob(zip, `fiveyearsbook-${formatFileTimestamp()}${exportPassword ? '-encrypted' : ''}.zip`, 'application/zip');
      recordBackupCompleted();
      sendTelemetry('backup_exported', 'settings');
      setExportPassword('');
      setConfirmPassword('');
      toast(exportPassword ? 'Encrypted SQLite .zip backup downloaded. Keep your password safe!' : 'SQLite .zip backup downloaded.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExportingZip(false);
    }
  };

  const runPreview = async (file: { bytes: Uint8Array; kind: 'auto' | 'json'; encrypted: boolean }, password: string) => {
    setPreviewError(null);
    setImportBusy(true);
    try {
      const p = await previewImport(file.bytes, password || undefined, file.kind);
      setPreview(p);
    } catch (err) {
      setPreview(null);
      setPreviewError(err instanceof Error ? err.message : 'Could not read backup file');
    } finally {
      setImportBusy(false);
    }
  };

  const acceptFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const f = files[0];
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const isJson = f.name.toLowerCase().endsWith('.json');
      const enc = isJson ? { encrypted: false } : peekBackupEncryption(buf);
      const record = { name: f.name, bytes: buf, kind: (isJson ? 'json' : 'auto') as 'auto' | 'json', encrypted: Boolean(enc.encrypted) };
      setPendingFile(record);
      setImportPassword('');
      setPreview(null);
      setPreviewError(null);
      setImportMode('merge');
      setImportModalOpen(true);
      if (!record.encrypted) {
        await runPreview(record, '');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not read file', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingFile) return;
    setImportBusy(true);
    setPreviewError(null);
    try {
      const summary = await importData(pendingFile.bytes, importMode, importPassword || undefined, pendingFile.kind);
      await refreshSnapshots();
      setImportModalOpen(false);
      setPendingFile(null);
      setPreview(null);
      if (summary.mode === 'replace') {
        toast(`Journal replaced with ${summary.entryCount} entries. A pre-import snapshot was saved.`, 'success');
      } else if (summary.merge) {
        toast(
          `Merged: ${summary.merge.added} added, ${summary.merge.updated} updated, ${summary.merge.skipped} skipped. Now ${summary.entryCount} entries.`,
          'success',
        );
      }
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Import failed');
      toast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const totalSnapshotsSize = useMemo(() => snapshots.reduce((s, x) => s + x.sizeBytes, 0), [snapshots]);
  const backupReminder = computeBackupReminder({
    lastBackupAtMs: lastBackupMs,
    nonEmptyEntryCount: getNonEmptyEntryCount(entries),
    nowMs: Date.now(),
  });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings &amp; backups</h1>
          <p className="page-subtitle">Start year, appearance, backups, and data.</p>
        </div>
      </div>

      <div className="settings-grid">
        {/* FIVE-YEAR SPAN */}
        <section className="settings-card" aria-labelledby="span-heading">
          <div className="settings-card-head">
            <h2 id="span-heading">Five-Year Log start year</h2>
            <p>
              Which five years the Five-Year Log shows by default. Shift temporarily on the Log with −5 / +5.
            </p>
          </div>
          <div className="preset-options">
            {presetList.map((item) => {
              const span = computeSpan(item.preset, item.preset === 'custom' ? Number(customYearInput) || settings.customStartYear : settings.customStartYear);
              return (
                <button
                  key={item.preset}
                  type="button"
                  className={`preset-option ${settings.spanPreset === item.preset ? 'active' : ''}`}
                  onClick={() => {
                    updateSettings({
                      spanPreset: item.preset,
                      ...(item.preset === 'custom' ? { customStartYear: Number(customYearInput) || thisYear - 4 } : {}),
                    });
                  }}
                  aria-pressed={settings.spanPreset === item.preset}
                >
                  <span className="preset-option-years">{span.label}</span>
                  <span className="preset-option-title">{item.title}</span>
                  <span className="preset-option-desc">{item.desc}</span>
                </button>
              );
            })}
          </div>
          {settings.spanPreset === 'custom' && (
            <div style={{ marginTop: 18, maxWidth: 340 }}>
              <label className="field-label" htmlFor="custom-start-year">Start year for your five-year span</label>
              <input
                id="custom-start-year"
                type="number"
                className="input"
                min={100}
                max={9995}
                value={customYearInput}
                onChange={(e) => {
                  setCustomYearInput(e.target.value);
                  const n = Number(e.target.value);
                  if (n >= 100 && n <= 9995) updateSettings({ customStartYear: Math.round(n) });
                }}
              />
              <p className="field-hint">Displays {settings.customStartYear} through {settings.customStartYear + 4} on the main page.</p>
            </div>
          )}
        </section>

        {/* WRITING & PROMPTS */}
        <section className="settings-card" aria-labelledby="writing-heading">
          <div className="settings-card-head">
            <h2 id="writing-heading">Writing, prompts &amp; weeks</h2>
            <p>Saved in SQLite — they travel with your backups.</p>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Journal name</div>
              <div className="setting-row-desc">Shown in the sidebar of your app.</div>
            </div>
            <div className="setting-row-control">
              <input
                ref={titleInputRef}
                className="input"
                value={titleDraft}
                maxLength={80}
                onChange={(e) => {
                  setTitleDraft(e.target.value);
                  updateSettings({ journalTitle: e.target.value });
                }}
                onBlur={() => {
                  const clean = titleDraft.trim() || 'My Five-Year Journal';
                  setTitleDraft(clean);
                  updateSettings({ journalTitle: clean });
                }}
                placeholder="My Five-Year Journal"
                aria-label="Journal name"
              />
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Editor feel</div>
              <div className="setting-row-desc">Spacious pages or one-line focus.</div>
            </div>
            <div className="setting-row-control">
              <div className="segmented" style={{ width: '100%' }}>
                <button type="button" className={settings.entryStyle === 'spacious' ? 'active' : ''} onClick={() => updateSettings({ entryStyle: 'spacious' })} style={{ flex: 1, justifyContent: 'center' }}>Spacious pages</button>
                <button type="button" className={settings.entryStyle === 'compact' ? 'active' : ''} onClick={() => updateSettings({ entryStyle: 'compact' })} style={{ flex: 1, justifyContent: 'center' }}>One line a day</button>
              </div>
            </div>
          </div>

          <div className="setting-row" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="setting-row-label">Daily question</div>
              <div className="setting-row-desc">
                Classic: 366 questions, the same one on each date every year. Custom: rotate your own.
              </div>
            </div>
            <div className="setting-row-control wide" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
              <select className="select" value={settings.promptMode} onChange={(e) => updateSettings({ promptMode: e.target.value as typeof settings.promptMode })} aria-label="Prompt mode">
                <option value="classic">Classic 366 recurring questions</option>
                <option value="custom">My own questions</option>
                <option value="off">Off — free writing only</option>
              </select>
              {settings.promptMode === 'custom' && (
                <div>
                  <textarea
                    className="textarea"
                    rows={4}
                    value={customPromptsText}
                    onChange={(e) => setCustomPromptsText(e.target.value)}
                    onBlur={() => updateSettings({ customPrompts: customPromptsText.split('\n').map((s) => s.trim()).filter(Boolean) })}
                    placeholder={'One question per line…\nWhat made me smile today?\nWhat did I learn?'}
                    aria-label="Your custom questions"
                  />
                  <p className="field-hint">Saved automatically when you click outside the box.</p>
                </div>
              )}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Week numbering (W1–W53)</div>
              <div className="setting-row-desc">
                ISO weeks start Monday (real W53 years); simple weeks start Jan 1.
              </div>
            </div>
            <div className="setting-row-control">
              <select className="select" value={settings.weekConvention} onChange={(e) => updateSettings({ weekConvention: e.target.value as 'iso' | 'simple' })} aria-label="Week numbering convention">
                <option value="iso">ISO-8601 (true W1–W52/53)</option>
                <option value="simple">Simple calendar weeks</option>
              </select>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Week starts on</div>
              <div className="setting-row-desc">For calendars and heatmaps.</div>
            </div>
            <div className="setting-row-control">
              <select className="select" value={settings.weekStart} onChange={(e) => updateSettings({ weekStart: e.target.value as 'monday' | 'sunday' })} aria-label="Week start day">
                <option value="monday">Monday</option>
                <option value="sunday">Sunday</option>
              </select>
            </div>
          </div>
        </section>

        {/* APPEARANCE */}
        <section className="settings-card" aria-labelledby="appearance-heading">
          <div className="settings-card-head">
            <h2 id="appearance-heading">Appearance &amp; display</h2>
            <p>Saved per device. Warm paper light and warm charcoal dark.</p>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Theme</div>
              <div className="setting-row-desc">Follow system, or lock light / dark.</div>
            </div>
            <div className="setting-row-control">
              <div className="segmented" style={{ width: '100%' }}>
                {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
                  <button key={m} type="button" className={appearance.mode === m ? 'active' : ''} onClick={() => setMode(m)} style={{ flex: 1, justifyContent: 'center', textTransform: 'capitalize' }}>
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-row" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="setting-row-label">Color theme</div>
              <div className="setting-row-desc">Click to apply to buttons, badges, and heatmap.</div>
            </div>
            <div className="setting-row-control wide" style={{ maxWidth: 520 }}>
              <div className="theme-picker-cards" role="group" aria-label="Color theme">
                {ACCENT_THEMES.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`theme-preview-card ${appearance.accent === a.id ? 'active' : ''}`}
                    style={{ ['--preview-color' as string]: a.swatch }}
                    onClick={() => setAccent(a.id)}
                    aria-pressed={appearance.accent === a.id}
                    aria-label={`${a.label} theme`}
                  >
                    <div className="theme-preview-art">
                      <span className="theme-preview-bar" />
                      <span className="theme-preview-btn">Write</span>
                      <div className="theme-preview-heat">
                        <span style={{ background: `color-mix(in srgb, ${a.swatch} 30%, var(--bg-elevated))` }} />
                        <span style={{ background: `color-mix(in srgb, ${a.swatch} 55%, var(--bg-elevated))` }} />
                        <span style={{ background: `color-mix(in srgb, ${a.swatch} 80%, var(--bg-elevated))` }} />
                        <span style={{ background: a.swatch }} />
                      </div>
                    </div>
                    <span className="theme-preview-label">{a.label}</span>
                    <span className="theme-preview-desc">{a.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Entry text size</div>
              <div className="setting-row-desc">Serif size for entry text.</div>
            </div>
            <div className="setting-row-control">
              <div className="segmented" style={{ width: '100%' }}>
                {(['small', 'medium', 'large'] as EntryFontSize[]).map((s) => (
                  <button key={s} type="button" className={appearance.fontSize === s ? 'active' : ''} onClick={() => setFontSize(s)} style={{ flex: 1, justifyContent: 'center', textTransform: 'capitalize' }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Install on your device</div>
              <div className="setting-row-desc">
                {installed
                  ? 'Fiveyearsbook is installed and running as a standalone app.'
                  : 'Install Fiveyearsbook like a regular app with its own window and icon. It also works offline once loaded.'}
              </div>
            </div>
            <div className="setting-row-control wide" style={{ justifyContent: 'flex-end' }}>
              {installed ? (
                <span className="pill pill-accent"><Check size={13} /> Installed</span>
              ) : installAvailable ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const outcome = await promptInstall();
                    if (outcome === 'accepted') toast('Installing Fiveyearsbook…', 'success');
                  }}
                >
                  Install app
                </button>
              ) : (
                <span className="field-hint" style={{ textAlign: 'right', marginTop: 0, maxWidth: 320 }}>
                  Browser menu → <strong>Install app</strong> (Chrome/Edge/Android), or <strong>Share → Add to Home Screen</strong> on iPhone/iPad.
                </span>
              )}
            </div>
          </div>
        </section>

        <VaultSettingsCard />
        <StorageHealthCard />

        <section className="settings-card" aria-labelledby="usage-counts-heading">
          <div className="settings-card-head">
            <h2 id="usage-counts-heading">Anonymous usage counts</h2>
            <p>Helps us understand how many people use Fiveyearsbook — never what they write.</p>
          </div>
          <UsageCountsRow />
        </section>

        {/* EXPORT & IMPORT */}
        <section className="settings-card" id="backups" aria-labelledby="backups-heading">
          <div className="settings-card-head">
            <h2 id="backups-heading">Export &amp; import (data ownership)</h2>
            <p>
              Inspired by Actual Budget’s portable backup model. The primary format is a <strong>.zip containing a real SQLite database</strong>, a SHA-256 checksummed manifest, and a README — readable by any SQLite tool on earth.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <span className="pill" style={{ fontSize: 12 }}>{formatLastBackupLabel(lastBackupMs)}</span>
            {lastBackupMs && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Reminders appear gently after 14 days without a backup
              </span>
            )}
          </div>
          {backupReminder.due && (
            <div className="callout callout-info" style={{ marginBottom: 18 }}>
              <ShieldCheck size={16} />
              <div>
                <strong>Worth a quick backup:</strong>{' '}
                {lastBackupMs
                  ? `It’s been ${backupReminder.daysSince} days since your last .zip backup on this browser.`
                  : 'You have journal entries here but haven’t exported a .zip backup from this browser yet.'}{' '}
                Downloading one below takes a couple of seconds and protects you if browser data is cleared.
              </div>
            </div>
          )}

          <div className="export-cards">
            <div className="export-card recommended">
              <h3>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><Database size={16} /> SQLite .zip</span>
                <span className="pill pill-accent" style={{ fontSize: 10.5 }}>Recommended</span>
              </h3>
              <p>Full database + settings. Password adds AES-256 encryption.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showExportPassword ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 36, fontSize: 13 }}
                    value={exportPassword}
                    onChange={(e) => setExportPassword(e.target.value)}
                    placeholder="Optional password (min 4 chars)"
                    autoComplete="new-password"
                    aria-label="Backup encryption password"
                  />
                  <button type="button" className="icon-btn" style={{ position: 'absolute', right: 2, top: 2, width: 30, height: 30 }} onClick={() => setShowExportPassword((s) => !s)} aria-label={showExportPassword ? 'Hide password' : 'Show password'}>
                    {showExportPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {exportPassword && (
                  <input
                    type={showExportPassword ? 'text' : 'password'}
                    className="input"
                    style={{ fontSize: 13 }}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    autoComplete="new-password"
                    aria-label="Confirm backup password"
                  />
                )}
              </div>
              {exportPassword && (
                <p className="field-hint" style={{ color: 'var(--warning)', marginTop: 0 }}>
                  <Lock size={11} style={{ display: 'inline', verticalAlign: 'middle' }} /> There is no password recovery. Store your password somewhere safe.
                </p>
              )}
              <button type="button" className="btn btn-primary" onClick={handleExportZip} disabled={exportingZip}>
                <Download size={15} /> {exportingZip ? 'Preparing…' : 'Download SQLite .zip'}
              </button>
            </div>

            <div className="export-card">
              <h3><span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><FileJson size={16} /> JSON archive</span></h3>
              <p>Entries and settings in JSON (unencrypted).</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  downloadBlob(exportJson(), `fiveyearsbook-${formatFileTimestamp()}.json`, 'application/json');
                  sendTelemetry('backup_exported', 'settings');
                  toast('JSON backup downloaded.', 'success');
                }}
              >
                <Download size={15} /> Download JSON
              </button>
            </div>

            <div className="export-card">
              <h3><span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><FileText size={16} /> Markdown .zip</span></h3>
              <p>One <code>.md</code> file per year — great for Obsidian or plain reading.</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  downloadBlob(exportMarkdown(), `fiveyearsbook-markdown-${formatFileTimestamp()}.zip`, 'application/zip');
                  sendTelemetry('backup_exported', 'settings');
                  toast('Markdown archive downloaded.', 'success');
                }}
              >
                <Download size={15} /> Download Markdown
              </button>
            </div>
          </div>

          <div className="callout callout-info" style={{ marginBottom: 22 }}>
            <ShieldCheck size={16} />
            <div>
              Imports take a safety snapshot and check integrity first.
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.sqlite,.db,.json,application/zip,application/json"
            style={{ display: 'none' }}
            onChange={(e) => void acceptFiles(e.target.files)}
          />
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void acceptFiles(e.dataTransfer.files);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            aria-label="Choose or drop a backup file to import"
          >
            <Upload size={24} style={{ color: 'var(--accent-text)' }} />
            <p>Drop a .zip, .sqlite, or .json backup here — or click to browse</p>
            <span>.zip (plain or encrypted), .sqlite, or .json</span>
          </div>
        </section>

        {/* LOCAL SNAPSHOTS */}
        <section className="settings-card" aria-labelledby="snapshots-heading">
          <div className="settings-card-head">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 id="snapshots-heading">Local snapshots</h2>
                <p>
                  Up to 20 local snapshots ({snapshots.length} · {(totalSnapshotsSize / 1024 / 1024).toFixed(1)} MB). Saved automatically before imports and erases.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={snapshotBusy}
                onClick={async () => {
                  setSnapshotBusy(true);
                  try {
                    await createLocalSnapshot('Manual snapshot');
                    toast('Local snapshot created.', 'success');
                  } catch (err) {
                    toast(err instanceof Error ? err.message : 'Snapshot failed', 'error');
                  } finally {
                    setSnapshotBusy(false);
                  }
                }}
              >
                <HardDriveDownload size={14} /> Snapshot now
              </button>
            </div>
          </div>
          {snapshots.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>No snapshots yet. Click “Snapshot now” or import a file to create your first safety net.</p>
          ) : (
            <div>
              {snapshots.slice(0, 10).map((s) => (
                <div key={s.id} className="snapshot-row">
                  <div className="snapshot-row-left">
                    <strong>{s.reason}</strong>
                    <span>
                      {new Date(s.createdAt).toLocaleString()} · {s.entryCount} entries · {(s.sizeBytes / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRestoreTarget(s.id)}>
                      <RotateCcw size={12} /> Restore
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={async () => {
                        await removeSnapshot(s.id);
                        toast('Snapshot deleted.', 'info');
                      }}
                      aria-label="Delete snapshot"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SAMPLE DATA & DANGER ZONE */}
        <section className="settings-card" aria-labelledby="explore-heading">
          <div className="settings-card-head">
            <h2 id="explore-heading">Explore &amp; reset</h2>
            <p>Curious how a full five-year spread feels? Load a clearly-tagged sample journal — your own entries are never touched.</p>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-row-label">{hasSampleData ? 'Sample journal is loaded' : 'Load sample journal'}</div>
              <div className="setting-row-desc">
                {hasSampleData
                  ? `${sampleCount} sample entries are currently mixed into your views. Remove them in one click — they are tagged with dedicated IDs and never touch your own entries.`
                  : 'Adds five years of realistic sample memories plus future notes, and sets your log to show them immediately.'}
              </div>
            </div>
            <div className="setting-row-control">
              {hasSampleData ? (
                <button
                  type="button"
                  className="btn btn-subtle"
                  onClick={async () => {
                    const n = await clearSampleJournal();
                    await refreshSnapshots();
                    toast(`Removed ${n} sample entries. Your own entries are untouched.`, 'success');
                  }}
                >
                  <Trash2 size={14} /> Remove sample entries
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const n = await loadSampleJournal();
                    await refreshSnapshots();
                    toast(`Added ${n} sample entries. Open the Five-Year Log to explore!`, 'success');
                  }}
                >
                  <Sparkles size={14} /> Load sample journal
                </button>
              )}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">App tour &amp; shortcuts</div>
              <div className="setting-row-desc">Walk through the Five-Year Log, Calendar, Insights, Memories, and Backups in a short guided tour, or view keyboard shortcuts.</div>
            </div>
            <div className="setting-row-control">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.dispatchEvent(new CustomEvent('fyb:start-tour'))}>
                  Take a tour
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.dispatchEvent(new CustomEvent('fyb:open-shortcuts'))}>
                  Shortcuts <kbd className="kbd" style={{ marginLeft: 4 }}>?</kbd>
                </button>
              </div>
            </div>
          </div>

          <div className="setting-row" style={{ borderTop: '1px solid var(--danger-soft)', marginTop: 8, paddingTop: 18 }}>
            <div>
              <div className="setting-row-label" style={{ color: 'var(--danger)' }}>Erase all journal entries</div>
              <div className="setting-row-desc">Deletes entries on this device. Safety snapshot saved first — download a .zip backup too.</div>
            </div>
            <div className="setting-row-control">
              <button type="button" className="btn btn-danger" onClick={() => { setEraseConfirmText(''); setEraseModalOpen(true); }}>
                <Trash2 size={14} /> Erase all entries
              </button>
            </div>
          </div>
        </section>
        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
          Fiveyearsbook v{APP_VERSION} · Local-first · No cloud sync (move devices via .zip merge)
        </p>
      </div>

      {/* IMPORT MODAL */}
      <Modal
        open={importModalOpen}
        onClose={() => { if (!importBusy) { setImportModalOpen(false); setPendingFile(null); } }}
        title="Import backup"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => { setImportModalOpen(false); setPendingFile(null); }} disabled={importBusy}>
              Cancel
            </button>
            <button
              type="button"
              className={importMode === 'replace' ? 'btn btn-danger' : 'btn btn-primary'}
              onClick={handleConfirmImport}
              disabled={importBusy || !preview || (importMode === 'replace' && preview.entries.length === 0)}
            >
              {importBusy
                ? 'Working…'
                : importMode === 'replace'
                  ? `Replace with ${preview?.entries.length ?? 0} entries`
                  : `Merge into my journal`}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
          File: <strong style={{ color: 'var(--text)' }}>{pendingFile?.name}</strong>
        </p>

        {pendingFile?.encrypted && !preview && (
          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="import-password">This backup is password-encrypted</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="import-password"
                type="password"
                className="input"
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                placeholder="Enter backup password"
                onKeyDown={(e) => { if (e.key === 'Enter' && importPassword) void runPreview(pendingFile, importPassword); }}
              />
              <button type="button" className="btn btn-primary" disabled={!importPassword || importBusy} onClick={() => runPreview(pendingFile, importPassword)}>
                Unlock
              </button>
            </div>
            {previewError && <p style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 8 }}>{previewError}</p>}
          </div>
        )}

        {importBusy && !preview && !pendingFile?.encrypted && (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Checking SQLite integrity and reading preview…</p>
        )}

        {previewError && !pendingFile?.encrypted && (
          <div className="callout callout-warn" style={{ marginBottom: 16 }}>
            <AlertTriangle size={16} /> <span>{previewError}</span>
          </div>
        )}

        {preview && (
          <div>
            <div className="preview-stats-grid">
              <div className="preview-stat-box">
                <strong>{preview.entries.length}</strong>
                <span>Entries in file</span>
              </div>
              <div className="preview-stat-box">
                <strong>{preview.overlappingDates}</strong>
                <span>Days you also have</span>
              </div>
              <div className="preview-stat-box">
                <strong style={{ fontSize: 16 }}>{preview.dateRange.min ? `${preview.dateRange.min.slice(0, 4)}–${preview.dateRange.max?.slice(0, 4)}` : '—'}</strong>
                <span>Years covered</span>
              </div>
            </div>
            {pendingFile?.encrypted && (
              <div style={{ marginBottom: 14 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>
                  <Lock size={12} /> Re-enter password
                </button>
              </div>
            )}

            <div className="radio-cards">
              <label className={`radio-card ${importMode === 'merge' ? 'selected' : ''}`}>
                <input type="radio" name="import-mode" checked={importMode === 'merge'} onChange={() => setImportMode('merge')} />
                <div>
                  <strong>Merge into current journal (recommended)</strong>
                  <span>Keeps current entries; newer edits win; exact duplicates skipped.</span>
                </div>
              </label>
              <label className={`radio-card ${importMode === 'replace' ? 'selected' : ''}`}>
                <input type="radio" name="import-mode" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} />
                <div>
                  <strong style={{ color: 'var(--danger)' }}>Replace my entire current journal</strong>
                  <span>Overwrites current entries with this file. A safety snapshot is saved first.</span>
                </div>
              </label>
            </div>

            <p className="field-hint" style={{ marginTop: 12 }}>
              <Archive size={11} style={{ display: 'inline', verticalAlign: 'middle' }} /> Preferences &amp; start-year settings from the file {importMode === 'merge' ? 'will also be applied' : 'will be restored'}.
            </p>
          </div>
        )}
      </Modal>

      {/* RESTORE SNAPSHOT MODAL */}
      <Modal
        open={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        title="Restore this snapshot?"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRestoreTarget(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={snapshotBusy}
              onClick={async () => {
                if (!restoreTarget) return;
                setSnapshotBusy(true);
                try {
                  await restoreSnapshot(restoreTarget);
                  toast('Snapshot restored. A snapshot of your previous state was also saved.', 'success');
                  setRestoreTarget(null);
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Restore failed', 'error');
                } finally {
                  setSnapshotBusy(false);
                }
              }}
            >
              {snapshotBusy ? 'Restoring…' : 'Restore snapshot'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          Your current entries and settings will be replaced with this snapshot. Fiveyearsbook automatically takes a new snapshot of your <em>current</em> state before restoring, so this action is reversible too.
        </p>
      </Modal>

      {/* ERASE MODAL */}
      <Modal
        open={eraseModalOpen}
        onClose={() => setEraseModalOpen(false)}
        title="Erase all journal entries?"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEraseModalOpen(false)}>Cancel</button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={eraseConfirmText !== 'ERASE' || snapshotBusy}
              onClick={async () => {
                setSnapshotBusy(true);
                try {
                  await clearJournal();
                  toast('All entries erased. A pre-erase snapshot is available above if you change your mind.', 'info');
                  setEraseModalOpen(false);
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not erase', 'error');
                } finally {
                  setSnapshotBusy(false);
                }
              }}
            >
              Erase everything
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          This removes <strong>{entries.length}</strong> entries from this browser. A local snapshot will be taken first, but snapshots live on the same device — for real safety,{' '}
          <strong>download a .zip backup above first.</strong>
        </p>
        <label className="field-label" htmlFor="erase-confirm-input" style={{ marginTop: 14 }}>Type ERASE to confirm</label>
        <input id="erase-confirm-input" className="input" value={eraseConfirmText} onChange={(e) => setEraseConfirmText(e.target.value)} placeholder="ERASE" />
      </Modal>
    </div>
  );
}

function UsageCountsRow() {
  const [optOut, setOptOut] = useState<boolean>(() => getTelemetryOptOut());
  const enabled = !optOut;
  const dnt = isDntActive();
  const onProdHost = isTelemetryHost();

  return (
    <div className="setting-row">
      <div>
        <div className="setting-row-label">Send anonymous usage counts</div>
        <div className="setting-row-desc">
          Sends only a small event name (page view, app open, first entry saved, backup exported, vault enabled, app installed) with a random ID kept in this browser so one device counts once per day. Never sends entry text, dates, moods, tags, or page URLs with query parameters. Your browser's Do Not Track setting is always respected.
          {dnt ? (
            <span style={{ display: 'block', marginTop: 6, color: 'var(--accent-text, #17746d)' }}>
              Do Not Track is enabled in your browser — nothing is being sent.
            </span>
          ) : !onProdHost ? (
            <span style={{ display: 'block', marginTop: 6 }}>
              Counts are only sent from the official production domains (never on localhost or mirrors).
            </span>
          ) : null}
        </div>
      </div>
      <div className="setting-row-control">
        <div className="segmented" style={{ width: '100%' }}>
          <button
            type="button"
            className={enabled ? 'active' : ''}
            aria-pressed={enabled}
            onClick={() => {
              setTelemetryOptOut(false);
              setOptOut(false);
            }}
          >
            On
          </button>
          <button
            type="button"
            className={!enabled ? 'active' : ''}
            aria-pressed={!enabled}
            onClick={() => {
              setTelemetryOptOut(true);
              setOptOut(true);
            }}
          >
            Off
          </button>
        </div>
      </div>
    </div>
  );
}

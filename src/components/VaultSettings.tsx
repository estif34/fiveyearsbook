import React, { useEffect, useState } from 'react';
import { Check, HardDrive, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useJournal } from '../context/JournalContext';
import { useToast } from '../context/ToastContext';
import { Modal } from './Modal';
import { downloadBlob, formatFileTimestamp } from '../lib/backup';
import { recordBackupCompleted } from '../lib/backupReminder';
import { formatBytes, getStorageHealth, requestPersistentStorage, type StorageHealth } from '../lib/storageHealth';

function AutoLockSelect({ value, onChange, label = 'Auto-lock timeout' }: { value: number; onChange: (n: number) => void; label?: string }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}>
      <option value={0}>Manual lock only</option>
      <option value={1}>1 minute of inactivity</option>
      <option value={5}>5 minutes of inactivity</option>
      <option value={15}>15 minutes of inactivity</option>
      <option value={30}>30 minutes of inactivity</option>
    </select>
  );
}

export function VaultSettingsCard() {
  const {
    vaultConfig,
    lockNow,
    enablePin,
    enableVault,
    changePin,
    changeVaultPassphrase,
    updateAutoLock,
    disableProtection,
    exportZip,
  } = useJournal();
  const { toast } = useToast();

  const [selected, setSelected] = useState<'vault' | 'pin'>('vault');
  const [autoLock, setAutoLock] = useState(5);
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [pass1, setPass1] = useState('');
  const [pass2, setPass2] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  // Change forms
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [disableOpen, setDisableOpen] = useState(false);

  const preBackup = async () => {
    try {
      const zip = await exportZip();
      downloadBlob(zip, `fiveyearsbook-${formatFileTimestamp()}-pre-vault.zip`, 'application/zip');
      recordBackupCompleted();
      toast('Pre-vault .zip backup downloaded — keep it somewhere safe.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Backup failed', 'error');
    }
  };

  const handleEnablePin = async () => {
    setSetupError(null);
    if (pin1 !== pin2) {
      setSetupError('PIN and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await enablePin(pin1, autoLock);
      setPin1('');
      setPin2('');
      toast('PIN lock enabled. Use Lock in the top bar to lock immediately.', 'success');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not enable PIN lock');
    } finally {
      setBusy(false);
    }
  };

  const handleEnableVault = async () => {
    setSetupError(null);
    if (pass1 !== pass2) {
      setSetupError('Passphrase and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await enableVault(pass1, autoLock);
      setPass1('');
      setPass2('');
      setAck(false);
      toast('Encrypted vault enabled — your database is now AES-256 encrypted at rest.', 'success');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not enable encrypted vault');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async () => {
    setBusy(true);
    setSetupError(null);
    try {
      await changePin(curPin, newPin);
      setCurPin('');
      setNewPin('');
      toast('PIN changed.', 'success');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not change PIN');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePass = async () => {
    setSetupError(null);
    if (newPass !== newPass2) {
      setSetupError('New passphrase and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await changeVaultPassphrase(newPass);
      setNewPass('');
      setNewPass2('');
      toast('Passphrase updated — database and snapshots re-encrypted.', 'success');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not change passphrase');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-card" aria-labelledby="lock-heading">
      <div className="settings-card-head">
        <h2 id="lock-heading">Lock &amp; encryption</h2>
        <p>Protect your journal on shared devices — with a quick PIN screen lock or full AES-256 encryption at rest.</p>
      </div>

      {vaultConfig.mode === 'off' ? (
        <>
          <div className="preset-options" style={{ marginBottom: 20 }}>
            <button
              type="button"
              className={`preset-option ${selected === 'vault' ? 'active' : ''}`}
              onClick={() => { setSelected('vault'); setSetupError(null); }}
              aria-pressed={selected === 'vault'}
            >
              <span className="preset-option-years" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={13} /> Recommended
              </span>
              <span className="preset-option-title">Encrypted vault</span>
              <span className="preset-option-desc">Encrypts the SQLite database itself on disk with AES-256-GCM and a passphrase.</span>
            </button>
            <button
              type="button"
              className={`preset-option ${selected === 'pin' ? 'active' : ''}`}
              onClick={() => { setSelected('pin'); setSetupError(null); }}
              aria-pressed={selected === 'pin'}
            >
              <span className="preset-option-years" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Lock size={13} /> Quick lock
              </span>
              <span className="preset-option-title">PIN lock screen</span>
              <span className="preset-option-desc">Locks the screen behind a PIN. Data on disk is not encrypted.</span>
            </button>
          </div>

          <div className="setting-row" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="setting-row-label">{selected === 'vault' ? 'Encrypted vault setup' : 'PIN lock setup'}</div>
              <div className="setting-row-desc">
                {selected === 'vault'
                  ? 'Passphrase unlocks the database on this device after startup or auto-lock.'
                  : 'Quick PIN to prevent casual glances on a shared screen.'}
              </div>
            </div>
            <div className="setting-row-control wide" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
              {selected === 'vault' ? (
                <>
                  <input
                    type="password"
                    className="input"
                    value={pass1}
                    onChange={(e) => setPass1(e.target.value)}
                    placeholder="Vault passphrase (8+ characters)"
                    autoComplete="new-password"
                    aria-label="Vault passphrase"
                  />
                  <input
                    type="password"
                    className="input"
                    value={pass2}
                    onChange={(e) => setPass2(e.target.value)}
                    placeholder="Confirm passphrase"
                    autoComplete="new-password"
                    aria-label="Confirm vault passphrase"
                  />
                  <AutoLockSelect value={autoLock} onChange={setAutoLock} label="Auto-lock timeout" />
                  <div className="callout callout-warn" style={{ marginTop: 4 }}>
                    <ShieldAlert size={16} />
                    <div>
                      <strong>No passphrase recovery.</strong> If you forget it, you can only restore from a .zip backup file. Export a backup before enabling.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={preBackup} disabled={busy}>
                      Download .zip backup first
                    </button>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 3 }} aria-label="Acknowledge no recovery" />
                    <span>I understand forgetting my passphrase cannot be undone without a backup file.</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleEnableVault}
                    disabled={busy || pass1.length < 8 || pass1 !== pass2 || !ack}
                  >
                    {busy ? 'Encrypting…' : 'Enable encrypted vault'}
                  </button>
                </>
              ) : (
                <>
                  <input
                    type="password"
                    className="input"
                    value={pin1}
                    onChange={(e) => setPin1(e.target.value)}
                    placeholder="PIN (4+ characters)"
                    autoComplete="new-password"
                    aria-label="New PIN"
                  />
                  <input
                    type="password"
                    className="input"
                    value={pin2}
                    onChange={(e) => setPin2(e.target.value)}
                    placeholder="Confirm PIN"
                    autoComplete="new-password"
                    aria-label="Confirm PIN"
                  />
                  <AutoLockSelect value={autoLock} onChange={setAutoLock} label="Auto-lock timeout" />
                  <div className="callout callout-info">
                    <Lock size={15} />
                    <span>PIN lock only hides the app screen. IndexedDB data stays unencrypted — use Encrypted Vault for full encryption.</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleEnablePin}
                    disabled={busy || pin1.length < 4 || pin1 !== pin2}
                  >
                    {busy ? 'Enabling…' : 'Enable PIN lock'}
                  </button>
                </>
              )}
              {setupError && (
                <p role="alert" style={{ color: 'var(--danger)', fontSize: 12.5, margin: 0 }}>
                  {setupError}
                </p>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            <span className="pill pill-accent" style={{ fontSize: 13, padding: '6px 12px' }}>
              {vaultConfig.mode === 'vault' ? (
                <><ShieldCheck size={14} /> Encrypted vault active — AES-256 at rest</>
              ) : (
                <><Lock size={14} /> PIN lock active</>
              )}
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void lockNow()}>
                <Lock size={13} /> Lock now
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDisableOpen(true)}>
                {vaultConfig.mode === 'vault' ? 'Turn off encryption' : 'Turn off PIN lock'}
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-row-label">Auto-lock</div>
              <div className="setting-row-desc">Locks automatically after this period without keyboard or mouse activity.</div>
            </div>
            <div className="setting-row-control">
              <AutoLockSelect value={vaultConfig.autoLockMinutes} onChange={updateAutoLock} label="Active auto-lock timeout" />
            </div>
          </div>

          {vaultConfig.mode === 'pin' ? (
            <div className="setting-row" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="setting-row-label">Change PIN</div>
                <div className="setting-row-desc">Requires your current PIN to change it.</div>
              </div>
              <div className="setting-row-control wide" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <input type="password" className="input" value={curPin} onChange={(e) => setCurPin(e.target.value)} placeholder="Current PIN" aria-label="Current PIN" autoComplete="off" />
                <input type="password" className="input" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="New PIN (4+ characters)" aria-label="Change new PIN" autoComplete="new-password" />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleChangePin} disabled={busy || !curPin || newPin.length < 4}>
                  Change PIN
                </button>
              </div>
            </div>
          ) : (
            <div className="setting-row" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="setting-row-label">Change passphrase</div>
                <div className="setting-row-desc">Re-encrypts the database and all local snapshots with a new key.</div>
              </div>
              <div className="setting-row-control wide" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <input type="password" className="input" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="New passphrase (8+ characters)" aria-label="New vault passphrase" autoComplete="new-password" />
                <input type="password" className="input" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} placeholder="Confirm new passphrase" aria-label="Confirm new vault passphrase" autoComplete="new-password" />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleChangePass} disabled={busy || newPass.length < 8 || newPass !== newPass2}>
                  Change passphrase
                </button>
              </div>
            </div>
          )}

          {setupError && (
            <p role="alert" style={{ color: 'var(--danger)', fontSize: 12.5, margin: '8px 0 0' }}>
              {setupError}
            </p>
          )}
        </>
      )}

      <Modal
        open={disableOpen}
        onClose={() => setDisableOpen(false)}
        title={vaultConfig.mode === 'vault' ? 'Turn off encryption?' : 'Turn off PIN lock?'}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDisableOpen(false)}>Cancel</button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await disableProtection();
                  setDisableOpen(false);
                  toast(vaultConfig.mode === 'vault' ? 'Encryption turned off.' : 'PIN lock turned off.', 'info');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not disable protection', 'error');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirm
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
          {vaultConfig.mode === 'vault'
            ? 'Your journal database and local snapshots will be decrypted back into plain SQLite in browser storage on this device. Exported .zip backups keep their own encryption settings.'
            : 'The PIN screen lock will be removed and the journal will open directly.'}
        </p>
      </Modal>
    </section>
  );
}

export function StorageHealthCard() {
  const { entries, snapshots, lastSavedAt } = useJournal();
  const { toast } = useToast();
  const [health, setHealth] = useState<StorageHealth | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setHealth(await getStorageHealth());
  };

  useEffect(() => {
    void refresh();
  }, []);

  const protectStorage = async () => {
    setBusy(true);
    try {
      const granted = await requestPersistentStorage();
      await refresh();
      if (granted) toast('Persistent storage granted — browser will not auto-evict your journal.', 'success');
      else toast('Browser kept storage as best-effort. Installing the app or using it regularly helps grant persistence.', 'info');
    } finally {
      setBusy(false);
    }
  };

  const nonEmptyCount = entries.filter((e) => e.content.trim()).length;

  return (
    <section className="settings-card" aria-labelledby="storage-health-heading">
      <div className="settings-card-head">
        <h2 id="storage-health-heading">Storage &amp; device safety</h2>
        <p>Your database lives in this browser’s storage. Keep eviction protection on and export backups regularly.</p>
      </div>

      <div className="setting-row">
        <div>
          <div className="setting-row-label">Browser eviction protection</div>
          <div className="setting-row-desc">
            {health?.persisted
              ? 'Persistent storage granted — browser will not automatically delete your data to free disk space.'
              : 'Best-effort storage — browser may clear IndexedDB if device storage runs critically low.'}
          </div>
        </div>
        <div className="setting-row-control">
          {health?.persisted ? (
            <span className="pill pill-accent"><Check size={13} /> Protected</span>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={protectStorage} disabled={busy || !health?.supported}>
              <HardDrive size={14} /> {busy ? 'Requesting…' : 'Protect storage'}
            </button>
          )}
        </div>
      </div>

      <div className="setting-row">
        <div>
          <div className="setting-row-label">Browser storage usage</div>
          <div className="setting-row-desc">Estimated total storage used by this site in the browser quota.</div>
        </div>
        <div className="setting-row-control">
          <span className="pill pill-mono">
            {formatBytes(health?.usageBytes ?? null)} / {formatBytes(health?.quotaBytes ?? null)}
          </span>
        </div>
      </div>

      <div className="setting-row">
        <div>
          <div className="setting-row-label">Journal contents</div>
          <div className="setting-row-desc">
            {lastSavedAt ? `Last IndexedDB write ${new Date(lastSavedAt).toLocaleTimeString()}` : 'Autosaves to IndexedDB'}
          </div>
        </div>
        <div className="setting-row-control">
          <span className="pill pill-mono">{nonEmptyCount} entries · {snapshots.length} snapshots</span>
        </div>
      </div>
    </section>
  );
}

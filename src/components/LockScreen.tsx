import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import type { ProtectionMode } from '../lib/types';
import { LogoMark } from './Logo';
import { ThemeToggle } from './Logo';

export function LockScreen({
  mode,
  onUnlock,
}: {
  mode: Exclude<ProtectionMode, 'off'>;
  onUnlock: (credential: string) => Promise<boolean>;
}) {
  const [credential, setCredential] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);

  const isPin = mode === 'pin';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credential || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await onUnlock(credential);
      if (!ok) {
        setError(isPin ? 'Incorrect PIN. Please try again.' : 'Incorrect passphrase (or vault data could not be decrypted).');
        setCredential('');
        inputRef.current?.focus();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lock-screen">
      <div style={{ position: 'fixed', top: 16, right: 16 }}>
        <ThemeToggle />
      </div>
      <div className="lock-card card">
        <div className="lock-logo">
          <LogoMark size={48} />
        </div>
        <div className="lock-icon-ring">
          {isPin ? <Lock size={20} /> : <ShieldCheck size={20} />}
        </div>
        <h1 className="lock-title">{isPin ? 'Journal locked' : 'Encrypted vault locked'}</h1>
        <p className="lock-sub">
          {isPin
            ? 'Enter your PIN to open Fiveyearsbook.'
            : 'Enter your vault passphrase to decrypt and open your journal.'}
        </p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="lock-credential-input">
            {isPin ? 'PIN' : 'Passphrase'}
          </label>
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <input
              ref={inputRef}
              id="lock-credential-input"
              type={show ? 'text' : 'password'}
              className="input"
              style={{ paddingRight: 40, fontSize: 16 }}
              value={credential}
              onChange={(e) => setCredential(e.target.value)}
              autoComplete="off"
              inputMode={isPin ? 'text' : 'text'}
              placeholder={isPin ? 'Enter PIN' : 'Enter passphrase'}
              disabled={busy}
            />
            <button
              type="button"
              className="icon-btn"
              style={{ position: 'absolute', right: 3, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32 }}
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide input' : 'Show input'}
              tabIndex={-1}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {error && (
            <p className="lock-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} disabled={!credential || busy}>
            {busy ? 'Unlocking…' : 'Unlock'}
          </button>
        </form>
        <p className="lock-note">
          {isPin
            ? 'PIN lock protects against casual viewing on this device. For full AES-256 encryption of stored data, enable the Encrypted Vault in Settings.'
            : 'Your journal database is AES-256-GCM encrypted at rest on this device. Passphrases cannot be recovered — restore from an exported backup if forgotten.'}
        </p>
      </div>
    </div>
  );
}

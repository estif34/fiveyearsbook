# Privacy & security

Fiveyearsbook is **local-first**: your journal is stored on your device, not on our servers. This page explains what stays local, what encryption is available, and what the optional anonymous usage counts do and do not collect.

## What stays on your device

- Your journal is a real **SQLite 3 database** running in WebAssembly (`sql.js`) in your browser, saved to **IndexedDB** (`src/lib/storage.ts`).
- **Journal entries, prompts, tags, moods, journal name, dates, and word counts are never uploaded.** There is no account system and no cloud sync of entries.
- Journal settings that affect writing (start year, layout, prompt mode) travel inside your SQLite backups so moving devices keeps your preferences.
- Moving to another device is explicit: export a `.zip` backup and import it on the new device (**Merge** or **Replace**).

> [!IMPORTANT]
> Because there is no server-side copy of your journal, **backups are your responsibility**. Export `.zip` files regularly and keep copies on other storage. If you clear browser site data without a backup, Fiveyearsbook cannot recover your entries.

## Encryption, lock, and backups

- **Encrypted Vault (AES-256-GCM):** encrypts the SQLite database itself at rest in IndexedDB with a passphrase-derived key (PBKDF2-SHA-256, 310,000 iterations) before writing to disk. Decryption success proves the passphrase via the GCM authentication tag — no password hash is stored for vault mode.
- **PIN lock:** optional screen lock behind a PIN. It prevents casual viewing on a shared device but does **not** encrypt data on disk — use Encrypted Vault for encryption at rest.
- **Vault setup safeguards:** enabling Encrypted Vault creates a pre-vault local snapshot, re-encrypts rolling snapshots, writes the encrypted SQLite file, and verifies an encryption/decryption round-trip before finishing.
- **Passphrase recovery warning:** encrypted vaults and encrypted `.zip` backups have **no password recovery**. If you forget the passphrase, you can only restore from an earlier unencrypted or passphrase-known backup.
- **Local snapshots & backups:** `.zip` backups contain a real SQLite database plus a SHA-256 manifest, optionally encrypted with AES-256-GCM. Up to 20 rolling snapshots are kept locally; 14-day backup reminders are computed locally from your last-backup timestamp.
- **Offline PWA & service worker:** the service worker precaches only static app assets (HTML, JS, CSS, WASM, icons, Google Fonts) to run offline. It never intercepts `/api/*` requests or `/stats`, and never uploads database bytes anywhere.

## Anonymous usage counts (how the owner measures usage)

Because Fiveyearsbook has **no accounts or sign-in**, there are no logins to count. On the official production deployment, the site owner measures anonymous usage so they know roughly how many people open the app, start writing, and use features.

### Exact events collected

Only event names from this fixed allowlist are accepted by the server — anything else is rejected with HTTP 400:

| Event | When it is sent |
| --- | --- |
| `page_view` | A page or tab is opened in the SPA. The route is reduced to one of `landing`, `docs`, `log`, `calendar`, `insights`, `memories`, `search`, `settings`, `print`, or `other`. |
| `active_day` | At most once per UTC calendar day per browser, so daily active devices can be counted. |
| `app_opened` | Once per browser tab session when an app page (Five-Year Log, Calendar, etc.) is opened. |
| `first_entry` | **Once per browser**, the first time a non-sample journal entry is saved. Never sent for sample journal entries. |
| `backup_exported` | After you successfully download a `.zip`, JSON, or Markdown backup. |
| `vault_enabled` | After an Encrypted Vault is successfully enabled and verified. |
| `pwa_installed` | When the browser fires `appinstalled` for the PWA. |

### What is never sent

- **No entry text**, question text, tags, moods, word counts, or journal title.
- **No personal dates:** URLs and query strings are never sent — only the coarse route group (for example `log`, never `?date=2027-01-01` or `?date=` values).
- **No cookies and no cross-site tracking.** Requests use `credentials: 'omit'`.
- **No IP addresses stored.** The Worker derives only a **2-letter country code** from Cloudflare's edge metadata (`request.cf.country`).

### How a "user" is counted

Each reporting browser generates one random UUID (`crypto.randomUUID()`) and stores it in `localStorage` under `fyb.telemetry.vid.v1`. The dashboard deduplicates with `COUNT(DISTINCT vid)` to estimate active devices per day and in a window. Without accounts, a device identifier counts **browsers/installations**, not verified people — one person using both a phone and a laptop is counted as two devices.

### Where data is stored & retention

Events are written to a **Cloudflare D1** SQLite table (`telemetry_events`) with columns `day`, `ts`, `host`, `event`, `route`, `vid`, and `country` — nothing else. Tables are created automatically by the Worker, and rows older than **400 days** are pruned automatically so tables stay small.

### How reporting is controlled

Usage counts run silently in the background on the official production sites (there is no toggle for them in the app's Settings). They are controlled by:

1. **Browser Do Not Track:** enable **Do Not Track** in your browser settings. Fiveyearsbook checks `navigator.doNotTrack` and sends nothing when it is on. Anyone who saved an opt-out flag in `localStorage` under an earlier build (`fyb.telemetry.optOut.v1`) also stays opted out.
2. **Self-hosting / compiling:** build with `VITE_TELEMETRY=off` to disable reporting in code for your deployment.

The random ID is stored only in your browser's `localStorage` (`fyb.telemetry.vid.v1`); clearing site data in your browser removes it.

Additional guarantees:

- Usage requests are only ever attempted on the official hosts `fiveyearsbook.com`, `www.fiveyearsbook.com`, and `app.fiveyearsbook.com`. They are never sent from `localhost`, preview deployments, or GitHub Pages mirrors.
- Turning counts off does not affect any journal feature, backup, encryption, or offline mode — the app works 100% identically either way.

## Owner dashboard access

The `/stats` dashboard and `/api/stats` JSON endpoint require HTTP Basic Auth with username `admin` and the `STATS_PASSWORD` secret configured on the Cloudflare Worker. If `STATS_PASSWORD` is not set on the server, both routes return **404** so the dashboard is completely hidden.

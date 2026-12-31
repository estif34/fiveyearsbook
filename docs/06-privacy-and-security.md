# Privacy & security

You asked an insightful question when proposing SQLite `.zip` exports: *"It feels secure. I don't know how secure it is."*

That instinct is worth unpacking honestly. SQLite `.zip` gives you **portability and verifiability** — it feels secure because your memories live in a solid, self-contained file you can hold. Whether your data is **confidential** (nobody else can read it) depends on **where you keep that file** and whether you **encrypt it with a password**.

This chapter explains the exact security model, what protects you, and what does not.

---

## 1. Local-first privacy (zero server database)

Fiveyearsbook runs entirely in your browser. There is no API server, no cloud database, no authentication service, and no analytics or ad tracking.

- Your live journal is a SQLite database in memory, persisted to your browser's **IndexedDB** under database name `fiveyearsbook-storage`.
- Whoever controls your browser profile on that computer can open DevTools and read IndexedDB — **local-first is privacy from cloud breaches and the app maker, not from someone sitting at your unlocked computer**.
- On a shared family computer, use your operating system's separate user accounts and screen lock. Any local-first app (password managers excepted) has this property.
- Private/incognito browser windows typically wipe IndexedDB when all private windows close. Do not use a private window for your real journal.

## 2. Encryption on exported backups

When you enter a password in **Settings → Export → SQLite .zip**, Fiveyearsbook encrypts the **entire SQLite database file** before it is put inside the `.zip` (`src/lib/crypto.ts`).

### Exact cryptography parameters

| Step | Detail |
| --- | --- |
| Key derivation function | **PBKDF2 with HMAC-SHA-256** |
| Iterations | **310,000** (aligned with OWASP guidance for PBKDF2-SHA256 at time of writing) |
| Salt | **16 bytes (128 bits)** from `crypto.getRandomValues` — freshly generated for **every single export**, even with the same password |
| Cipher | **AES-256-GCM** (256-bit key, authenticated encryption with 128-bit authentication tag) |
| IV / nonce | **12 bytes (96 bits)** from `crypto.getRandomValues` — fresh per export |
| Encoding in manifest | Salt and IV stored as Base64 strings in `manifest.json` → `cipher.saltB64` and `cipher.ivB64` |

### Why AES-GCM + checksums are strong together

1. **AES-GCM is authenticated encryption.** Decrypting with the wrong password (or with a ciphertext byte modified by even 1 bit) causes WebCrypto to reject with an authentication failure — never garbage plaintext. Fiveyearsbook turns that into a clear message: *"Incorrect password or damaged encrypted backup."*
2. **The checksum verifies identity after decryption.** `manifest.json` also stores the SHA-256 of the original plaintext SQLite database. After decryption succeeds, Fiveyearsbook hashes the decrypted bytes and verifies they match. That catches truncated files or manifest mismatches.
3. **Before decryption, nothing inside `.enc` leaks your content.** File size and entry date-range metadata in `manifest.json` (`entryCount`, `dateRange`) are visible to someone holding the zip even when encrypted. If you consider entry count or year range sensitive, know that those summary fields are in plaintext in the manifest.

> [!CAUTION]
> **Passwords are unrecoverable.** There is no password reset email because there are no accounts and we never see your password. If you forget the password to an encrypted `.zip` backup, neither you nor Fiveyearsbook can decrypt that file. Keep a password manager entry or a written note stored safely.

## 3. In-app rendering & XSS protection

Diary entries are deeply personal text, and backups can come from other people. Fiveyearsbook prevents cross-site scripting (XSS) by construction:

- **React escapes all entry content by default.** `<script>` or `<img onerror=…>` typed into a journal entry renders as harmless literal characters, never executable HTML.
- **Zero `dangerouslySetInnerHTML`** is used anywhere in the codebase — including search highlighting (search terms are split and wrapped in React `<mark>` elements, never interpolated into HTML strings).
- **DOCS Markdown rendering uses `react-markdown` without `rehype-raw`.** Raw HTML inside `.md` documents is ignored rather than executed. External links in documentation open with `rel="noreferrer"` to prevent reverse-tabnabbing.

## 4. Availability & durability (protecting against loss)

Security also means your data is still there tomorrow. Fiveyearsbook layers four safeguards:

| Layer | What it protects against | What it does not protect against |
| --- | --- | --- |
| **Debounced autosave + pagehide flush** | Browser crashes mid-session; closing laptop immediately after writing | Device loss or disk failure before save |
| **localStorage drafts for open editors** | Closing a tab before pressing Save on a half-written new entry | Clearing site data |
| **Cross-tab `BroadcastChannel` sync** | Overwriting a newer save from a second open tab | Simultaneous conflicting edits on two different devices |
| **20 rolling IndexedDB snapshots** | Bad merges, mistaken Replace imports, accidental erases | Clearing browser storage, device theft, SSD failure |

Because snapshots and live data live on the same machine, **offline `.zip` backups are essential**.

### Recommended 3-2-1 backup habit for a diary

The classic 3-2-1 rule works beautifully for journals:

1. **3 copies** of your data: live journal in the browser + two exported `.zip` backups.
2. **2 different kinds of storage**: for example your laptop SSD and an external USB drive (or two different cloud drives).
3. **1 copy off-site**: a different physical location or a reputable cloud storage account — **password-encrypted**.

A practical monthly ritual:

1. Open **Settings → Backups**.
2. Enter a strong passphrase you store in a password manager (8+ characters minimum enforced; 12–20 characters strongly recommended).
3. Download the encrypted `.zip` to an external drive and/or your cloud folder of choice.
4. Keep previous months' backups instead of overwriting the only copy — an older backup protects you from ransomware and from discovering a mistake weeks later.

## 5. Verifying our claims yourself

Because Fiveyearsbook is open source (MIT), you do not have to take any of this on faith:

- **Inspect network traffic:** open browser DevTools → **Network**, reload Fiveyearsbook, and write an entry. You will see zero requests carrying your journal text (only static assets on first load).
- **Read the persistence code:** `src/lib/storage.ts` writes to IndexedDB; `src/lib/backup.ts` builds `.zip` files locally with `fflate`; `src/lib/crypto.ts` calls only `crypto.subtle` locally.
- **Run offline after first load:** once `dist/` assets (and `sql-wasm.wasm`) are cached or served locally, the application works entirely offline. Font fallbacks (Georgia, system sans, monospace) also apply automatically if Google Fonts is unreachable.
- **Verify your exported database:** unzip and run `sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"` yourself (see [Backups & data](05-backups-and-data.md)).

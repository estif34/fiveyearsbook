#!/usr/bin/env node
/**
 * Fiveyearsbook backup verifier
 *
 * Verifies a Fiveyearsbook .zip export (or a bare .sqlite file) using the real
 * `sqlite3` command-line tool — completely independent of the browser app.
 *
 * Usage:
 *   node scripts/verify-sqlite-export.mjs <path-to-backup.zip|fiveyearsbook.sqlite>
 *
 * Checks:
 *   1. Zip structure (manifest.json + SQLite database present)
 *   2. SHA-256 checksum against manifest.json (for unencrypted backups)
 *   3. `sqlite3` PRAGMA integrity_check == ok
 *   4. Entry count matches manifest.json
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';

function fail(msg) {
  console.error(`✗ Verification failed: ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (!args.length || args[0] === '--help' || args[0] === '-h') {
  console.log(`Fiveyearsbook backup verifier

Usage:
  node scripts/verify-sqlite-export.mjs <backup.zip | fiveyearsbook.sqlite>

Requires the 'sqlite3' CLI to be installed for integrity & row-count checks.
Encrypted backups cannot be checked with sqlite3 directly — import them in the app with your password.`);
  process.exit(args.length ? 0 : 1);
}

const target = path.resolve(args[0]);
if (!fs.existsSync(target)) fail(`File not found: ${target}`);

let sqlite3Available = true;
try {
  execFileSync('sqlite3', ['--version'], { stdio: 'ignore' });
} catch {
  sqlite3Available = false;
}

const raw = new Uint8Array(fs.readFileSync(target));
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fyb-verify-'));

try {
  let sqliteBytes;
  let manifest = null;
  const isSqliteHeader = raw.length >= 16 && Buffer.from(raw.subarray(0, 15)).toString('ascii') === 'SQLite format 3';

  if (isSqliteHeader) {
    console.log('• Detected a bare SQLite 3 database file (no zip container).');
    sqliteBytes = raw;
  } else {
    let files;
    try {
      files = unzipSync(raw);
    } catch {
      fail('Not a valid zip archive and not a SQLite 3 file.');
    }
    if (files['manifest.json']) {
      manifest = JSON.parse(strFromU8(files['manifest.json']));
      console.log(`• manifest.json: format=${manifest.format}, formatVersion=${manifest.formatVersion}, encrypted=${Boolean(manifest.encrypted)}`);
    }
    const dbKey =
      manifest?.files?.database ||
      Object.keys(files).find((k) => k.endsWith('.sqlite') || k.endsWith('.db') || k.endsWith('.sqlite.enc'));

    if (!dbKey || !files[dbKey]) fail('No SQLite database found inside the zip archive.');

    if (manifest?.encrypted || dbKey.endsWith('.enc')) {
      console.log('• This backup is password-encrypted (AES-256-GCM).');
      console.log('  ✓ Zip structure and manifest.json are readable.');
      console.log('  ✓ To verify contents, import this .zip into Fiveyearsbook with your password (use a throwaway browser profile if you want to inspect safely).');
      process.exit(0);
    }
    sqliteBytes = files[dbKey];

    if (manifest?.files?.checksumSha256) {
      const actualHash = crypto.createHash('sha256').update(sqliteBytes).digest('hex');
      if (actualHash !== manifest.files.checksumSha256) {
        fail(`SHA-256 mismatch! Expected ${manifest.files.checksumSha256}, got ${actualHash}. File may be corrupted or altered.`);
      }
      console.log('✓ SHA-256 checksum matches manifest.json');
    }
  }

  const dbPath = path.join(tmpDir, 'fiveyearsbook.sqlite');
  fs.writeFileSync(dbPath, sqliteBytes);

  if (!sqlite3Available) {
    console.log('! sqlite3 CLI is not installed — skipped PRAGMA integrity_check and entry count verification.');
    console.log('  Install sqlite3 (e.g. `sudo apt install sqlite3` or `brew install sqlite`) to run full checks.');
    process.exit(0);
  }

  const integrity = execFileSync('sqlite3', [dbPath, 'PRAGMA integrity_check;'], { encoding: 'utf8' }).trim();
  if (integrity !== 'ok') fail(`PRAGMA integrity_check returned: ${integrity}`);
  console.log('✓ sqlite3 PRAGMA integrity_check = ok');

  const count = Number(execFileSync('sqlite3', [dbPath, "SELECT COUNT(*) FROM entries WHERE TRIM(content) != '';"], { encoding: 'utf8' }).trim());
  console.log(`✓ SQLite entries table readable — ${count} non-empty ${count === 1 ? 'entry' : 'entries'}`);

  if (manifest && typeof manifest.entryCount === 'number') {
    if (manifest.entryCount !== count) {
      fail(`manifest.json claims ${manifest.entryCount} entries, but SQLite contains ${count}.`);
    }
    console.log('✓ Entry count matches manifest.json');
  }

  const range = execFileSync('sqlite3', [dbPath, "SELECT COALESCE(MIN(date),''), COALESCE(MAX(date),'') FROM entries WHERE TRIM(content) != '';"], { encoding: 'utf8' }).trim();
  if (range) {
    const [min, max] = range.split('|');
    if (min) console.log(`✓ Date range in database: ${min} → ${max}`);
  }

  console.log('\n✔ Backup verified successfully. Your memories are intact and readable by standard SQLite.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

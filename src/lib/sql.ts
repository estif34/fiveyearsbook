import initSqlJs, { type SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

let sqlPromise: Promise<SqlJsStatic> | null = null;

/** Singleton loader for the SQLite WASM engine (works in browser and Node/Vitest). */
export function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const isNode = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';
    sqlPromise = initSqlJs({
      locateFile: (file: string) => {
        if (isNode) return `node_modules/sql.js/dist/${file}`;
        return wasmUrl;
      },
    });
  }
  return sqlPromise;
}

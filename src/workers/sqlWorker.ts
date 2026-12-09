/// <reference lib="webworker" />
import { getPackAssetResponse } from '../packs/packStore';
import type { RawDiagnostic } from '../types/ide';

let baseOrigin = self.location.origin && self.location.origin !== 'null' ? self.location.origin : '';

interface SqlWorkerRequest {
  code: string;
  compileOnly: boolean;
  origin?: string;
}

interface SqlJsDatabase {
  exec: (sql: string) => Array<{ columns: string[]; values: unknown[][] }>;
  close: () => void;
}

interface SqlJsStatic {
  Database: new () => SqlJsDatabase;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function loadAssetFromCache(pathname: string): Promise<Response> {
  const cached = await getPackAssetResponse(pathname, baseOrigin || self.location.origin);
  if (cached) return cached;
  throw new Error(
    `Offline pack asset '${pathname}' is not cached yet. Download the SQL (SQLite) Pack in Offline Packs first.`
  );
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = (async () => {
      const [jsRes, wasmRes] = await Promise.all([
        loadAssetFromCache('/packs/sql/sql-wasm.js'),
        loadAssetFromCache('/packs/sql/sql-wasm.wasm'),
      ]);
      const jsText = await jsRes.text();
      const wasmBinary = new Uint8Array(await wasmRes.arrayBuffer());

      // Evaluate UMD sql-wasm.js cleanly inside the worker
      const moduleObj = { exports: {} as unknown };
      const fn = new Function('module', 'exports', `${jsText}\nreturn module.exports || initSqlJs;`);
      const initSqlJs = fn(moduleObj, moduleObj.exports) as (opts: {
        wasmBinary: Uint8Array;
      }) => Promise<SqlJsStatic>;

      return await initSqlJs({ wasmBinary });
    })();
  }
  return sqlPromise;
}

function formatSqlTable(columns: string[], rows: unknown[][]): string {
  const strRows = rows.map((r) => r.map((v) => (v === null || v === undefined ? 'NULL' : String(v))));
  const widths = columns.map((c, idx) => {
    let maxW = c.length;
    for (const r of strRows) {
      if ((r[idx]?.length ?? 0) > maxW) maxW = r[idx].length;
    }
    return Math.min(maxW, 40);
  });

  const sep = `+${widths.map((w) => '-'.repeat(w + 2)).join('+')}+`;
  const fmtRow = (cells: string[]) =>
    `| ${cells
      .map((cell, idx) => {
        const s = cell.length > widths[idx] ? `${cell.slice(0, widths[idx] - 1)}…` : cell;
        return s.padEnd(widths[idx], ' ');
      })
      .join(' | ')} |`;

  const lines = [sep, fmtRow(columns), sep];
  for (const r of strRows) lines.push(fmtRow(r));
  lines.push(sep);
  lines.push(`(${rows.length} row${rows.length === 1 ? '' : 's'})`);
  return lines.join('\n');
}

function splitSqlStatements(sql: string): Array<{ stmt: string; startLine: number }> {
  const result: Array<{ stmt: string; startLine: number }> = [];
  let cur = '';
  let startLine = 1;
  let line = 1;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        line++;
      }
      continue;
    }

    if (!inSingle && !inDouble && ch === '-' && next === '-') {
      inLineComment = true;
      i++;
      continue;
    }

    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;

    if (cur.trim().length === 0 && !/\s/.test(ch)) {
      startLine = line;
    }

    if (ch === ';' && !inSingle && !inDouble) {
      if (cur.trim().length > 0) {
        result.push({ stmt: `${cur.trim()};`, startLine });
      }
      cur = '';
    } else {
      cur += ch;
    }

    if (ch === '\n') line++;
  }

  if (cur.trim().length > 0) {
    result.push({ stmt: cur.trim(), startLine });
  }
  return result;
}

self.onmessage = async (event: MessageEvent<SqlWorkerRequest>) => {
  if (!event.data || (event.data as { type?: string }).type === 'cf-asset-response') return;
  const req = event.data;
  if (req.origin) baseOrigin = req.origin;
  const startTime = performance.now();
  let stdout = '';

  try {
    self.postMessage({ type: 'status', message: 'Loading SQLite WebAssembly engine...' });
    const SQL = await getSqlJs();
    const db = new SQL.Database();

    const statements = splitSqlStatements(req.code);
    if (statements.length === 0) {
      db.close();
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: !req.compileOnly,
          exitCode: 0,
          stdout: '',
          stderr: '',
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics: [],
        },
      });
      return;
    }

    const outputs: string[] = [];
    for (const item of statements) {
      try {
        const res = db.exec(item.stmt);
        if (!req.compileOnly) {
          for (const table of res) {
            outputs.push(formatSqlTable(table.columns, table.values));
          }
        }
      } catch (err) {
        db.close();
        const msg = err instanceof Error ? err.message : String(err);
        const diag: RawDiagnostic = {
          severity: 'error',
          line: item.startLine,
          column: 1,
          message: msg,
          raw: `SQLite error near line ${item.startLine}: ${msg}`,
        };
        self.postMessage({
          type: 'done',
          result: {
            compiled: false,
            ran: false,
            exitCode: 1,
            stdout: '',
            stderr: diag.raw,
            executionTimeSec: (performance.now() - startTime) / 1000,
            rawDiagnostics: [diag],
          },
        });
        return;
      }
    }

    db.close();

    if (!req.compileOnly) {
      stdout = outputs.length > 0 ? `${outputs.join('\n\n')}\n` : 'Query executed successfully (no rows returned).\n';
      self.postMessage({ type: 'stdout', chunk: stdout });
    }

    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: !req.compileOnly,
        exitCode: 0,
        stdout,
        stderr: '',
        executionTimeSec: (performance.now() - startTime) / 1000,
        rawDiagnostics: [],
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    self.postMessage({
      type: 'done',
      result: {
        compiled: false,
        ran: false,
        exitCode: 1,
        stdout: '',
        stderr: msg,
        executionTimeSec: (performance.now() - startTime) / 1000,
        rawDiagnostics: [
          { severity: 'error', line: 1, column: 1, message: msg, raw: msg },
        ],
      },
    });
  }
};

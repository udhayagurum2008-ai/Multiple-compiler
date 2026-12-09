/// <reference lib="webworker" />
import type { RawDiagnostic } from '../types/ide';

interface JsWorkerRequest {
  code: string;
  stdin: string;
  compileOnly: boolean;
}

class WaitingForInputError extends Error {
  constructor() {
    super('WAITING_FOR_INPUT');
  }
}

function extractLineFromStack(stack: string | undefined, lineOffset: number): number {
  if (!stack) return 1;
  const patterns = [/<anonymous>:(\d+):(\d+)/, /Function:(\d+):(\d+)/, /:(\d+):(\d+)\)?$/m];
  for (const rx of patterns) {
    const m = rx.exec(stack);
    if (m) {
      const n = Number(m[1]) - lineOffset;
      if (n >= 1) return n;
    }
  }
  return 1;
}

self.onmessage = async (event: MessageEvent<JsWorkerRequest>) => {
  const req = event.data;
  const startTime = performance.now();
  let stdout = '';
  let stderr = '';
  let stdoutBytes = 0;

  // Step 1: Parse syntax strictly BEFORE running (errors block execution!)
  // Use AsyncFunction without forced "use strict" so standard beginner JS and top-level await both work.
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
    ...args: string[]
  ) => (...fnArgs: unknown[]) => Promise<unknown>;

  let fn: ((...args: unknown[]) => Promise<unknown>) | null = null;
  try {
    fn = new AsyncFunction(
      'console',
      'print',
      'readline',
      'prompt',
      'input',
      req.code
    );
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const stack = err instanceof Error ? err.stack : '';
    const line = extractLineFromStack(stack, 2);
    const diag: RawDiagnostic = {
      severity: 'error',
      line,
      column: 1,
      message: msg,
      raw: msg,
    };
    self.postMessage({
      type: 'done',
      result: {
        compiled: false,
        ran: false,
        exitCode: 1,
        stdout: '',
        stderr: msg,
        executionTimeSec: (performance.now() - startTime) / 1000,
        rawDiagnostics: [diag],
      },
    });
    return;
  }

  if (req.compileOnly) {
    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: false,
        exitCode: 0,
        stdout: '',
        stderr: '',
        executionTimeSec: (performance.now() - startTime) / 1000,
        rawDiagnostics: [],
      },
    });
    return;
  }

  const formatVal = (v: unknown): string => {
    if (typeof v === 'string') return v;
    if (v === undefined) return 'undefined';
    if (v === null) return 'null';
    if (typeof v === 'object') {
      try {
        return JSON.stringify(v);
      } catch {
        return String(v);
      }
    }
    return String(v);
  };

  const emitOut = (line: string) => {
    stdoutBytes += line.length;
    if (stdoutBytes > 512 * 1024) {
      throw new Error('Output limit exceeded (512 KB) — possible infinite loop.');
    }
    stdout += line;
    self.postMessage({ type: 'stdout', chunk: line });
  };

  const emitErr = (line: string) => {
    stderr += line;
    self.postMessage({ type: 'stderr', chunk: line });
  };

  const stdinLines = req.stdin.length > 0 ? req.stdin.replace(/\r\n/g, '\n').split('\n') : [];
  let stdinIdx = 0;

  const readLineFn = (promptText?: string): string => {
    if (promptText) emitOut(String(promptText));
    if (stdinIdx >= stdinLines.length) {
      throw new WaitingForInputError();
    }
    const val = stdinLines[stdinIdx++];
    emitOut(`${val}\n`);
    return val;
  };

  const sandboxConsole = {
    log: (...args: unknown[]) => emitOut(`${args.map(formatVal).join(' ')}\n`),
    info: (...args: unknown[]) => emitOut(`${args.map(formatVal).join(' ')}\n`),
    warn: (...args: unknown[]) => emitErr(`Warning: ${args.map(formatVal).join(' ')}\n`),
    error: (...args: unknown[]) => emitErr(`Error: ${args.map(formatVal).join(' ')}\n`),
    table: (data: unknown) => emitOut(`${JSON.stringify(data, null, 2)}\n`),
  };

  const runStart = performance.now();
  try {
    const maybePromise = fn(
      sandboxConsole,
      sandboxConsole.log,
      readLineFn,
      readLineFn,
      readLineFn
    );
    if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
      await maybePromise;
    }

    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: true,
        exitCode: 0,
        stdout,
        stderr,
        executionTimeSec: (performance.now() - runStart) / 1000,
        rawDiagnostics: [],
      },
    });
  } catch (err) {
    if (err instanceof WaitingForInputError) {
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: false,
          exitCode: 0,
          stdout,
          stderr,
          executionTimeSec: (performance.now() - runStart) / 1000,
          rawDiagnostics: [],
          waitingForInput: true,
        },
      });
      return;
    }

    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const stack = err instanceof Error ? err.stack : '';
    const line = extractLineFromStack(stack, 2);
    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: true,
        exitCode: 1,
        stdout,
        stderr: stderr || msg,
        executionTimeSec: (performance.now() - runStart) / 1000,
        rawDiagnostics: [],
        runtimeError: {
          severity: 'runtime',
          line,
          column: 1,
          message: msg,
          raw: stack || msg,
        },
      },
    });
  }
};

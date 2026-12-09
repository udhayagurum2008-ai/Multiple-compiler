/// <reference lib="webworker" />
import { getPackAssetResponse } from '../packs/packStore';
import type { RawDiagnostic } from '../types/ide';

let baseOrigin = self.location.origin && self.location.origin !== 'null' ? self.location.origin : '';

// Patch fetch strictly to offline pack storage for /packs/* (100% offline!)
const origFetch = self.fetch.bind(self);
self.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.href
      : input.url;
  const parsed = new URL(urlStr, baseOrigin || self.location.origin);
  if (parsed.pathname.startsWith('/packs/')) {
    const cached = await getPackAssetResponse(parsed.pathname, baseOrigin || self.location.origin);
    if (cached) return cached;
    throw new Error(
      `Offline pack asset '${parsed.pathname}' is not cached yet. Download the Java Pack in Offline Packs first.`
    );
  }
  return origFetch(input, init);
};

interface JavaWorkerRequest {
  code: string;
  mainClass: string;
  stdin: string;
  compileOnly: boolean;
  expectsStdin: boolean;
  origin?: string;
}

interface InternalJavaDiag {
  type?: string;
  severity?: string;
  fileName?: string;
  lineNumber?: number;
  message?: string;
}

interface InternalJavaResult {
  ok: boolean;
  stdout?: string;
  stderr?: string;
  error?: string;
  exitCode?: number;
  compileMs?: number;
  generateMs?: number;
  runMs?: number;
  diagnostics?: InternalJavaDiag[];
}

type InnerHandler = (event: { data: unknown }) => Promise<void>;

let innerHandlerPromise: Promise<InnerHandler> | null = null;
let pendingInnerResolve: ((data: unknown) => void) | null = null;

async function ensureJavaEngine(): Promise<InnerHandler> {
  if (!innerHandlerPromise) {
    innerHandlerPromise = (async () => {
      const res = await getPackAssetResponse('/packs/java/worker-java.js', baseOrigin || self.location.origin);
      if (!res) {
        throw new Error('Java offline pack is not downloaded yet. Open Offline Packs to download it.');
      }
      let src = await res.text();
      // Patch hardcoded "Main.java" so ANY public class name compiles as `<mainClass>.java`!
      src = src.replace(
        'o.addSourceFile("Main.java",t)',
        'o.addSourceFile((e||"Main")+".java",t)'
      );
      // Support compileOnly mode by allowing `t.data.compileOnly` to skip WASM execution
      src = src.replace(
        'async function pt(t,e,r,s="posix"){',
        'async function pt(t,e,r,s="posix",co=false){'
      );
      src = src.replace(
        'let l=performance.now(),d=o.generateWebAssembly',
        'if(co)return{ok:!0,compileMs:p,exitCode:0,stdout:"",stderr:"",diagnostics:[...B]};let l=performance.now(),d=o.generateWebAssembly'
      );
      src = src.replace(
        'await pt(t.data.source,t.data.mainClass||"Main",t.data.input||"",t.data.platform||"posix")',
        'await pt(t.data.source,t.data.mainClass||"Main",t.data.input||"",t.data.platform||"posix",!!t.data.compileOnly)'
      );

      // Run inside a sandboxed self-proxy so we intercept postMessage cleanly
      let capturedOnMessage: InnerHandler | null = null;
      const proxySelf = new Proxy(self, {
        get(target, prop) {
          if (prop === 'postMessage') {
            return (msg: unknown) => {
              const m = msg as { type?: string };
              if (m?.type === 'progress') return;
              if (pendingInnerResolve) {
                const fn = pendingInnerResolve;
                pendingInnerResolve = null;
                fn(msg);
              }
            };
          }
          const val = Reflect.get(target, prop);
          return typeof val === 'function' ? val.bind(target) : val;
        },
        set(_target, prop, value) {
          if (prop === 'onmessage') {
            capturedOnMessage = value as InnerHandler;
            return true;
          }
          return true;
        },
      });

      const runner = new Function('self', src);
      runner(proxySelf);

      if (!capturedOnMessage) {
        throw new Error('Failed to initialize Java compiler worker.');
      }

      const handler = capturedOnMessage as InnerHandler;

      // Initialize TeaVM + OpenJDK javac from local /packs/java/teavm/ (strictly cached!)
      self.postMessage({ type: 'status', message: 'Initializing OpenJDK javac + TeaVM WebAssembly...' });
      const initResult = await new Promise<{ type: string; error?: string }>((resolve) => {
        pendingInnerResolve = (data) => resolve(data as { type: string; error?: string });
        handler({
          data: {
            cmd: 'init',
            baseUrl: `${baseOrigin || self.location.origin}/packs/java/teavm/`,
            persistFiles: false,
          },
        });
      });

      if (initResult.type === 'init-error') {
        throw new Error(initResult.error || 'Failed to initialize Java compiler.');
      }

      return handler;
    })();
  }
  return innerHandlerPromise;
}

self.onmessage = async (event: MessageEvent<JavaWorkerRequest>) => {
  if (!event.data || (event.data as { type?: string }).type === 'cf-asset-response') return;
  const req = event.data;
  if (req.origin) baseOrigin = req.origin;
  const startTime = performance.now();

  try {
    const handler = await ensureJavaEngine();
    self.postMessage({
      type: 'status',
      message: req.compileOnly
        ? `Compiling ${req.mainClass}.java with OpenJDK javac...`
        : `Compiling & running ${req.mainClass}.java...`,
    });

    const normalizedInput =
      req.stdin.length > 0 && !req.stdin.endsWith('\n') ? `${req.stdin}\n` : req.stdin;

    const rawRes = await new Promise<InternalJavaResult>((resolve) => {
      pendingInnerResolve = (data) => resolve(data as InternalJavaResult);
      handler({
        data: {
          cmd: 'run',
          source: req.code,
          mainClass: req.mainClass,
          input: normalizedInput,
          platform: 'posix',
          compileOnly: req.compileOnly,
        },
      });
    });

    const rawDiagnostics: RawDiagnostic[] = [];
    if (Array.isArray(rawRes.diagnostics)) {
      for (const d of rawRes.diagnostics) {
        const sev = d.severity === 'warning' ? 'warning' : 'error';
        const line = typeof d.lineNumber === 'number' && d.lineNumber > 0 ? d.lineNumber : 1;
        const msg = d.message || 'Java compilation error';
        rawDiagnostics.push({
          severity: sev,
          line,
          column: 1,
          message: msg,
          raw: `${d.fileName || `${req.mainClass}.java`}:${line}: ${sev}: ${msg}`,
        });
      }
    }

    const hasCompileError =
      !rawRes.ok &&
      (rawDiagnostics.some((d) => d.severity === 'error') || rawRes.runMs === undefined);

    if (hasCompileError) {
      if (rawDiagnostics.length === 0) {
        const msg = rawRes.stderr || rawRes.error || 'Java compilation failed.';
        rawDiagnostics.push({
          severity: 'error',
          line: 1,
          column: 1,
          message: msg,
          raw: msg,
        });
      }
      self.postMessage({
        type: 'done',
        result: {
          compiled: false,
          ran: false,
          exitCode: 1,
          stdout: '',
          stderr: rawRes.stderr || rawRes.error || '',
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics,
          resolvedJavaClass: req.mainClass,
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
          rawDiagnostics,
          resolvedJavaClass: req.mainClass,
        },
      });
      return;
    }

    const stdout = rawRes.stdout || '';
    const stderr = rawRes.stderr || rawRes.error || '';
    if (stdout) self.postMessage({ type: 'stdout', chunk: stdout });
    if (stderr) self.postMessage({ type: 'stderr', chunk: stderr });

    // Auto-detect waiting for input when Scanner / BufferedReader gets NoSuchElementException or NullPointerException on empty stdin
    const emptyStdin = req.stdin.trim().length === 0;
    const looksLikeEofInput =
      emptyStdin &&
      req.expectsStdin &&
      (/NoSuchElementException|EOFException|NullPointerException|NumberFormatException.*null|InputMismatchException/i.test(
        stderr
      ) ||
        (!rawRes.ok && /Scanner|BufferedReader/.test(req.code)));

    if (looksLikeEofInput) {
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: false,
          exitCode: 0,
          stdout,
          stderr: '',
          executionTimeSec: (rawRes.runMs ?? performance.now() - startTime) / 1000,
          rawDiagnostics,
          waitingForInput: true,
          resolvedJavaClass: req.mainClass,
        },
      });
      return;
    }

    if (!rawRes.ok || (rawRes.exitCode ?? 0) !== 0) {
      const lineMatch = new RegExp(`${req.mainClass}\\.java:(\\d+)`).exec(stderr);
      const rtLine = lineMatch ? Number(lineMatch[1]) : 1;
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: true,
          exitCode: rawRes.exitCode ?? 1,
          stdout,
          stderr,
          executionTimeSec: (rawRes.runMs ?? performance.now() - startTime) / 1000,
          rawDiagnostics,
          runtimeError: {
            severity: 'runtime',
            line: rtLine,
            column: 1,
            message: stderr.split('\n')[0] || 'Java runtime exception',
            raw: stderr || 'Java runtime exception',
          },
          resolvedJavaClass: req.mainClass,
        },
      });
      return;
    }

    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: true,
        exitCode: 0,
        stdout,
        stderr,
        executionTimeSec: (rawRes.runMs ?? performance.now() - startTime) / 1000,
        rawDiagnostics,
        resolvedJavaClass: req.mainClass,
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
        rawDiagnostics: [{ severity: 'error', line: 1, column: 1, message: msg, raw: msg }],
        resolvedJavaClass: req.mainClass,
      },
    });
  }
};

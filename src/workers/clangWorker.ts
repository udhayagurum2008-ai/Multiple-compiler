/// <reference lib="webworker" />
import { getPackAssetResponse } from '../packs/packStore';
import type { RawDiagnostic, ResolvedCppMode } from '../types/ide';

let baseOrigin = self.location.origin && self.location.origin !== 'null' ? self.location.origin : '';

// Patch fetch inside worker to load strictly from offline pack storage (Cache Storage / IndexedDB)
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
    if (cached) {
      return cached;
    }
    throw new Error(
      `Offline pack asset '${parsed.pathname}' is not cached yet. Download the C & C++ Compiler Pack in Offline Packs first.`
    );
  }
  return origFetch(input, init);
};

interface ClangWorkerRequest {
  language: 'c' | 'cpp';
  code: string;
  stdin: string;
  compileOnly: boolean;
  resolvedMode: ResolvedCppMode;
  virtualHeaders: Record<string, string>;
  strictMode: boolean;
  expectsStdin: boolean;
  origin?: string;
}

class ProcExitError extends Error {
  code: number;
  constructor(code: number) {
    super(`Process exited with code ${code}`);
    this.code = code;
  }
}

class WaitingForInputError extends Error {
  constructor() {
    super('WAITING_FOR_INPUT');
  }
}

type YoWaspTree = { [name: string]: YoWaspTree | string | Uint8Array };
type ClangModule = {
  runClang: (
    args: string[],
    files: YoWaspTree,
    options?: {
      stdout?: (bytes: Uint8Array | null) => void;
      stderr?: (bytes: Uint8Array | null) => void;
      decodeASCII?: boolean;
    }
  ) => Promise<YoWaspTree>;
};

let clangModulePromise: Promise<ClangModule> | null = null;

async function getClangModule(): Promise<ClangModule> {
  if (!clangModulePromise) {
    clangModulePromise = (async () => {
      const origin = baseOrigin || self.location.origin;
      const virtualBundleUrl = `${origin}/packs/clang/bundle.js`;
      const cached = await getPackAssetResponse('/packs/clang/bundle.js', origin);
      if (cached) {
        const text = await cached.text();
        const patched = text.replace(/\bimport\.meta\.url\b/g, JSON.stringify(virtualBundleUrl));
        const blobUrl = URL.createObjectURL(new Blob([patched], { type: 'text/javascript' }));
        try {
          return (await import(/* @vite-ignore */ blobUrl)) as ClangModule;
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      }
      throw new Error(
        'C & C++ Compiler Pack is not downloaded yet. Open Offline Packs to download it once.'
      );
    })();
  }
  return clangModulePromise;
}

function buildTree(
  mainFileName: string,
  code: string,
  virtualHeaders: Record<string, string>
): YoWaspTree {
  const root: YoWaspTree = {
    [mainFileName]: code,
  };
  for (const [relPath, content] of Object.entries(virtualHeaders)) {
    const parts = relPath.split('/');
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node[parts[i]] || typeof node[parts[i]] !== 'object' || node[parts[i]] instanceof Uint8Array) {
        node[parts[i]] = {};
      }
      node = node[parts[i]] as YoWaspTree;
    }
    node[parts[parts.length - 1]] = content;
  }
  return root;
}

function parseClangDiagnostics(stderrText: string, mainFileName: string): RawDiagnostic[] {
  const diagnostics: RawDiagnostic[] = [];
  const lines = stderrText.split('\n');
  const rx = /^([^:\s]+):(\d+):(\d+):\s*(fatal error|error|warning):\s*(.+)$/;
  const missingAmpLines = new Set<number>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const m = rx.exec(trimmed);
    if (m) {
      const file = m[1];
      const isUserFile = file.endsWith(mainFileName) || file === mainFileName;
      const line = isUserFile ? Number(m[2]) : 1;
      const column = isUserFile ? Number(m[3]) : 1;
      let sev: 'error' | 'warning' = m[4] === 'warning' ? 'warning' : 'error';
      const msg = m[5];

      // Promote Clang's AST-verified scanf missing-& warning to a blocking error
      // (never triggers on valid pointers like `int *p; scanf("%d", p);`!)
      if (
        sev === 'warning' &&
        /format specifies type '[^']*\*' but the argument has type '(?:(?:unsigned|signed)\s+)?(?:int|long|long long|short|float|double|char)'/i.test(
          msg
        )
      ) {
        sev = 'error';
        missingAmpLines.add(line);
      }

      diagnostics.push({
        severity: sev,
        line,
        column,
        message: msg,
        raw: trimmed,
      });
    } else if (/wasm-ld:\s*error:\s*(.+)/i.test(trimmed)) {
      const lm = /wasm-ld:\s*error:\s*(.+)/i.exec(trimmed);
      diagnostics.push({
        severity: 'error',
        line: 1,
        column: 1,
        message: lm ? lm[1] : trimmed,
        raw: trimmed,
      });
    }
  }

  // Drop redundant "variable is uninitialized" warning on the exact same line as a missing-& scanf error
  return diagnostics.filter(
    (d) =>
      !(
        d.severity === 'warning' &&
        missingAmpLines.has(d.line) &&
        /is uninitialized when used/i.test(d.message)
      )
  );
}

async function runWasiBinary(
  wasmBytes: Uint8Array,
  stdinText: string,
  expectsStdin: boolean,
  onStdout: (chunk: string) => void,
  onStderr: (chunk: string) => void
): Promise<{ exitCode: number; waitingForInput: boolean; runtimeError?: RawDiagnostic }> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const normalizedStdin =
    stdinText.length > 0 && !stdinText.endsWith('\n') ? `${stdinText}\n` : stdinText;
  const stdinBytes = encoder.encode(normalizedStdin);
  let stdinOffset = 0;

  let instanceRef: WebAssembly.Instance | null = null;
  let stdoutFlushCount = 0;

  const getMemory = () => instanceRef!.exports.memory as WebAssembly.Memory;

  const WASI_ESUCCESS = 0;
  const WASI_EBADF = 8;
  const WASI_ENOSYS = 52;
  const WASI_FILETYPE_CHARACTER_DEVICE = 2;

  const wasiImports: WebAssembly.ModuleImports = {
    args_sizes_get: (argcPtr: number, argvBufSizePtr: number) => {
      const view = new DataView(getMemory().buffer);
      view.setUint32(argcPtr, 1, true);
      view.setUint32(argvBufSizePtr, 6, true); // "a.out\0"
      return WASI_ESUCCESS;
    },
    args_get: (argvPtr: number, argvBufPtr: number) => {
      const mem = new Uint8Array(getMemory().buffer);
      const view = new DataView(getMemory().buffer);
      view.setUint32(argvPtr, argvBufPtr, true);
      const arg = encoder.encode('a.out\0');
      mem.set(arg, argvBufPtr);
      return WASI_ESUCCESS;
    },
    environ_sizes_get: (countPtr: number, bufSizePtr: number) => {
      const view = new DataView(getMemory().buffer);
      view.setUint32(countPtr, 0, true);
      view.setUint32(bufSizePtr, 0, true);
      return WASI_ESUCCESS;
    },
    environ_get: () => WASI_ESUCCESS,
    proc_exit: (code: number) => {
      throw new ProcExitError(code);
    },
    fd_write: (fd: number, iovsPtr: number, iovsLen: number, nwrittenPtr: number) => {
      const buf = getMemory().buffer;
      const view = new DataView(buf);
      const mem = new Uint8Array(buf);
      let written = 0;
      let text = '';
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovsPtr + i * 8, true);
        const len = view.getUint32(iovsPtr + i * 8 + 4, true);
        if (len > 0) {
          text += decoder.decode(mem.subarray(ptr, ptr + len), { stream: true });
          written += len;
        }
      }
      if (text.length > 0) {
        stdoutFlushCount += text.length;
        if (stdoutFlushCount > 512 * 1024) {
          throw new Error('Output limit exceeded (512 KB) — possible infinite print loop.');
        }
        if (fd === 2) onStderr(text);
        else onStdout(text);
      }
      view.setUint32(nwrittenPtr, written, true);
      return WASI_ESUCCESS;
    },
    fd_read: (fd: number, iovsPtr: number, iovsLen: number, nreadPtr: number) => {
      if (fd !== 0) return WASI_EBADF;
      const buf = getMemory().buffer;
      const view = new DataView(buf);
      const mem = new Uint8Array(buf);

      // Auto-detect waiting for input when user has NOT entered stdin yet
      if (stdinBytes.length === 0 && expectsStdin) {
        throw new WaitingForInputError();
      }

      if (stdinOffset >= stdinBytes.length) {
        view.setUint32(nreadPtr, 0, true);
        return WASI_ESUCCESS;
      }

      let totalRead = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovsPtr + i * 8, true);
        const len = view.getUint32(iovsPtr + i * 8 + 4, true);
        const remaining = stdinBytes.length - stdinOffset;
        if (remaining <= 0) break;
        const toCopy = Math.min(len, remaining);
        mem.set(stdinBytes.subarray(stdinOffset, stdinOffset + toCopy), ptr);
        stdinOffset += toCopy;
        totalRead += toCopy;
      }
      view.setUint32(nreadPtr, totalRead, true);
      return WASI_ESUCCESS;
    },
    fd_fdstat_get: (fd: number, statPtr: number) => {
      if (fd > 2) return WASI_EBADF;
      const view = new DataView(getMemory().buffer);
      view.setUint8(statPtr, WASI_FILETYPE_CHARACTER_DEVICE);
      view.setUint16(statPtr + 2, 0, true);
      view.setBigUint64(statPtr + 8, 0xffffffffffffffffn, true);
      view.setBigUint64(statPtr + 16, 0xffffffffffffffffn, true);
      return WASI_ESUCCESS;
    },
    fd_fdstat_set_flags: () => WASI_ESUCCESS,
    fd_prestat_get: () => WASI_EBADF,
    fd_prestat_dir_name: () => WASI_EBADF,
    fd_close: () => WASI_ESUCCESS,
    fd_seek: () => WASI_ESUCCESS,
    fd_tell: () => WASI_ESUCCESS,
    fd_sync: () => WASI_ESUCCESS,
    fd_datasync: () => WASI_ESUCCESS,
    fd_advise: () => WASI_ESUCCESS,
    fd_allocate: () => WASI_ENOSYS,
    fd_filestat_get: () => WASI_EBADF,
    fd_filestat_set_size: () => WASI_ENOSYS,
    fd_filestat_set_times: () => WASI_ENOSYS,
    fd_pread: () => WASI_ENOSYS,
    fd_pwrite: () => WASI_ENOSYS,
    fd_readdir: () => WASI_ENOSYS,
    fd_renumber: () => WASI_ENOSYS,
    path_open: () => WASI_ENOSYS,
    path_filestat_get: () => WASI_ENOSYS,
    path_filestat_set_times: () => WASI_ENOSYS,
    path_create_directory: () => WASI_ENOSYS,
    path_remove_directory: () => WASI_ENOSYS,
    path_unlink_file: () => WASI_ENOSYS,
    path_rename: () => WASI_ENOSYS,
    path_link: () => WASI_ENOSYS,
    path_readlink: () => WASI_ENOSYS,
    path_symlink: () => WASI_ENOSYS,
    poll_oneoff: () => WASI_ENOSYS,
    sched_yield: () => WASI_ESUCCESS,
    clock_res_get: (_id: number, resPtr: number) => {
      const view = new DataView(getMemory().buffer);
      view.setBigUint64(resPtr, 1000000n, true);
      return WASI_ESUCCESS;
    },
    clock_time_get: (id: number, _precision: bigint, timePtr: number) => {
      const view = new DataView(getMemory().buffer);
      const ns =
        id === 0
          ? BigInt(Date.now()) * 1_000_000n
          : BigInt(Math.floor(performance.now() * 1_000_000));
      view.setBigUint64(timePtr, ns, true);
      return WASI_ESUCCESS;
    },
    random_get: (bufPtr: number, bufLen: number) => {
      const mem = new Uint8Array(getMemory().buffer);
      crypto.getRandomValues(mem.subarray(bufPtr, bufPtr + bufLen));
      return WASI_ESUCCESS;
    },
  };

  try {
    const mod = await WebAssembly.compile(wasmBytes as unknown as BufferSource);
    const instance = await WebAssembly.instantiate(mod, {
      wasi_snapshot_preview1: wasiImports,
    });
    instanceRef = instance;

    // Memory guard: ensure initial memory doesn't exceed 256MB
    const mem = instance.exports.memory as WebAssembly.Memory | undefined;
    if (mem && mem.buffer.byteLength > 256 * 1024 * 1024) {
      return {
        exitCode: 1,
        waitingForInput: false,
        runtimeError: {
          severity: 'runtime',
          line: 1,
          column: 1,
          message: 'Memory limit exceeded (256 MB).',
          raw: 'Memory guard triggered: allocation exceeded 256 MB.',
        },
      };
    }

    const startFn = instance.exports._start as (() => void) | undefined;
    if (startFn) {
      startFn();
    }
    return { exitCode: 0, waitingForInput: false };
  } catch (err) {
    if (err instanceof ProcExitError) {
      return { exitCode: err.code, waitingForInput: false };
    }
    if (err instanceof WaitingForInputError) {
      return { exitCode: 0, waitingForInput: true };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      waitingForInput: false,
      runtimeError: {
        severity: 'runtime',
        line: 1,
        column: 1,
        message: msg,
        raw: msg,
      },
    };
  }
}

self.onmessage = async (event: MessageEvent<ClangWorkerRequest>) => {
  if (!event.data || (event.data as { type?: string }).type === 'cf-asset-response') return;
  const req = event.data;
  if (req.origin) baseOrigin = req.origin;
  const mainFileName = req.language === 'cpp' ? 'main.cpp' : 'main.c';
  let stdout = '';
  let stderr = '';
  const startTime = performance.now();

  try {
    self.postMessage({ type: 'status', message: 'Loading Clang/LLVM WebAssembly compiler...' });
    const clang = await getClangModule();

    self.postMessage({
      type: 'status',
      message: `Compiling ${req.language === 'cpp' ? 'C++17' : 'C17'} (${req.resolvedMode === 'turbo' ? 'Turbo C++' : 'Dev-C++'} mode)...`,
    });

    const args: string[] =
      req.language === 'cpp'
        ? ['clang++', '-std=gnu++17', '-fno-exceptions', '-Wall', '-Wextra', '-I.', '-include', '_codeforge_stdio_init.h']
        : ['clang', '-std=gnu17', '-Wall', '-Wextra', '-I.', '-include', '_codeforge_stdio_init.h'];

    if (req.resolvedMode === 'turbo') {
      args.push('-include', '_codeforge_turbo_prelude.h', '-Wno-return-type', '-Wno-deprecated-declarations');
    }

    args.push(mainFileName, '-lm', '-o', 'a.out');

    const tree = buildTree(mainFileName, req.code, req.virtualHeaders);
    const compilerStderrChunks: string[] = [];
    const dec = new TextDecoder();

    let outputFiles: YoWaspTree | null = null;
    let compileFailed = false;

    try {
      outputFiles = await clang.runClang(args, tree, {
        stderr: (bytes) => {
          if (bytes) compilerStderrChunks.push(dec.decode(bytes));
        },
      });
    } catch (e: unknown) {
      compileFailed = true;
      const errMsg = e instanceof Error ? e.message : String(e);
      if (compilerStderrChunks.length === 0 && errMsg) {
        compilerStderrChunks.push(errMsg);
      }
    }

    const compilerStderr = compilerStderrChunks.join('');
    const rawDiagnostics = parseClangDiagnostics(compilerStderr, mainFileName);
    const hasErrors = compileFailed || rawDiagnostics.some((d) => d.severity === 'error');
    const hasWarnings = rawDiagnostics.some((d) => d.severity === 'warning');

    if (hasErrors || (req.strictMode && hasWarnings)) {
      self.postMessage({
        type: 'done',
        result: {
          compiled: false,
          ran: false,
          exitCode: 1,
          stdout: '',
          stderr: compilerStderr,
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics,
          resolvedCppMode: req.resolvedMode,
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
          stderr: compilerStderr,
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics,
          resolvedCppMode: req.resolvedMode,
        },
      });
      return;
    }

    const wasmOut = outputFiles?.['a.out'];
    if (!(wasmOut instanceof Uint8Array)) {
      self.postMessage({
        type: 'done',
        result: {
          compiled: false,
          ran: false,
          exitCode: 1,
          stdout: '',
          stderr: compilerStderr || 'Compiler did not produce an executable binary.',
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics:
            rawDiagnostics.length > 0
              ? rawDiagnostics
              : [
                  {
                    severity: 'error',
                    line: 1,
                    column: 1,
                    message: compilerStderr || 'Compilation failed without producing a binary.',
                    raw: compilerStderr || 'No output binary.',
                  },
                ],
          resolvedCppMode: req.resolvedMode,
        },
      });
      return;
    }

    self.postMessage({ type: 'status', message: 'Running compiled WebAssembly binary...' });
    const runStart = performance.now();
    const exec = await runWasiBinary(
      wasmOut,
      req.stdin,
      req.expectsStdin,
      (chunk) => {
        stdout += chunk;
        self.postMessage({ type: 'stdout', chunk });
      },
      (chunk) => {
        stderr += chunk;
        self.postMessage({ type: 'stderr', chunk });
      }
    );

    self.postMessage({
      type: 'done',
      result: {
        compiled: true,
        ran: !exec.waitingForInput,
        exitCode: exec.exitCode,
        stdout,
        stderr,
        executionTimeSec: (performance.now() - runStart) / 1000,
        rawDiagnostics,
        runtimeError: exec.runtimeError,
        waitingForInput: exec.waitingForInput,
        resolvedCppMode: req.resolvedMode,
        showPressAnyKey: !exec.waitingForInput && exec.exitCode === 0 && req.resolvedMode === 'gcc',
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
        stdout,
        stderr: msg,
        executionTimeSec: (performance.now() - startTime) / 1000,
        rawDiagnostics: [
          {
            severity: 'error',
            line: 1,
            column: 1,
            message: msg,
            raw: msg,
          },
        ],
        resolvedCppMode: req.resolvedMode,
      },
    });
  }
};

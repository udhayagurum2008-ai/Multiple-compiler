/// <reference lib="webworker" />
import { getPackAssetResponse } from '../packs/packStore';
import type { PackId, PlotImage, RawDiagnostic } from '../types/ide';

let baseOrigin = self.location.origin && self.location.origin !== 'null' ? self.location.origin : '';

// Serve all /packs/* assets strictly from offline pack storage (zero runtime CDN, 100% offline!)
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
      `Offline pack asset '${parsed.pathname}' is not cached yet. Download it in Offline Packs first.`
    );
  }
  return origFetch(input, init);
};

interface PythonWorkerRequest {
  code: string;
  stdin: string;
  compileOnly: boolean;
  installedPacks: PackId[];
  origin?: string;
}

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  loadPackage: (pkgs: string | string[]) => Promise<void>;
  globals: { set: (k: string, v: unknown) => void; get: (k: string) => unknown };
}

let pyodidePromise: Promise<PyodideInstance> | null = null;
const loadedOptionalPackages = new Set<string>();

async function importCachedJsModule<T>(pathname: string): Promise<T> {
  const origin = baseOrigin || self.location.origin;
  const fullUrl = `${origin}${pathname}`;
  const cached = await getPackAssetResponse(pathname, origin);
  if (!cached) {
    throw new Error(`Offline pack asset '${pathname}' is not cached yet. Download Python 3 Pack in Offline Packs first.`);
  }
  const text = await cached.text();
  const patched = text.replace(/\bimport\.meta\.url\b/g, JSON.stringify(fullUrl));
  const blobUrl = URL.createObjectURL(new Blob([patched], { type: 'text/javascript' }));
  try {
    return (await import(/* @vite-ignore */ blobUrl)) as T;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function getPyodide(): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      const origin = baseOrigin || self.location.origin;
      const [mod, asmMod] = await Promise.all([
        importCachedJsModule<{
          loadPyodide: (opts: { indexURL: string; createPyodideModule?: unknown }) => Promise<PyodideInstance>;
        }>('/packs/python/pyodide.mjs'),
        importCachedJsModule<{ default: unknown }>('/packs/python/pyodide.asm.mjs'),
      ]);
      return await mod.loadPyodide({
        indexURL: `${origin}/packs/python/`,
        createPyodideModule: asmMod.default,
      });
    })();
  }
  return pyodidePromise;
}

self.onmessage = async (event: MessageEvent<PythonWorkerRequest>) => {
  if (!event.data || (event.data as { type?: string }).type === 'cf-asset-response') return;
  const req = event.data;
  if (req.origin) baseOrigin = req.origin;
  let stdout = '';
  let stderr = '';
  const plots: PlotImage[] = [];
  const startTime = performance.now();

  try {
    self.postMessage({ type: 'status', message: 'Starting CPython (Pyodide WebAssembly)...' });
    const pyodide = await getPyodide();

    // Step 1: Parse syntax BEFORE executing (errors strictly block running!)
    pyodide.globals.set('__cf_code__', req.code);
    const syntaxCheckJson = (await pyodide.runPythonAsync(`
import json, ast
def __cf_check_syntax(src):
    try:
        ast.parse(src, filename="main.py")
        return json.dumps({"ok": True})
    except SyntaxError as e:
        return json.dumps({
            "ok": False,
            "type": type(e).__name__,
            "line": e.lineno or 1,
            "col": e.offset or 1,
            "msg": f"{type(e).__name__}: {e.msg}",
            "raw": f"File 'main.py', line {e.lineno or 1}\\n{e.text or ''}\\n{type(e).__name__}: {e.msg}"
        })
__cf_check_syntax(__cf_code__)
`)) as string;

    const syntaxCheck = JSON.parse(syntaxCheckJson);
    if (!syntaxCheck.ok) {
      const diag: RawDiagnostic = {
        severity: 'error',
        line: syntaxCheck.line || 1,
        column: syntaxCheck.col || 1,
        message: syntaxCheck.msg,
        raw: syntaxCheck.raw,
      };
      self.postMessage({
        type: 'done',
        result: {
          compiled: false,
          ran: false,
          exitCode: 1,
          stdout: '',
          stderr: syntaxCheck.raw,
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

    // Step 2: Detect optional NumPy / Matplotlib imports and ensure offline packs are ready
    const usesNumpy = /\b(?:import\s+numpy|from\s+numpy)\b/.test(req.code);
    const usesMatplotlib = /\b(?:import\s+matplotlib|from\s+matplotlib)\b/.test(req.code);

    if (usesMatplotlib) {
      if (!req.installedPacks.includes('python-matplotlib') || !req.installedPacks.includes('python-numpy')) {
        const msg =
          'Matplotlib requires the optional "Python NumPy Add-on" and "Python Matplotlib Add-on" offline packs. Open Offline Packs to download them once.';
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
        return;
      }
      if (!loadedOptionalPackages.has('matplotlib')) {
        self.postMessage({ type: 'status', message: 'Loading offline NumPy & Matplotlib packages...' });
        await pyodide.loadPackage(['numpy', 'matplotlib']);
        loadedOptionalPackages.add('numpy');
        loadedOptionalPackages.add('matplotlib');
      }
    } else if (usesNumpy) {
      if (!req.installedPacks.includes('python-numpy')) {
        const msg =
          'NumPy requires the optional "Python NumPy Add-on" offline pack. Open Offline Packs to download it once.';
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
        return;
      }
      if (!loadedOptionalPackages.has('numpy')) {
        self.postMessage({ type: 'status', message: 'Loading offline NumPy package...' });
        await pyodide.loadPackage(['numpy']);
        loadedOptionalPackages.add('numpy');
      }
    }

    // Step 3: Wire stdout, stderr, stdin (with waiting-for-input auto-detection), and matplotlib plot capture
    self.postMessage({ type: 'status', message: 'Running Python 3 program...' });
    let stdoutBytes = 0;

    pyodide.globals.set('__cf_emit_stdout__', (s: string) => {
      stdoutBytes += s.length;
      if (stdoutBytes > 512 * 1024) {
        throw new Error('Output limit exceeded (512 KB) — possible infinite print loop.');
      }
      stdout += s;
      self.postMessage({ type: 'stdout', chunk: s });
    });
    pyodide.globals.set('__cf_emit_stderr__', (s: string) => {
      stderr += s;
      self.postMessage({ type: 'stderr', chunk: s });
    });
    pyodide.globals.set('__cf_emit_plot__', (dataUrl: string) => {
      const plot: PlotImage = {
        id: `plot-${Date.now()}-${plots.length + 1}`,
        dataUrl,
        caption: `Figure ${plots.length + 1}`,
      };
      plots.push(plot);
      self.postMessage({ type: 'plot', plot });
    });
    pyodide.globals.set('__cf_stdin__', req.stdin);
    pyodide.globals.set('__cf_has_matplotlib__', usesMatplotlib);

    const runStart = performance.now();
    const runResultJson = (await pyodide.runPythonAsync(`
import sys, io, builtins, traceback, json, base64

class __CFWaitingForInput(Exception):
    pass

class __CFStream:
    def __init__(self, emit):
        self._emit = emit
    def write(self, s):
        if s:
            self._emit(str(s))
        return len(s)
    def flush(self):
        pass

__cf_lines = __cf_stdin__.splitlines()
__cf_idx = 0

def __cf_input(prompt=""):
    global __cf_idx
    if prompt:
        __cf_emit_stdout__(str(prompt))
    if __cf_idx >= len(__cf_lines):
        raise __CFWaitingForInput()
    val = __cf_lines[__cf_idx]
    __cf_idx += 1
    __cf_emit_stdout__(val + "\\n")
    return val

__orig_stdout, __orig_stderr, __orig_stdin, __orig_input = sys.stdout, sys.stderr, sys.stdin, builtins.input
sys.stdout = __CFStream(__cf_emit_stdout__)
sys.stderr = __CFStream(__cf_emit_stderr__)
sys.stdin = io.StringIO(__cf_stdin__)
builtins.input = __cf_input

if __cf_has_matplotlib__:
    import warnings
    warnings.filterwarnings("ignore", message=".*Matplotlib.*")
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    def __cf_show(*args, **kwargs):
        for num in plt.get_fignums():
            fig = plt.figure(num)
            buf = io.BytesIO()
            fig.savefig(buf, format="png", dpi=130, bbox_inches="tight")
            buf.seek(0)
            b64 = base64.b64encode(buf.read()).decode("ascii")
            __cf_emit_plot__("data:image/png;base64," + b64)
        plt.close("all")
    plt.show = __cf_show

__cf_out = {"ok": True, "waiting": False}
try:
    __cf_ns = {"__name__": "__main__"}
    exec(compile(__cf_code__, "main.py", "exec"), __cf_ns)
    if __cf_has_matplotlib__:
        import matplotlib.pyplot as plt
        if plt.get_fignums():
            plt.show()
except __CFWaitingForInput:
    __cf_out = {"ok": True, "waiting": True}
except SystemExit as e:
    code_val = e.code if isinstance(e.code, int) else 0
    __cf_out = {"ok": code_val == 0, "waiting": False, "exitCode": code_val}
except Exception as e:
    tb_list = traceback.extract_tb(e.__traceback__)
    line_no = 1
    for frame in reversed(tb_list):
        if frame.filename == "main.py":
            line_no = frame.lineno or 1
            break
    raw_tb = traceback.format_exc()
    __cf_out = {
        "ok": False,
        "waiting": False,
        "line": line_no,
        "msg": f"{type(e).__name__}: {e}",
        "raw": raw_tb
    }
finally:
    sys.stdout, sys.stderr, sys.stdin, builtins.input = __orig_stdout, __orig_stderr, __orig_stdin, __orig_input

json.dumps(__cf_out)
`)) as string;

    const runResult = JSON.parse(runResultJson);
    const execTime = (performance.now() - runStart) / 1000;

    if (runResult.waiting) {
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: false,
          exitCode: 0,
          stdout,
          stderr,
          executionTimeSec: execTime,
          rawDiagnostics: [],
          waitingForInput: true,
          plots,
        },
      });
      return;
    }

    if (!runResult.ok) {
      const rt: RawDiagnostic = {
        severity: 'runtime',
        line: runResult.line || 1,
        column: 1,
        message: runResult.msg || 'Python runtime error',
        raw: runResult.raw || runResult.msg,
      };
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: true,
          exitCode: runResult.exitCode ?? 1,
          stdout,
          stderr: stderr || rt.raw,
          executionTimeSec: execTime,
          rawDiagnostics: [],
          runtimeError: rt,
          plots,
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
        executionTimeSec: execTime,
        rawDiagnostics: [],
        plots,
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
        plots,
      },
    });
  }
};

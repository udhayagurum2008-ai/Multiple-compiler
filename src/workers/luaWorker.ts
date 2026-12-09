/// <reference lib="webworker" />
import { getPackAssetResponse } from '../packs/packStore';
import type { RawDiagnostic } from '../types/ide';

let baseOrigin = self.location.origin && self.location.origin !== 'null' ? self.location.origin : '';

// Serve /packs/lua/* strictly from offline pack storage (100% offline!)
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
      `Offline pack asset '${parsed.pathname}' is not cached yet. Download the Lua 5.4 Pack in Offline Packs first.`
    );
  }
  return origFetch(input, init);
};

interface LuaWorkerRequest {
  code: string;
  stdin: string;
  compileOnly: boolean;
  origin?: string;
}

class WaitingForInputError extends Error {
  constructor() {
    super('WAITING_FOR_INPUT');
  }
}

interface LuaEngine {
  global: {
    set: (name: string, val: unknown) => void;
    close?: () => void;
  };
  doString: (code: string) => Promise<unknown>;
}

interface LuaFactoryClass {
  new (wasmUri?: string): {
    createEngine: () => Promise<LuaEngine>;
  };
}

let factoryPromise: Promise<{ createEngine: () => Promise<LuaEngine> }> | null = null;

async function getLuaFactory() {
  if (!factoryPromise) {
    factoryPromise = (async () => {
      const origin = baseOrigin || self.location.origin;
      const [jsRes, wasmRes] = await Promise.all([
        getPackAssetResponse('/packs/lua/index.js', origin),
        getPackAssetResponse('/packs/lua/glue.wasm', origin),
      ]);
      if (!jsRes || !wasmRes) {
        throw new Error('Lua 5.4 offline pack is not downloaded yet. Open Offline Packs to download it.');
      }
      const jsText = await jsRes.text();
      const wasmBlobUrl = URL.createObjectURL(
        new Blob([await wasmRes.arrayBuffer()], { type: 'application/wasm' })
      );

      // wasmoon dist/index.js is CommonJS
      const moduleObj = { exports: {} as { LuaFactory?: LuaFactoryClass } };
      const fn = new Function('module', 'exports', 'require', jsText);
      fn(moduleObj, moduleObj.exports, () => ({}));
      const LuaFactory = moduleObj.exports.LuaFactory;
      if (!LuaFactory) {
        throw new Error('Could not initialize Wasmoon LuaFactory.');
      }
      return new LuaFactory(wasmBlobUrl);
    })();
  }
  return factoryPromise;
}

function parseLuaErrorLine(msg: string): number {
  const m = /\]:(\d+):/.exec(msg);
  return m ? Number(m[1]) : 1;
}

self.onmessage = async (event: MessageEvent<LuaWorkerRequest>) => {
  if (!event.data || (event.data as { type?: string }).type === 'cf-asset-response') return;
  const req = event.data;
  if (req.origin) baseOrigin = req.origin;
  const startTime = performance.now();
  let stdout = '';
  let stdoutBytes = 0;

  try {
    self.postMessage({ type: 'status', message: 'Starting Lua 5.4 WebAssembly VM...' });
    const factory = await getLuaFactory();
    const lua = await factory.createEngine();

    const emitOut = (text: string) => {
      stdoutBytes += text.length;
      if (stdoutBytes > 512 * 1024) {
        throw new Error('Output limit exceeded (512 KB) — possible infinite loop.');
      }
      stdout += text;
      self.postMessage({ type: 'stdout', chunk: text });
    };

    const stdinLines = req.stdin.length > 0 ? req.stdin.replace(/\r\n/g, '\n').split('\n') : [];
    let stdinIdx = 0;

    lua.global.set('__cf_write', (s: string) => emitOut(String(s)));
    lua.global.set('__cf_read_line', () => {
      if (stdinIdx >= stdinLines.length) {
        throw new WaitingForInputError();
      }
      const val = stdinLines[stdinIdx++];
      emitOut(`${val}\n`);
      return val;
    });

    // Step 1: Compile/syntax check first via Lua load() — errors block execution!
    lua.global.set('__cf_user_code', req.code);
    const compileCheck = (await lua.doString(`
local fn, err = load(__cf_user_code, "main.lua")
if not fn then
  return err
end
return ""
`)) as string;

    if (compileCheck && compileCheck.length > 0) {
      const line = parseLuaErrorLine(compileCheck);
      const diag: RawDiagnostic = {
        severity: 'error',
        line,
        column: 1,
        message: compileCheck,
        raw: compileCheck,
      };
      lua.global.close?.();
      self.postMessage({
        type: 'done',
        result: {
          compiled: false,
          ran: false,
          exitCode: 1,
          stdout: '',
          stderr: compileCheck,
          executionTimeSec: (performance.now() - startTime) / 1000,
          rawDiagnostics: [diag],
        },
      });
      return;
    }

    if (req.compileOnly) {
      lua.global.close?.();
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

    // Step 2: Override print & io.write / io.read and run
    const runStart = performance.now();
    await lua.doString(`
print = function(...)
  local args = {...}
  local parts = {}
  for i = 1, select('#', ...) do
    parts[i] = tostring(args[i])
  end
  __cf_write(table.concat(parts, "\\t") .. "\\n")
end
io = io or {}
io.write = function(...)
  local args = {...}
  for i = 1, select('#', ...) do
    __cf_write(tostring(args[i]))
  end
end
io.read = function(fmt)
  local line = __cf_read_line()
  if fmt == "*n" or fmt == "n" then
    return tonumber(line)
  end
  return line
end
`);

    try {
      await lua.doString(req.code);
      lua.global.close?.();
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: true,
          exitCode: 0,
          stdout,
          stderr: '',
          executionTimeSec: (performance.now() - runStart) / 1000,
          rawDiagnostics: [],
        },
      });
    } catch (err) {
      lua.global.close?.();
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof WaitingForInputError || msg.includes('WAITING_FOR_INPUT')) {
        self.postMessage({
          type: 'done',
          result: {
            compiled: true,
            ran: false,
            exitCode: 0,
            stdout,
            stderr: '',
            executionTimeSec: (performance.now() - runStart) / 1000,
            rawDiagnostics: [],
            waitingForInput: true,
          },
        });
        return;
      }
      const line = parseLuaErrorLine(msg);
      self.postMessage({
        type: 'done',
        result: {
          compiled: true,
          ran: true,
          exitCode: 1,
          stdout,
          stderr: msg,
          executionTimeSec: (performance.now() - runStart) / 1000,
          rawDiagnostics: [],
          runtimeError: {
            severity: 'runtime',
            line,
            column: 1,
            message: msg,
            raw: msg,
          },
        },
      });
    }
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
        rawDiagnostics: [{ severity: 'error', line: 1, column: 1, message: msg, raw: msg }],
      },
    });
  }
};

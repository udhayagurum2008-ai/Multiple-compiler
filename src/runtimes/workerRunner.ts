import { getPackAssetResponse } from '../packs/packStore';
import type { ExecutionRequest, ExecutionResult, PlotImage, RawDiagnostic, RunningHandle } from '../types/ide';

interface WorkerMessage {
  type: 'stdout' | 'stderr' | 'status' | 'plot' | 'done' | 'cf-asset-request';
  chunk?: string;
  message?: string;
  plot?: PlotImage;
  result?: ExecutionResult;
  requestId?: number;
  pathname?: string;
}

const warmWorkers = new Map<string, Worker>();

function evictWarmWorker(poolKey?: string, worker?: Worker | null) {
  if (poolKey && warmWorkers.get(poolKey) === worker) {
    warmWorkers.delete(poolKey);
  }
  if (worker) {
    try {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    } catch {
      // Ignore
    }
  }
}

/**
 * Runs a Web Worker task with:
 * - hard timeout watchdog (infinite-loop protection)
 * - immediate Stop button termination (worker.terminate())
 * - optional warm worker pooling (keeps heavy WASM runtimes hot & 100% offline-ready,
 *   while terminating immediately on Stop, timeout, or worker crash)
 * - automatic merging of pre-run static diagnostics
 * - safe cleanup so the UI thread NEVER freezes!
 */
export function runManagedWorker(params: {
  createWorker: () => Worker;
  poolKey?: string;
  payload: unknown;
  req: ExecutionRequest;
  preDiagnostics?: RawDiagnostic[];
  /**
   * Extra grace time (seconds) on top of timeLimitSec when a heavy WASM compiler
   * (Clang / Pyodide / TeaVM) is warming up for the first time.
   */
  compileWarmupGraceSec?: number;
}): RunningHandle {
  const { createWorker, poolKey, payload, req, preDiagnostics = [], compileWarmupGraceSec = 0 } = params;

  let worker: Worker | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let settled = false;
  let capturedStdout = '';
  let capturedStderr = '';
  const capturedPlots: PlotImage[] = [];
  const startedAt = performance.now();

  let resolvePromise!: (res: ExecutionResult) => void;
  const promise = new Promise<ExecutionResult>((resolve) => {
    resolvePromise = resolve;
  });

  const finish = (res: ExecutionResult, terminateWorker: boolean) => {
    if (settled) return;
    settled = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (worker) {
      if (terminateWorker || !poolKey) {
        evictWarmWorker(poolKey, worker);
      } else {
        worker.onmessage = null;
        worker.onerror = null;
      }
      worker = null;
    }
    resolvePromise({
      ...res,
      rawDiagnostics: [...preDiagnostics, ...(res.rawDiagnostics || [])],
      plots: res.plots ?? (capturedPlots.length > 0 ? capturedPlots : undefined),
    });
  };

  try {
    if (poolKey && warmWorkers.has(poolKey)) {
      worker = warmWorkers.get(poolKey)!;
    } else {
      worker = createWorker();
      if (poolKey) {
        warmWorkers.set(poolKey, worker);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    finish(
      {
        compiled: false,
        ran: false,
        exitCode: 1,
        stdout: '',
        stderr: msg,
        executionTimeSec: 0,
        rawDiagnostics: [{ severity: 'error', line: 1, column: 1, message: msg, raw: msg }],
      },
      true
    );
    return { promise, stop: () => {} };
  }

  const totalTimeoutMs = Math.max(2000, (req.timeLimitSec + compileWarmupGraceSec) * 1000);
  timer = setTimeout(() => {
    finish(
      {
        compiled: true,
        ran: true,
        exitCode: 124,
        stdout: capturedStdout,
        stderr: capturedStderr || `Execution timed out after ${req.timeLimitSec} seconds.`,
        executionTimeSec: (performance.now() - startedAt) / 1000,
        rawDiagnostics: [],
        timedOut: true,
        runtimeError: {
          severity: 'runtime',
          line: 1,
          column: 1,
          message: `Time limit exceeded (${req.timeLimitSec}s) — possible infinite loop.`,
          raw: `Worker terminated after exceeding the ${req.timeLimitSec}s execution time limit.`,
        },
      },
      true
    );
  }, totalTimeoutMs);

  worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
    const data = event.data;
    if (!data) return;
    if (data.type === 'cf-asset-request' && typeof data.requestId === 'number' && data.pathname) {
      const targetWorker = worker;
      const reqId = data.requestId;
      const pathname = data.pathname;
      void (async () => {
        try {
          const res = await getPackAssetResponse(pathname, window.location.origin);
          if (res && targetWorker) {
            const buf = await res.arrayBuffer();
            const contentType = res.headers.get('content-type') || 'application/octet-stream';
            targetWorker.postMessage(
              { type: 'cf-asset-response', requestId: reqId, ok: true, buffer: buf, contentType },
              [buf]
            );
            return;
          }
        } catch {
          // Fall through to failure response
        }
        targetWorker?.postMessage({ type: 'cf-asset-response', requestId: reqId, ok: false });
      })();
      return;
    }
    if (data.type === 'stdout' && data.chunk) {
      capturedStdout += data.chunk;
      req.onStdout?.(data.chunk);
    } else if (data.type === 'stderr' && data.chunk) {
      capturedStderr += data.chunk;
      req.onStderr?.(data.chunk);
    } else if (data.type === 'status' && data.message) {
      req.onStatus?.(data.message);
      // Reset execution timeout once runtime transitions from compilation to running
      if (/running/i.test(data.message) && timer) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          finish(
            {
              compiled: true,
              ran: true,
              exitCode: 124,
              stdout: capturedStdout,
              stderr: capturedStderr || `Execution timed out after ${req.timeLimitSec} seconds.`,
              executionTimeSec: req.timeLimitSec,
              rawDiagnostics: [],
              timedOut: true,
              runtimeError: {
                severity: 'runtime',
                line: 1,
                column: 1,
                message: `Time limit exceeded (${req.timeLimitSec}s) — possible infinite loop.`,
                raw: `Program terminated after exceeding the ${req.timeLimitSec}s execution time limit.`,
              },
            },
            true
          );
        }, Math.max(1500, req.timeLimitSec * 1000));
      }
    } else if (data.type === 'plot' && data.plot) {
      capturedPlots.push(data.plot);
      req.onPlot?.(data.plot);
    } else if (data.type === 'done' && data.result) {
      finish(data.result, false);
    }
  };

  worker.onerror = (err) => {
    const msg = err.message || 'Worker crashed unexpectedly.';
    finish(
      {
        compiled: false,
        ran: false,
        exitCode: 1,
        stdout: capturedStdout,
        stderr: msg,
        executionTimeSec: (performance.now() - startedAt) / 1000,
        rawDiagnostics: [{ severity: 'error', line: 1, column: 1, message: msg, raw: msg }],
      },
      true
    );
  };

  worker.postMessage(payload);

  return {
    promise,
    stop: () => {
      finish(
        {
          compiled: true,
          ran: true,
          exitCode: 130,
          stdout: capturedStdout,
          stderr: capturedStderr || 'Execution stopped by user.',
          executionTimeSec: (performance.now() - startedAt) / 1000,
          rawDiagnostics: [],
          aborted: true,
          runtimeError: {
            severity: 'runtime',
            line: 1,
            column: 1,
            message: 'Stopped by user.',
            raw: 'Program execution was stopped by the user.',
          },
        },
        true
      );
    },
  };
}

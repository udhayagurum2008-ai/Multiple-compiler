import {
  loadInstalledPackRecords,
  markPackInstalled,
  unmarkPackInstalled,
} from '../storage/db';
import type { PackFileEntry, PackId, PackRuntimeStatus } from '../types/ide';
import { evictWarmWorkerByKey } from '../runtimes/workerRunner';
import { getPackDefinition, PACK_CATALOG } from './packCatalog';
import { deletePackAsset, hasPackAsset, putPackAsset } from './packStore';

const MAX_RETRIES = 3;

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function gunzipBytes(gzBytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support DecompressionStream("gzip").');
  }
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(gzBytes as unknown as BufferSource).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  await writePromise;
  return concatUint8Arrays(chunks);
}

async function fetchSinglePartWithRetry(
  url: string,
  expectedContentType: string,
  onDelta: (deltaBytes: number) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError');
    }
    let loadedThisAttempt = 0;

    try {
      // Append ?cf_dl=1 so the Workbox CacheFirst SW route never intercepts or caches raw chunk downloads
      const fetchUrl = `${url}${url.includes('?') ? '&' : '?'}cf_dl=1`;
      const response = await fetch(fetchUrl, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal,
      });

      if (response.type === 'opaque' || response.status === 0) {
        throw new Error(`Network proxy blocked ${url} (opaque response).`);
      }
      if (!response.ok) {
        if (response.status === 403) {
          throw new Error(
            `Access blocked while downloading ${url} (HTTP 403). Check network/proxy rules or refresh and retry.`
          );
        }
        throw new Error(`Could not download ${url} (HTTP ${response.status}).`);
      }

      // Guard against SPA/auth proxy returning an HTML login or index page instead of binary pack asset
      const respType = (response.headers.get('content-type') || '').toLowerCase();
      if (respType.includes('text/html') && !expectedContentType.includes('text/html')) {
        throw new Error(
          `Received HTML page instead of compiler asset for ${url}. Refresh the page and retry.`
        );
      }

      if (!response.body) {
        const buf = new Uint8Array(await response.arrayBuffer());
        loadedThisAttempt = buf.byteLength;
        onDelta(buf.byteLength);
        return buf;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loadedThisAttempt += value.byteLength;
          onDelta(value.byteLength);
        }
      }
      return concatUint8Arrays(chunks);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Roll back progress from this failed attempt before retrying
      if (loadedThisAttempt > 0) {
        onDelta(-loadedThisAttempt);
      }
      lastError = err;
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Failed to download ${url} after ${MAX_RETRIES} attempts.`);
}

async function downloadAndStoreEntry(
  entry: PackFileEntry,
  onDelta: (deltaBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const parts = entry.parts && entry.parts.length > 0 ? entry.parts : [{ url: entry.url, bytes: entry.bytes }];
  const downloadedParts: Uint8Array[] = [];

  for (const part of parts) {
    const partBytes = await fetchSinglePartWithRetry(part.url, entry.contentType, onDelta, signal);
    downloadedParts.push(partBytes);
  }

  const combined = downloadedParts.length === 1 ? downloadedParts[0] : concatUint8Arrays(downloadedParts);
  const finalBytes = entry.gzipped ? await gunzipBytes(combined) : combined;

  // Quick sanity check on WebAssembly magic header (\0asm) so corrupted files can never get cached
  if (entry.contentType === 'application/wasm') {
    if (
      finalBytes.byteLength < 8 ||
      finalBytes[0] !== 0x00 ||
      finalBytes[1] !== 0x61 ||
      finalBytes[2] !== 0x73 ||
      finalBytes[3] !== 0x6d
    ) {
      throw new Error(`Downloaded ${entry.url} is not a valid WebAssembly binary. Please retry.`);
    }
  }

  await putPackAsset(entry.url, finalBytes, entry.contentType);
}

export async function inspectAllPackStatuses(): Promise<Record<PackId, PackRuntimeStatus>> {
  const dbRecords = await loadInstalledPackRecords();
  const dbMap = new Map(dbRecords.map((r) => [r.packId, r]));

  const statuses = {} as Record<PackId, PackRuntimeStatus>;

  for (const def of PACK_CATALOG) {
    if (def.builtin) {
      statuses[def.id] = {
        packId: def.id,
        state: 'ready',
        bytesLoaded: 0,
        totalBytes: 0,
      };
      continue;
    }

    const dbRec = dbMap.get(def.id);
    let allStored = false;
    if (def.files.length > 0) {
      try {
        const checks = await Promise.all(def.files.map((f) => hasPackAsset(f.url)));
        allStored = checks.every(Boolean);
      } catch {
        allStored = false;
      }
    }

    if (allStored) {
      if (!dbRec) {
        await markPackInstalled(def.id, def.totalBytes);
      }
      statuses[def.id] = {
        packId: def.id,
        state: 'ready',
        bytesLoaded: def.totalBytes,
        totalBytes: def.totalBytes,
        installedAt: dbRec?.installedAt ?? Date.now(),
      };
    } else {
      if (dbRec) {
        await unmarkPackInstalled(def.id);
      }
      statuses[def.id] = {
        packId: def.id,
        state: 'not-downloaded',
        bytesLoaded: 0,
        totalBytes: def.totalBytes,
      };
    }
  }

  return statuses;
}

export async function downloadPackToCache(
  packId: PackId,
  onProgress: (bytesLoaded: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const def = getPackDefinition(packId);
  if (def.builtin) {
    onProgress(0, 0);
    return;
  }

  const isBundledApk =
    typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net';

  if (!isBundledApk && typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You are currently offline. Connect to the internet once to download this pack.');
  }

  let loadedBytes = 0;
  onProgress(0, def.totalBytes);

  for (const file of def.files) {
    if (signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError');
    }

    const alreadyPresent = await hasPackAsset(file.url);
    if (alreadyPresent) {
      loadedBytes += file.bytes;
      onProgress(Math.min(loadedBytes, def.totalBytes), def.totalBytes);
      continue;
    }

    await downloadAndStoreEntry(
      file,
      (delta) => {
        loadedBytes = Math.max(0, loadedBytes + delta);
        onProgress(Math.min(loadedBytes, def.totalBytes), def.totalBytes);
      },
      signal
    );
  }

  await markPackInstalled(packId, def.totalBytes);
  onProgress(def.totalBytes, def.totalBytes);
}

const PACK_TO_WORKER_KEY: Partial<Record<PackId, string>> = {
  clang: 'clang',
  python: 'python',
  'python-numpy': 'python',
  'python-matplotlib': 'python',
  java: 'java',
  sql: 'sql',
  lua: 'lua',
};

export async function deletePackFromCache(packId: PackId): Promise<void> {
  const def = getPackDefinition(packId);
  if (def.builtin) return;

  for (const file of def.files) {
    await deletePackAsset(file.url);
  }
  await unmarkPackInstalled(packId);
  const workerKey = PACK_TO_WORKER_KEY[packId];
  if (workerKey) {
    evictWarmWorkerByKey(workerKey);
  }
}

export async function isPackCached(packId: PackId): Promise<boolean> {
  const def = getPackDefinition(packId);
  if (def.builtin) return true;
  try {
    const checks = await Promise.all(def.files.map((f) => hasPackAsset(f.url)));
    return checks.every(Boolean);
  } catch {
    return false;
  }
}

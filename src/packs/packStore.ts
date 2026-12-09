/**
 * 3-Layer offline asset storage for runtime packs.
 * Works identically in both the main window thread AND Web Workers, even inside
 * storage-partitioned cross-origin iframes (such as AI Studio preview):
 *
 * Layer 1: Cache Storage (`codeforge-runtime-packs-v2`) — fastest persistent offline PWA storage.
 * Layer 2: IndexedDB (`codeforge-pack-blobs-v2`) — persistent fallback if Cache Storage is blocked.
 * Layer 3: In-Memory Map + Main-Thread→Worker `postMessage` bridge — guarantees pack downloads
 *          and WebAssembly execution work 100% even if ALL browser storage APIs are blocked!
 */

export const PACK_CACHE_NAME = 'codeforge-runtime-packs-v2';
const PACK_IDB_NAME = 'codeforge-pack-blobs-v2';
const PACK_IDB_STORE = 'assets';

const LEGACY_CACHES = ['codeforge-runtime-packs-v1', 'codeforge-app-scripts-v1'];

interface StoredAssetRecord {
  url: string;
  contentType: string;
  data: ArrayBuffer;
  savedAt: number;
}

// Layer 3 in-memory cache (per JS realm)
const memoryAssets = new Map<string, { data: ArrayBuffer; contentType: string }>();

function normalizePath(urlOrPath: string): string {
  try {
    if (urlOrPath.startsWith('/')) {
      const qIdx = urlOrPath.indexOf('?');
      return qIdx >= 0 ? urlOrPath.slice(0, qIdx) : urlOrPath;
    }
    const parsed = new URL(urlOrPath);
    return parsed.pathname;
  } catch {
    return urlOrPath;
  }
}

export async function cleanupLegacyCaches(): Promise<void> {
  if (typeof caches !== 'undefined') {
    for (const name of LEGACY_CACHES) {
      try {
        await caches.delete(name);
      } catch {
        // Ignore
      }
    }
  }
  if (typeof indexedDB !== 'undefined') {
    try {
      indexedDB.deleteDatabase('codeforge-pack-blobs-v1');
    } catch {
      // Ignore
    }
  }
}

let idbPromise: Promise<IDBDatabase> | null = null;

function openPackIdb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this browser context.'));
  }
  if (!idbPromise) {
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(PACK_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PACK_IDB_STORE)) {
          db.createObjectStore(PACK_IDB_STORE, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        idbPromise = null;
        reject(req.error ?? new Error('Failed to open offline pack IndexedDB.'));
      };
    });
  }
  return idbPromise;
}

async function idbPut(record: StoredAssetRecord): Promise<void> {
  const db = await openPackIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PACK_IDB_STORE, 'readwrite');
    tx.objectStore(PACK_IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store offline pack asset in IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted while saving pack asset.'));
  });
}

async function idbGet(pathname: string): Promise<StoredAssetRecord | null> {
  try {
    const db = await openPackIdb();
    return await new Promise<StoredAssetRecord | null>((resolve, reject) => {
      const tx = db.transaction(PACK_IDB_STORE, 'readonly');
      const req = tx.objectStore(PACK_IDB_STORE).get(pathname);
      req.onsuccess = () => resolve((req.result as StoredAssetRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbHas(pathname: string): Promise<boolean> {
  try {
    const db = await openPackIdb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(PACK_IDB_STORE, 'readonly');
      const req = tx.objectStore(PACK_IDB_STORE).getKey(pathname);
      req.onsuccess = () => resolve(req.result !== undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return false;
  }
}

async function idbDelete(pathname: string): Promise<void> {
  try {
    const db = await openPackIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PACK_IDB_STORE, 'readwrite');
      tx.objectStore(PACK_IDB_STORE).delete(pathname);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  }
}

// Worker → Main-thread asset bridge (active ONLY inside Web Workers)
const isWorkerScope =
  typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function';

const pendingBridgeRequests = new Map<
  number,
  { resolve: (res: Response | null) => void; timer: ReturnType<typeof setTimeout> }
>();
let nextBridgeRequestId = 1;
let bridgeListenerInstalled = false;

function ensureWorkerBridgeListener() {
  if (!isWorkerScope || bridgeListenerInstalled) return;
  bridgeListenerInstalled = true;
  self.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as {
      type?: string;
      requestId?: number;
      ok?: boolean;
      buffer?: ArrayBuffer;
      contentType?: string;
    };
    if (!data || data.type !== 'cf-asset-response' || typeof data.requestId !== 'number') return;
    const pending = pendingBridgeRequests.get(data.requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingBridgeRequests.delete(data.requestId);
    if (data.ok && data.buffer) {
      const headers = new Headers();
      headers.set('Content-Type', data.contentType || 'application/octet-stream');
      headers.set('Content-Length', String(data.buffer.byteLength));
      pending.resolve(new Response(data.buffer, { status: 200, headers }));
    } else {
      pending.resolve(null);
    }
  });
}

function requestAssetFromMainThread(pathname: string): Promise<Response | null> {
  if (!isWorkerScope) return Promise.resolve(null);
  ensureWorkerBridgeListener();
  const requestId = nextBridgeRequestId++;
  return new Promise<Response | null>((resolve) => {
    const timer = setTimeout(() => {
      pendingBridgeRequests.delete(requestId);
      resolve(null);
    }, 15000);
    pendingBridgeRequests.set(requestId, { resolve, timer });
    self.postMessage({ type: 'cf-asset-request', requestId, pathname });
  });
}

/**
 * Stores a downloaded & decompressed runtime asset for offline use.
 * Always keeps an in-memory copy and persists to Cache Storage (or IndexedDB fallback).
 */
export async function putPackAsset(
  urlPath: string,
  bytes: Uint8Array,
  contentType: string
): Promise<void> {
  const pathname = normalizePath(urlPath);
  const copyBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;

  // Always populate in-memory fallback immediately so the session works even if all disk storage is blocked
  memoryAssets.set(pathname, { data: copyBuffer, contentType });

  let storedInCache = false;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      const headers = new Headers();
      headers.set('Content-Type', contentType);
      headers.set('Content-Length', String(copyBuffer.byteLength));
      await cache.put(pathname, new Response(copyBuffer.slice(0), { status: 200, headers }));
      storedInCache = true;
    } catch {
      storedInCache = false;
    }
  }

  if (!storedInCache) {
    try {
      await idbPut({
        url: pathname,
        contentType,
        data: copyBuffer.slice(0),
        savedAt: Date.now(),
      });
    } catch {
      // In-memory map still holds the asset for this session!
    }
  }
}

/**
 * Checks whether an offline runtime asset is stored in memory, Cache Storage, or IndexedDB.
 */
export async function hasPackAsset(urlPath: string): Promise<boolean> {
  const pathname = normalizePath(urlPath);
  if (memoryAssets.has(pathname)) return true;

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      const match = await cache.match(pathname);
      if (match) return true;
    } catch {
      // Fall through to IndexedDB
    }
  }
  return await idbHas(pathname);
}

/**
 * Retrieves an offline runtime asset as a standard `Response`.
 * Checks: In-Memory → Cache Storage → IndexedDB → (if in Worker) Main-Thread Bridge.
 */
export async function getPackAssetResponse(
  urlPath: string,
  origin?: string
): Promise<Response | null> {
  const pathname = normalizePath(urlPath);

  const mem = memoryAssets.get(pathname);
  if (mem) {
    const headers = new Headers();
    headers.set('Content-Type', mem.contentType || 'application/octet-stream');
    headers.set('Content-Length', String(mem.data.byteLength));
    return new Response(mem.data.slice(0), { status: 200, headers });
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      const match =
        (await cache.match(pathname)) ||
        (origin ? await cache.match(`${origin}${pathname}`) : undefined);
      if (match) {
        return match.clone();
      }
    } catch {
      // Fall through to IndexedDB
    }
  }

  const rec = await idbGet(pathname);
  if (rec) {
    const headers = new Headers();
    headers.set('Content-Type', rec.contentType || 'application/octet-stream');
    headers.set('Content-Length', String(rec.data.byteLength));
    return new Response(rec.data.slice(0), { status: 200, headers });
  }

  // Final fallback for Web Workers inside storage-partitioned iframes: ask the main thread!
  if (isWorkerScope) {
    return await requestAssetFromMainThread(pathname);
  }

  return null;
}

/**
 * Deletes an offline runtime asset from memory, Cache Storage, and IndexedDB.
 */
export async function deletePackAsset(urlPath: string): Promise<void> {
  const pathname = normalizePath(urlPath);
  memoryAssets.delete(pathname);
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(PACK_CACHE_NAME);
      await cache.delete(pathname);
    } catch {
      // Ignore cache delete errors
    }
  }
  await idbDelete(pathname);
}

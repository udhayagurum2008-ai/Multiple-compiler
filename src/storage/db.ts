import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, type CodeTab, type IDESettings, type PackId } from '../types/ide';

interface CodeForgeSchema extends DBSchema {
  tabs: {
    key: string;
    value: CodeTab;
  };
  settings: {
    key: string;
    value: IDESettings;
  };
  installedPacks: {
    key: PackId;
    value: {
      packId: PackId;
      installedAt: number;
      totalBytes: number;
    };
  };
  meta: {
    key: string;
    value: string;
  };
}

const DB_NAME = 'codeforge-offline-ide-v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CodeForgeSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<CodeForgeSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<CodeForgeSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tabs')) {
          db.createObjectStore('tabs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
        if (!db.objectStoreNames.contains('installedPacks')) {
          db.createObjectStore('installedPacks', { keyPath: 'packId' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export async function loadSettings(): Promise<IDESettings> {
  try {
    const db = await getDb();
    const stored = await db.get('settings', 'current');
    if (!stored) return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...stored };
    return {
      ...merged,
      cppMode: merged.cppMode === 'turbo' ? 'turbo' : 'gcc',
      terminalTheme: merged.terminalTheme === 'dark' ? 'dark' : 'follow',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: IDESettings): Promise<void> {
  try {
    const db = await getDb();
    await db.put('settings', settings, 'current');
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export async function loadTabs(): Promise<CodeTab[]> {
  try {
    const db = await getDb();
    const tabs = await db.getAll('tabs');
    return tabs.sort((a, b) => (a.order ?? a.updatedAt) - (b.order ?? b.updatedAt));
  } catch {
    return [];
  }
}

export async function saveTab(tab: CodeTab): Promise<void> {
  try {
    const db = await getDb();
    await db.put('tabs', tab);
  } catch {
    // Ignore
  }
}

export async function saveAllTabs(tabs: CodeTab[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction('tabs', 'readwrite');
    await tx.store.clear();
    for (const tab of tabs) {
      await tx.store.put(tab);
    }
    await tx.done;
  } catch {
    // Ignore
  }
}

export async function deleteTabFromDb(tabId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('tabs', tabId);
  } catch {
    // Ignore
  }
}

export async function loadActiveTabId(): Promise<string | null> {
  try {
    const db = await getDb();
    return (await db.get('meta', 'activeTabId')) ?? null;
  } catch {
    return null;
  }
}

export async function saveActiveTabId(tabId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.put('meta', tabId, 'activeTabId');
  } catch {
    // Ignore
  }
}

export async function loadInstalledPackRecords(): Promise<
  Array<{ packId: PackId; installedAt: number; totalBytes: number }>
> {
  try {
    const db = await getDb();
    return await db.getAll('installedPacks');
  } catch {
    return [];
  }
}

export async function markPackInstalled(packId: PackId, totalBytes: number): Promise<void> {
  try {
    const db = await getDb();
    await db.put('installedPacks', {
      packId,
      installedAt: Date.now(),
      totalBytes,
    });
  } catch {
    // Ignore
  }
}

export async function unmarkPackInstalled(packId: PackId): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('installedPacks', packId);
  } catch {
    // Ignore
  }
}

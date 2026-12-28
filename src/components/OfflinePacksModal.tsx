import React from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { formatBytes, PACK_CATALOG } from '../packs/packCatalog';
import type { PackId, PackRuntimeStatus } from '../types/ide';
import { ModalDialog } from './ModalDialog';

interface OfflinePacksModalProps {
  open: boolean;
  isOnline: boolean;
  statuses: Record<PackId, PackRuntimeStatus>;
  onClose: () => void;
  onDownload: (packId: PackId) => void;
  onDownloadAll: () => void;
  onCancelDownload: (packId: PackId) => void;
  onDelete: (packId: PackId) => void;
}

export const OfflinePacksModal: React.FC<OfflinePacksModalProps> = ({
  open,
  isOnline,
  statuses,
  onClose,
  onDownload,
  onDownloadAll,
  onCancelDownload,
  onDelete,
}) => {
  const hasMissingPacks = PACK_CATALOG.some(
    (def) => !def.builtin && statuses[def.id]?.state !== 'ready'
  );
  const anyDownloading = PACK_CATALOG.some((def) => statuses[def.id]?.state === 'downloading');

  const totalInstalledBytes = PACK_CATALOG.reduce((acc, def) => {
    const st = statuses[def.id];
    return acc + (st?.state === 'ready' ? def.totalBytes : 0);
  }, 0);

  return (
    <ModalDialog
      open={open}
      labelledBy="offline-packs-title"
      onClose={onClose}
      className="max-w-3xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="space-y-1">
          <h1
            id="offline-packs-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            Offline Language Packs
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Download each compiler once to store it locally in Cache Storage / IndexedDB. After downloading, it runs 100% offline with zero internet calls.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Offline Packs"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

        {/* Storage & Connectivity Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#0B1120]">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <HardDrive className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>
              Stored offline:{' '}
              <strong className="font-mono">{formatBytes(totalInstalledBytes)}</strong>
            </span>
          </div>
          {!isOnline ? (
            <div className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>You are offline — downloaded packs work normally</span>
            </div>
          ) : (
            hasMissingPacks && (
              <button
                type="button"
                disabled={anyDownloading}
                onClick={onDownloadAll}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{anyDownloading ? 'Downloading...' : 'Download All Packs'}</span>
              </button>
            )
          )}
        </div>

        {/* Pack List */}
        <div className="flex-1 divide-y divide-slate-200 overflow-y-auto px-5 dark:divide-slate-800">
          {PACK_CATALOG.map((def) => {
            const st = statuses[def.id] ?? {
              packId: def.id,
              state: 'not-downloaded',
              bytesLoaded: 0,
              totalBytes: def.totalBytes,
            };

            const isReady = st.state === 'ready';
            const isDownloading = st.state === 'downloading';
            const isError = st.state === 'error';
            const pct =
              def.totalBytes > 0
                ? Math.min(100, Math.round((st.bytesLoaded / def.totalBytes) * 100))
                : 100;

            const missingDeps = (def.requires || []).filter(
              (reqId) => statuses[reqId]?.state !== 'ready'
            );

            return (
              <div key={def.id} className="py-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {def.name}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                        {def.builtin ? 'Built-in' : formatBytes(def.totalBytes)}
                      </span>
                      {def.optional && (
                        <>
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Optional
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {def.subtitle}
                    </p>

                    <div className="flex items-center gap-2 pt-0.5 text-xs">
                      {isReady ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Ready offline
                        </span>
                      ) : isDownloading ? (
                        <span className="font-mono font-medium text-sky-700 dark:text-sky-400">
                          Downloading {formatBytes(st.bytesLoaded)} / {formatBytes(def.totalBytes)} ({pct}%)
                        </span>
                      ) : isError ? (
                        <span className="font-medium text-rose-600 dark:text-rose-400">
                          {st.errorMessage || 'Download failed'}
                        </span>
                      ) : (
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Not downloaded
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {def.builtin ? (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Always included
                      </span>
                    ) : isReady ? (
                      <button
                        type="button"
                        onClick={() => onDelete(def.id)}
                        aria-label={`Delete ${def.name} offline pack`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    ) : isDownloading ? (
                      <button
                        type="button"
                        onClick={() => onCancelDownload(def.id)}
                        aria-label={`Cancel ${def.name} download`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    ) : isError ? (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onDownload(def.id)}
                        aria-label={`Retry downloading ${def.name}`}
                        className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!isOnline || missingDeps.length > 0}
                        onClick={() => onDownload(def.id)}
                        aria-label={`Download ${def.name}`}
                        title={
                          !isOnline
                            ? 'Connect to the internet once to download'
                            : missingDeps.length > 0
                            ? 'Download required parent pack first'
                            : `Download ${def.name}`
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:border disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {!isOnline
                            ? 'Offline'
                            : missingDeps.length > 0
                            ? 'Needs Base Pack'
                            : 'Download'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Real Byte Progress Bar */}
                {isDownloading && (
                  <div
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${def.name} download progress`}
                    className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  >
                    <div
                      className="h-full bg-sky-500 transition-all duration-150"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            Done
          </button>
        </div>
    </ModalDialog>
  );
};

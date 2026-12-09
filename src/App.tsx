import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, GraduationCap } from 'lucide-react';
import { applySafeFixToCode, buildCoachReport } from './coach/errorCoach';
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor';
import { ConsolePanel } from './components/ConsolePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorCoachPanel } from './components/ErrorCoachPanel';
import { OfflinePacksModal } from './components/OfflinePacksModal';
import { ProgrammerKeyboard } from './components/ProgrammerKeyboard';
import { SamplesModal } from './components/SamplesModal';
import { SettingsModal } from './components/SettingsModal';
import { TabBar } from './components/TabBar';
import { TopToolbar } from './components/TopToolbar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatBytes, getPackDefinition, PACK_CATALOG } from './packs/packCatalog';
import {
  deletePackFromCache,
  downloadPackToCache,
  inspectAllPackStatuses,
} from './packs/packManager';
import { getLanguagePlugin, inferLanguageFromFileName } from './runtimes/registry';
import {
  deleteTabFromDb,
  loadActiveTabId,
  loadSettings,
  loadTabs,
  saveActiveTabId,
  saveSettings,
  saveTab,
} from './storage/db';
import {
  DEFAULT_SETTINGS,
  type CoachReport,
  type CodeTab,
  type CppCompatibilityMode,
  type ExecutionResult,
  type IDESettings,
  type LanguageId,
  type PackId,
  type PackRuntimeStatus,
  type PlotImage,
  type RunningHandle,
  type SafeFixPatch,
  type SampleProgram,
} from './types/ide';

function createInitialTab(language: LanguageId = 'javascript'): CodeTab {
  const plugin = getLanguagePlugin(language);
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: plugin.defaultFileName,
    language,
    code: plugin.defaultCode,
    stdin: '',
    expectedOutput: '',
    updatedAt: Date.now(),
  };
}

function buildInitialPackStatuses(): Record<PackId, PackRuntimeStatus> {
  const map = {} as Record<PackId, PackRuntimeStatus>;
  for (const def of PACK_CATALOG) {
    map[def.id] = {
      packId: def.id,
      state: def.builtin ? 'ready' : 'not-downloaded',
      bytesLoaded: 0,
      totalBytes: def.totalBytes,
    };
  }
  return map;
}

type MobilePane = 'workspace' | 'coach';

export default function App() {
  const isOnline = useOnlineStatus();
  const [settings, setSettings] = useState<IDESettings>(DEFAULT_SETTINGS);
  const [tabs, setTabs] = useState<CodeTab[]>(() => [createInitialTab('javascript')]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [packStatuses, setPackStatuses] = useState<Record<PackId, PackRuntimeStatus>>(
    buildInitialPackStatuses
  );

  // Modals & responsive pane state
  const [packsOpen, setPacksOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('workspace');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [liveStdout, setLiveStdout] = useState('');
  const [liveStderr, setLiveStderr] = useState('');
  const [plots, setPlots] = useState<PlotImage[]>([]);
  const [lastResult, setLastResult] = useState<ExecutionResult | null>(null);
  const [coachReport, setCoachReport] = useState<CoachReport>({
    outcome: 'idle',
    studentName: DEFAULT_SETTINGS.studentName,
    headline: '',
    subline: '',
    diagnostics: [],
  });

  const editorRef = useRef<CodeEditorHandle | null>(null);
  const runningHandleRef = useRef<RunningHandle | null>(null);
  const packAbortersRef = useRef<Map<PackId, AbortController>>(new Map());
  const packInFlightRef = useRef<Map<PackId, Promise<boolean>>>(new Map());
  const hydratedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Hydrate tabs, settings, and offline pack statuses from IndexedDB & Cache Storage
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedSettings, loadedTabs, savedActiveId, statuses] = await Promise.all([
        loadSettings(),
        loadTabs(),
        loadActiveTabId(),
        inspectAllPackStatuses(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setPackStatuses(statuses);

      if (loadedTabs.length > 0) {
        setTabs(loadedTabs);
        const targetId =
          savedActiveId && loadedTabs.some((t) => t.id === savedActiveId)
            ? savedActiveId
            : loadedTabs[0].id;
        setActiveTabId(targetId);
      } else {
        const starter = createInitialTab('javascript');
        setTabs([starter]);
        setActiveTabId(starter.id);
        await saveTab(starter);
      }
      setCoachReport((prev) => ({ ...prev, studentName: loadedSettings.studentName }));
      hydratedRef.current = true;
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Sync Tailwind dark class and theme-color meta tag
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', settings.theme === 'dark' ? '#0B1120' : '#FFFFFF');
    }
  }, [settings.theme]);

  // Keep student name synced in idle/existing coach report
  useEffect(() => {
    setCoachReport((prev) =>
      prev.studentName === settings.studentName
        ? prev
        : {
            ...prev,
            studentName: settings.studentName,
            headline: prev.headline.replaceAll(prev.studentName, settings.studentName),
          }
    );
  }, [settings.studentName]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const activePlugin = getLanguagePlugin(activeTab.language);

  const installedPackIds = useMemo(
    () =>
      (Object.values(packStatuses) as PackRuntimeStatus[])
        .filter((s) => s.state === 'ready')
        .map((s) => s.packId),
    [packStatuses]
  );

  // Persist active tab ID
  useEffect(() => {
    if (hydratedRef.current && activeTab?.id) {
      void saveActiveTabId(activeTab.id);
    }
  }, [activeTab?.id]);

  const updateSettings = useCallback((next: IDESettings) => {
    setSettings(next);
    void saveSettings(next);
  }, []);

  const updateActiveTab = useCallback(
    (patch: Partial<CodeTab>) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTab.id) return t;
          const updated = { ...t, ...patch, updatedAt: Date.now() };
          void saveTab(updated);
          return updated;
        })
      );
    },
    [activeTab.id]
  );

  // Offline Pack actions
  const handleDownloadPack = useCallback(
    (
      packId: PackId,
      onProgressExtra?: (bytesLoaded: number, totalBytes: number) => void
    ): Promise<boolean> => {
      const existingPromise = packInFlightRef.current.get(packId);
      if (existingPromise) {
        return existingPromise;
      }

      const def = getPackDefinition(packId);
      const controller = new AbortController();
      packAbortersRef.current.set(packId, controller);

      setPackStatuses((prev) => ({
        ...prev,
        [packId]: {
          packId,
          state: 'downloading',
          bytesLoaded: 0,
          totalBytes: def.totalBytes,
        },
      }));

      const promise = (async () => {
        try {
          await downloadPackToCache(
            packId,
            (bytesLoaded, totalBytes) => {
              setPackStatuses((prev) => ({
                ...prev,
                [packId]: {
                  packId,
                  state: 'downloading',
                  bytesLoaded,
                  totalBytes,
                },
              }));
              onProgressExtra?.(bytesLoaded, totalBytes);
            },
            controller.signal
          );

          setPackStatuses((prev) => ({
            ...prev,
            [packId]: {
              packId,
              state: 'ready',
              bytesLoaded: def.totalBytes,
              totalBytes: def.totalBytes,
              installedAt: Date.now(),
            },
          }));
          showToast(`${def.name} is ready offline.`);
          return true;
        } catch (err) {
          const aborted = err instanceof DOMException && err.name === 'AbortError';
          setPackStatuses((prev) => ({
            ...prev,
            [packId]: {
              packId,
              state: aborted ? 'not-downloaded' : 'error',
              bytesLoaded: 0,
              totalBytes: def.totalBytes,
              errorMessage: aborted
                ? undefined
                : err instanceof Error
                ? err.message
                : 'Download failed',
            },
          }));
          return false;
        } finally {
          packAbortersRef.current.delete(packId);
          packInFlightRef.current.delete(packId);
        }
      })();

      packInFlightRef.current.set(packId, promise);
      return promise;
    },
    [showToast]
  );

  const handleDownloadAllPacks = useCallback(async () => {
    for (const def of PACK_CATALOG) {
      if (def.builtin) continue;
      if (packStatuses[def.id]?.state === 'ready') continue;
      const ok = await handleDownloadPack(def.id);
      if (!ok) break;
    }
  }, [packStatuses, handleDownloadPack]);

  const handleCancelPackDownload = useCallback((packId: PackId) => {
    const ctrl = packAbortersRef.current.get(packId);
    if (ctrl) {
      ctrl.abort();
      packAbortersRef.current.delete(packId);
    }
  }, []);

  const handleDeletePack = useCallback(
    async (packId: PackId) => {
      const def = getPackDefinition(packId);
      await deletePackFromCache(packId);
      setPackStatuses((prev) => ({
        ...prev,
        [packId]: {
          packId,
          state: 'not-downloaded',
          bytesLoaded: 0,
          totalBytes: def.totalBytes,
        },
      }));
      showToast(`Deleted ${def.name} from offline storage.`);
    },
    [showToast]
  );

  // Core Compile & Run Pipeline
  const executeActiveTab = useCallback(
    async (compileOnly: boolean, stdinOverride?: string, languageOverride?: LanguageId) => {
      if (isRunning) return;

      const targetLanguage = languageOverride ?? activeTab.language;
      const plugin = getLanguagePlugin(targetLanguage);
      const effectiveInstalled = new Set<PackId>(installedPackIds);

      // Determine all packs required to run this program (including Python optional NumPy/Matplotlib)
      const neededPacks: PackId[] = [];
      if (!effectiveInstalled.has(plugin.packId)) {
        neededPacks.push(plugin.packId);
      }
      if (targetLanguage === 'python' && !compileOnly) {
        const usesMatplotlib = /\b(?:import\s+matplotlib|from\s+matplotlib)\b/.test(activeTab.code);
        const usesNumpy = usesMatplotlib || /\b(?:import\s+numpy|from\s+numpy)\b/.test(activeTab.code);
        if (usesNumpy && !effectiveInstalled.has('python-numpy')) {
          neededPacks.push('python-numpy');
        }
        if (usesMatplotlib && !effectiveInstalled.has('python-matplotlib')) {
          neededPacks.push('python-matplotlib');
        }
      }

      if (neededPacks.length > 0) {
        const firstMissingDef = getPackDefinition(neededPacks[0]);
        if (!isOnline) {
          const msg = `Cannot run ${plugin.name} — the ${firstMissingDef.name} has not been downloaded yet and you are offline. Connect to the internet once to download it.`;
          setLastResult(null);
          setLiveStdout('');
          setLiveStderr(msg);
          setCoachReport({
            outcome: 'compile-blocked',
            studentName: settings.studentName,
            headline: `${settings.studentName}, download the offline pack first:`,
            subline: msg,
            diagnostics: [],
          });
          setMobilePane('workspace');
          return;
        }

        // Seamless 1-click experience when online: auto-download needed pack(s) with live progress, then run immediately!
        setMobilePane('workspace');
        setIsRunning(true);
        setLiveStdout('');
        setLiveStderr('');
        setPlots([]);
        setLastResult(null);

        for (const pId of neededPacks) {
          const pDef = getPackDefinition(pId);
          setStatusMessage(
            `Downloading ${pDef.name} (${formatBytes(pDef.totalBytes)}) for offline use...`
          );
          runningHandleRef.current = {
            promise: Promise.resolve({
              compiled: false,
              ran: false,
              exitCode: 1,
              stdout: '',
              stderr: '',
              executionTimeSec: 0,
              rawDiagnostics: [],
            }),
            stop: () => handleCancelPackDownload(pId),
          };
          const ok = await handleDownloadPack(pId, (loaded, total) => {
            const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 100;
            setStatusMessage(
              `Downloading ${pDef.name} — ${formatBytes(loaded)} / ${formatBytes(total)} (${pct}%)...`
            );
          });
          runningHandleRef.current = null;

          if (!ok) {
            setIsRunning(false);
            setStatusMessage('');
            const failMsg = `Could not download ${pDef.name}. Check your connection and click Run or open Offline Packs to retry.`;
            setLiveStderr(failMsg);
            setCoachReport({
              outcome: 'compile-blocked',
              studentName: settings.studentName,
              headline: `${settings.studentName}, the offline pack download did not finish:`,
              subline: failMsg,
              diagnostics: [],
            });
            setMobilePane('workspace');
            return;
          }
          effectiveInstalled.add(pId);
        }
      } else {
        setMobilePane('workspace');
        setIsRunning(true);
        setLiveStdout('');
        setLiveStderr('');
        setPlots([]);
        setLastResult(null);
      }

      const effectiveStdin = stdinOverride !== undefined ? stdinOverride : activeTab.stdin;
      setStatusMessage(compileOnly ? 'Checking code for errors...' : 'Compiling & checking code...');

      const handle = plugin.run({
        code: activeTab.code,
        stdin: effectiveStdin,
        compileOnly,
        timeLimitSec: settings.timeLimitSec,
        strictMode: settings.strictMode,
        cppMode: settings.cppMode,
        fileName: activeTab.title,
        installedPacks: Array.from(effectiveInstalled),
        onStdout: (chunk) => setLiveStdout((prev) => prev + chunk),
        onStderr: (chunk) => setLiveStderr((prev) => prev + chunk),
        onStatus: (msg) => setStatusMessage(msg),
        onPlot: (plot) => setPlots((prev) => [...prev, plot]),
      });

      runningHandleRef.current = handle;
      const result = await handle.promise;
      runningHandleRef.current = null;
      setIsRunning(false);
      setStatusMessage('');
      if (result.stdout) {
        setLiveStdout((prev) => (prev.length > 0 ? prev : result.stdout));
      }
      if (result.stderr) {
        setLiveStderr((prev) => (prev.length > 0 ? prev : result.stderr));
      }
      setLastResult(result);

      const report = buildCoachReport({
        studentName: settings.studentName,
        language: targetLanguage,
        code: activeTab.code,
        expectedOutput: activeTab.expectedOutput,
        strictMode: settings.strictMode,
        compileOnly,
        result,
      });
      setCoachReport(report);

      // On narrow screens, switch to Coach only when errors block running; keep Code & Output visible on success/input!
      if (report.outcome === 'compile-blocked' || report.outcome === 'runtime-error') {
        setMobilePane('coach');
      } else {
        setMobilePane('workspace');
      }
    },
    [
      isRunning,
      activeTab,
      isOnline,
      settings.studentName,
      settings.timeLimitSec,
      settings.strictMode,
      settings.cppMode,
      installedPackIds,
      handleDownloadPack,
      handleCancelPackDownload,
    ]
  );

  const handleStop = useCallback(() => {
    runningHandleRef.current?.stop();
  }, []);

  const handleSubmitInlineInput = useCallback(
    (typedLine: string) => {
      const nextStdin = activeTab.stdin
        ? `${activeTab.stdin.replace(/\n$/, '')}\n${typedLine}`
        : typedLine;
      updateActiveTab({ stdin: nextStdin });
      void executeActiveTab(false, nextStdin);
    },
    [activeTab.stdin, updateActiveTab, executeActiveTab]
  );

  const handleLanguageChange = useCallback(
    (nextLang: LanguageId) => {
      const prevPlugin = getLanguagePlugin(activeTab.language);
      const nextPlugin = getLanguagePlugin(nextLang);
      const isDefaultCode = activeTab.code.trim() === prevPlugin.defaultCode.trim();
      const baseName = activeTab.title.replace(/\.[^.]+$/, '');
      const nextTitle = `${baseName}${nextPlugin.extension}`;
      updateActiveTab({
        language: nextLang,
        title: nextTitle,
        code: isDefaultCode ? nextPlugin.defaultCode : activeTab.code,
      });
      setLastResult(null);
      setLiveStdout('');
      setLiveStderr('');
      setPlots([]);
      setCoachReport({
        outcome: 'idle',
        studentName: settings.studentName,
        headline: '',
        subline: '',
        diagnostics: [],
      });
    },
    [activeTab.language, activeTab.code, activeTab.title, updateActiveTab, settings.studentName]
  );

  const handleNewTab = useCallback(() => {
    const plugin = getLanguagePlugin(activeTab.language);
    const count = tabs.filter((t) => t.language === activeTab.language).length + 1;
    const base = plugin.defaultFileName.replace(/\.[^.]+$/, '');
    const newTab: CodeTab = {
      id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${base}${count}${plugin.extension}`,
      language: activeTab.language,
      code: plugin.defaultCode,
      stdin: '',
      expectedOutput: '',
      updatedAt: Date.now(),
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    void saveTab(newTab);
  }, [activeTab.language, tabs]);

  const handleDeleteTab = useCallback(
    (id: string) => {
      if (tabs.length <= 1) return;
      const idx = tabs.findIndex((t) => t.id === id);
      const remaining = tabs.filter((t) => t.id !== id);
      setTabs(remaining);
      if (id === activeTab.id) {
        const nextIdx = Math.min(idx, remaining.length - 1);
        setActiveTabId(remaining[nextIdx].id);
      }
      void deleteTabFromDb(id);
    },
    [tabs, activeTab.id]
  );

  const handleRenameTab = useCallback((id: string, newTitle: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const inferred = inferLanguageFromFileName(newTitle);
        const updated: CodeTab = {
          ...t,
          title: newTitle,
          language: inferred ?? t.language,
          updatedAt: Date.now(),
        };
        void saveTab(updated);
        return updated;
      })
    );
  }, []);

  const handleOpenLocalFile = useCallback(
    async (file: File) => {
      const content = await file.text();
      const lang = inferLanguageFromFileName(file.name) ?? activeTab.language;
      const newTab: CodeTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: file.name,
        language: lang,
        code: content,
        stdin: '',
        expectedOutput: '',
        updatedAt: Date.now(),
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      void saveTab(newTab);
      showToast(`Opened ${file.name}`);
    },
    [activeTab.language, showToast]
  );

  const handleDownloadActiveTab = useCallback(() => {
    const plugin = getLanguagePlugin(activeTab.language);
    const fileName = activeTab.title.includes('.')
      ? activeTab.title
      : `${activeTab.title}${plugin.extension}`;
    const blob = new Blob([activeTab.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Saved ${fileName}`);
  }, [activeTab, showToast]);

  const handleLoadSample = useCallback(
    (sample: SampleProgram, openInNewTab: boolean) => {
      const plugin = getLanguagePlugin(sample.language);
      const slug = sample.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const title =
        sample.language === 'java'
          ? (() => {
              const m = /\bpublic\s+class\s+([A-Za-z_$]\w*)/.exec(sample.code);
              return m ? `${m[1]}.java` : 'Main.java';
            })()
          : `${slug}${plugin.extension}`;

      if (sample.cppMode) {
        updateSettings({ ...settings, cppMode: sample.cppMode });
      }

      if (openInNewTab) {
        const newTab: CodeTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          language: sample.language,
          code: sample.code,
          stdin: sample.sampleStdin ?? '',
          expectedOutput: sample.expectedOutput ?? '',
          updatedAt: Date.now(),
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        void saveTab(newTab);
      } else {
        updateActiveTab({
          title,
          language: sample.language,
          code: sample.code,
          stdin: sample.sampleStdin ?? '',
          expectedOutput: sample.expectedOutput ?? '',
        });
      }

      setLastResult(null);
      setLiveStdout('');
      setLiveStderr('');
      setPlots([]);
      setCoachReport({
        outcome: 'idle',
        studentName: settings.studentName,
        headline: '',
        subline: '',
        diagnostics: [],
      });
      setMobilePane('workspace');
      showToast(`Loaded "${sample.title}"`);
    },
    [settings, updateSettings, updateActiveTab, showToast]
  );

  const handleApplyFix = useCallback(
    (patch: SafeFixPatch) => {
      const nextCode = applySafeFixToCode(activeTab.code, patch.line, patch.replacementLine);
      updateActiveTab({ code: nextCode });
      editorRef.current?.jumpToLine(patch.line);
      showToast(`Applied fix on line ${patch.line}. Click Run to re-check!`);
    },
    [activeTab.code, updateActiveTab, showToast]
  );

  // Global IDE Keyboard Shortcuts: F9 Compile, F10 Run, F11 Compile & Run, Ctrl+Enter Run, Ctrl+S Save
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        void executeActiveTab(true);
      } else if (e.key === 'F10' || e.key === 'F11') {
        e.preventDefault();
        void executeActiveTab(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void executeActiveTab(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveTab(activeTab);
        showToast(`Autosaved ${activeTab.title} offline`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeActiveTab, activeTab, showToast]);

  const isCurrentPackReady = packStatuses[activePlugin.packId]?.state === 'ready';

  return (
    <ErrorBoundary areaName="CodeForge IDE">
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
        {/* Top Toolbar */}
        <TopToolbar
          language={activeTab.language}
          cppMode={settings.cppMode}
          theme={settings.theme}
          isRunning={isRunning}
          isOnline={isOnline}
          packStatuses={packStatuses}
          onLanguageChange={handleLanguageChange}
          onCppModeChange={(mode: CppCompatibilityMode) => {
            if (mode === settings.cppMode) return;
            updateSettings({ ...settings, cppMode: mode });
            setLastResult(null);
            setLiveStdout('');
            setLiveStderr('');
            setCoachReport({
              outcome: 'idle',
              studentName: settings.studentName,
              headline: '',
              subline: '',
              diagnostics: [],
            });
            showToast(mode === 'turbo' ? 'Switched to Turbo C++ mode' : 'Switched to Dev-C++ mode');
          }}
          onCompile={() => void executeActiveTab(true)}
          onRun={() => void executeActiveTab(false)}
          onStop={handleStop}
          onOpenSamples={() => setSamplesOpen(true)}
          onOpenPacks={() => setPacksOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleTheme={() =>
            updateSettings({
              ...settings,
              theme: settings.theme === 'dark' ? 'light' : 'dark',
            })
          }
        />

        {/* Compact View Switcher (visible < lg) — Editor & Console stay stacked together! */}
        <nav
          aria-label="Workspace panes"
          className="flex items-center border-b border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-[#0F172A]"
        >
          <button
            type="button"
            onClick={() => setMobilePane('workspace')}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
              mobilePane === 'workspace'
                ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Code &amp; Output</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('coach')}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
              mobilePane === 'coach'
                ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Error Coach{coachReport.diagnostics.length > 0 ? ` (${coachReport.diagnostics.length})` : ''}
            </span>
          </button>
        </nav>

        {/* Main Workspace Grid: Desktop 2-column (Left: Editor + Console, Right: Error Coach) */}
        <main className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Column: Editor + Bottom Console (BOTH visible simultaneously on all viewports!) */}
          <div
            className={`flex min-w-0 flex-1 flex-col overflow-hidden ${
              mobilePane === 'coach' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Editor Pane */}
            <div
              className={`flex flex-col overflow-hidden ${
                keyboardOpen
                  ? 'min-h-[150px] flex-[1.2]'
                  : 'min-h-0 flex-[1.15] lg:flex-[1.35]'
              }`}
            >
              <TabBar
                tabs={tabs}
                activeTabId={activeTab.id}
                keyboardOpen={keyboardOpen}
                onSelectTab={(id) => {
                  setActiveTabId(id);
                  setLastResult(null);
                }}
                onNewTab={handleNewTab}
                onRenameTab={handleRenameTab}
                onDeleteTab={handleDeleteTab}
                onOpenLocalFile={(f) => void handleOpenLocalFile(f)}
                onDownloadActiveTab={handleDownloadActiveTab}
                onOpenFindReplace={() => editorRef.current?.openFindReplace()}
                onToggleKeyboard={() => setKeyboardOpen((prev) => !prev)}
              />
              <div className="min-h-0 flex-1 overflow-hidden">
                <ErrorBoundary areaName="Code Editor">
                  <CodeEditor
                    ref={editorRef}
                    value={activeTab.code}
                    language={activeTab.language}
                    theme={settings.theme}
                    fontSize={settings.fontSize}
                    tabSize={settings.tabSize}
                    diagnostics={coachReport.diagnostics}
                    onChange={(code) => updateActiveTab({ code })}
                  />
                </ErrorBoundary>
              </div>
            </div>

            {/* Separate On-Screen Programmer Keyboard (toggleable) */}
            {keyboardOpen && (
              <ErrorBoundary areaName="Programmer Keyboard">
                <ProgrammerKeyboard
                  language={activeTab.language}
                  onInsertText={(text, back) => editorRef.current?.insertText(text, back)}
                  onAction={(action) => editorRef.current?.runKeyboardAction(action)}
                  onClose={() => setKeyboardOpen(false)}
                />
              </ErrorBoundary>
            )}

            {/* Compact Coach Feedback Strip on narrow viewports (< lg) */}
            {coachReport.outcome !== 'idle' && (
              <button
                type="button"
                onClick={() => setMobilePane('coach')}
                className={`flex items-center justify-between gap-2 border-t px-3 py-1.5 text-left text-xs font-medium lg:hidden ${
                  coachReport.outcome === 'success'
                    ? 'border-emerald-300/60 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : coachReport.outcome === 'compile-blocked' || coachReport.outcome === 'runtime-error'
                    ? 'border-rose-300/60 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200'
                    : 'border-amber-300/60 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200'
                }`}
              >
                <span className="truncate">{coachReport.headline}</span>
                <span className="shrink-0 underline">View Coach</span>
              </button>
            )}

            {/* Bottom Console Pane — Always visible right below Editor */}
            <div
              className={`flex flex-col overflow-hidden border-t border-slate-200 dark:border-slate-800 ${
                keyboardOpen ? 'min-h-[160px] flex-[0.85]' : 'min-h-[210px] flex-1'
              }`}
            >
              <ErrorBoundary areaName="Console">
                <ConsolePanel
                  language={activeTab.language}
                  requiredPackId={activePlugin.packId}
                  isPackReady={isCurrentPackReady}
                  isOnline={isOnline}
                  isRunning={isRunning}
                  statusMessage={statusMessage}
                  liveStdout={liveStdout}
                  liveStderr={liveStderr}
                  lastResult={lastResult}
                  plots={plots}
                  stdin={activeTab.stdin}
                  expectedOutput={activeTab.expectedOutput}
                  onStdinChange={(stdin) => updateActiveTab({ stdin })}
                  onExpectedOutputChange={(expectedOutput) => updateActiveTab({ expectedOutput })}
                  onSubmitInlineInput={handleSubmitInlineInput}
                  onClearConsole={() => {
                    setLiveStdout('');
                    setLiveStderr('');
                    setPlots([]);
                    setLastResult(null);
                  }}
                  onDownloadNeededPack={(packId) => {
                    setPacksOpen(true);
                    void handleDownloadPack(packId);
                  }}
                  onOpenPacksModal={() => setPacksOpen(true)}
                />
              </ErrorBoundary>
            </div>
          </div>

          {/* Right Column: Error Coach Pane */}
          <aside
            className={`w-full border-l border-slate-200 lg:w-[390px] xl:w-[430px] shrink-0 overflow-hidden dark:border-slate-800 ${
              mobilePane === 'coach' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
          >
            <ErrorBoundary areaName="Error Coach">
              <ErrorCoachPanel
                report={coachReport}
                onJumpToLine={(line) => {
                  setMobilePane('workspace');
                  editorRef.current?.jumpToLine(line);
                }}
                onApplyFix={handleApplyFix}
                onSwitchLanguageAndRun={(nextLang) => {
                  const nextPlugin = getLanguagePlugin(nextLang);
                  const baseName = activeTab.title.replace(/\.[^.]+$/, '');
                  updateActiveTab({
                    language: nextLang,
                    title: `${baseName}${nextPlugin.extension}`,
                  });
                  void executeActiveTab(false, undefined, nextLang);
                }}
              />
            </ErrorBoundary>
          </aside>
        </main>

        {/* Modals */}
        <OfflinePacksModal
          open={packsOpen}
          isOnline={isOnline}
          statuses={packStatuses}
          onClose={() => setPacksOpen(false)}
          onDownload={(id) => void handleDownloadPack(id)}
          onDownloadAll={() => void handleDownloadAllPacks()}
          onCancelDownload={handleCancelPackDownload}
          onDelete={(id) => void handleDeletePack(id)}
        />

        <SamplesModal
          open={samplesOpen}
          activeLanguage={activeTab.language}
          onClose={() => setSamplesOpen(false)}
          onLoadSample={handleLoadSample}
        />

        <SettingsModal
          open={settingsOpen}
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onChange={updateSettings}
        />

        {/* Quiet Transient Toast */}
        {toastMsg && (
          <div
            role="status"
            className="fixed bottom-12 right-4 z-50 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {toastMsg}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}

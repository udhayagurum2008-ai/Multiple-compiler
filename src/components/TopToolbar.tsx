import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Cpu,
  HardDriveDownload,
  Moon,
  Play,
  Settings,
  Square,
  Sun,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { getAllLanguagePlugins, getLanguagePlugin } from '../runtimes/registry';
import type {
  CppCompatibilityMode,
  LanguageId,
  PackId,
  PackRuntimeStatus,
} from '../types/ide';
import { PWAInstallButton } from './PWAInstallButton';

interface TopToolbarProps {
  language: LanguageId;
  cppMode: CppCompatibilityMode;
  theme: 'dark' | 'light';
  isRunning: boolean;
  isOnline: boolean;
  packStatuses: Record<PackId, PackRuntimeStatus>;
  onLanguageChange: (lang: LanguageId) => void;
  onCppModeChange: (mode: CppCompatibilityMode) => void;
  onCompile: () => void;
  onRun: () => void;
  onStop: () => void;
  onOpenSamples: () => void;
  onOpenPacks: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  language,
  cppMode,
  theme,
  isRunning,
  isOnline,
  packStatuses,
  onLanguageChange,
  onCppModeChange,
  onCompile,
  onRun,
  onStop,
  onOpenSamples,
  onOpenPacks,
  onOpenSettings,
  onToggleTheme,
}) => {
  const plugins = getAllLanguagePlugins();
  const activePlugin = getLanguagePlugin(language);
  const activePackStatus = packStatuses[activePlugin.packId];
  const isCurrentReady = activePackStatus?.state === 'ready';

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#0F172A]">
      {/* Left Zone: Brand + Language Selector */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 max-w-full">
        <div className="flex items-center gap-2 shrink-0">
          <img
            src="/icon.svg"
            alt=""
            aria-hidden="true"
            className="h-7 w-7 rounded-md"
          />
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
            CodeForge
          </span>
        </div>

        <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
          /
        </span>

        {/* Language Dropdown */}
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <label htmlFor="language-select" className="sr-only">
            Programming language
          </label>
          <select
            id="language-select"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageId)}
            className="h-8 min-w-0 max-w-[205px] sm:max-w-none truncate rounded-md border border-slate-300 bg-slate-50 px-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {plugins.map((p) => {
              const ready = packStatuses[p.packId]?.state === 'ready';
              return (
                <option key={p.id} value={p.id}>
                  {p.name} — {ready ? 'Ready offline' : 'Not downloaded'}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={onOpenPacks}
            title="Manage offline language packs"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors hover:underline"
          >
            {isCurrentReady ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Ready offline
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <HardDriveDownload className="h-3.5 w-3.5" aria-hidden="true" />
                Not downloaded
              </span>
            )}
          </button>
        </div>

        {/* Separated C / C++ Compiler Modes: Dev-C++ vs Turbo C++ */}
        {activePlugin.supportsCppModes && (
          <div
            role="group"
            aria-label="C and C++ compiler mode"
            className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 shrink-0 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              aria-pressed={cppMode === 'gcc'}
              onClick={() => onCppModeChange('gcc')}
              title="Dev-C++ mode (Standard C17 / C++17, int main(), raw console output)"
              className={`h-full rounded-[4px] px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                cppMode === 'gcc'
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Dev-C++
            </button>
            <button
              type="button"
              aria-pressed={cppMode === 'turbo'}
              onClick={() => onCppModeChange('turbo')}
              title="Turbo C++ mode (Classic void main(), conio.h, dos.h, iostream.h)"
              className={`h-full rounded-[4px] px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                cppMode === 'turbo'
                  ? 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Turbo C++
            </button>
          </div>
        )}
      </div>

      {/* Center / Primary Execution Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {!isRunning ? (
          <button
            type="button"
            onClick={onRun}
            aria-label="Run program (F10 or Ctrl+Enter)"
            title="Compile & Run (F10 / F11 / Ctrl+Enter)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-sky-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap shrink-0 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Run</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop running program"
            title="Stop execution immediately"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 whitespace-nowrap shrink-0"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={onCompile}
          disabled={isRunning}
          aria-label="Compile and check for errors (F9)"
          title="Check code & compile only (F9)"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Compile</span>
        </button>
      </div>

      {/* Right Zone: Utility Tools */}
      <div className="flex items-center gap-1.5 shrink-0">
        {!isOnline && (
          <span
            role="status"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-amber-700 whitespace-nowrap dark:text-amber-400"
          >
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Offline</span>
          </span>
        )}

        <button
          type="button"
          onClick={onOpenSamples}
          aria-label="Open sample programs"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Samples</span>
        </button>

        <button
          type="button"
          onClick={onOpenPacks}
          aria-label="Open Offline Packs manager"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Packs</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open IDE settings"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only hidden xl:inline">Settings</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-slate-700 transition-colors hover:bg-slate-100 shrink-0 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <PWAInstallButton />
      </div>
    </header>
  );
};

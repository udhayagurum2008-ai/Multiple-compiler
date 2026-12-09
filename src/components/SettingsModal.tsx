import React from 'react';
import { Settings, X } from 'lucide-react';
import type { CppCompatibilityMode, IDESettings } from '../types/ide';

interface SettingsModalProps {
  open: boolean;
  settings: IDESettings;
  onClose: () => void;
  onChange: (next: IDESettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onChange,
}) => {
  if (!open) return null;

  const update = <K extends keyof IDESettings>(key: K, value: IDESettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F172A]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2
              id="settings-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              IDE Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Student Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="setting-student-name"
              className="block font-semibold text-slate-800 dark:text-slate-200"
            >
              Student Name (used by Error Coach)
            </label>
            <input
              id="setting-student-name"
              type="text"
              value={settings.studentName}
              onChange={(e) => update('studentName', e.target.value)}
              placeholder="Uday Guru"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Appears in friendly tips and success messages (default: Uday Guru).
            </p>
          </div>

          {/* Theme + Font Size */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="setting-theme"
                className="block font-semibold text-slate-800 dark:text-slate-200"
              >
                Theme
              </label>
              <select
                id="setting-theme"
                value={settings.theme}
                onChange={(e) => update('theme', e.target.value as 'dark' | 'light')}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setting-font-size"
                className="block font-semibold text-slate-800 dark:text-slate-200"
              >
                Editor Font Size ({settings.fontSize}px)
              </label>
              <input
                id="setting-font-size"
                type="range"
                min={12}
                max={22}
                step={1}
                value={settings.fontSize}
                onChange={(e) => update('fontSize', Number(e.target.value))}
                className="mt-2 w-full accent-sky-600"
              />
            </div>
          </div>

          {/* Tab Size + Time Limit */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="setting-tab-size"
                className="block font-semibold text-slate-800 dark:text-slate-200"
              >
                Tab Size
              </label>
              <select
                id="setting-tab-size"
                value={settings.tabSize}
                onChange={(e) => update('tabSize', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces (Default)</option>
                <option value={8}>8 spaces</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="setting-time-limit"
                className="block font-semibold text-slate-800 dark:text-slate-200"
              >
                Time Limit (seconds)
              </label>
              <input
                id="setting-time-limit"
                type="number"
                min={2}
                max={60}
                value={settings.timeLimitSec}
                onChange={(e) =>
                  update('timeLimitSec', Math.min(60, Math.max(2, Number(e.target.value) || 10)))
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Default C/C++ Compiler Mode (strictly separated) */}
          <div className="space-y-1.5">
            <label
              htmlFor="setting-cpp-mode"
              className="block font-semibold text-slate-800 dark:text-slate-200"
            >
              C / C++ Compiler Mode
            </label>
            <select
              id="setting-cpp-mode"
              value={settings.cppMode}
              onChange={(e) => update('cppMode', e.target.value as CppCompatibilityMode)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="gcc">Dev-C++ (Standard C17 / C++17, int main(), raw output)</option>
              <option value="turbo">Turbo C++ (Classic void main(), conio.h, dos.h, iostream.h)</option>
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Dev-C++ and Turbo C++ are completely separate modes and never mix headers or output formatting.
            </p>
          </div>

          {/* Strict Mode Toggle */}
          <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="space-y-0.5">
              <label
                htmlFor="setting-strict-mode"
                className="block font-semibold text-slate-800 dark:text-slate-200"
              >
                Strict Mode (Block on Warnings)
              </label>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                When enabled, compiler warnings (like unused variables or &lsquo;=&rsquo; in if) also stop the program from running until fixed.
              </p>
            </div>
            <input
              id="setting-strict-mode"
              type="checkbox"
              checked={settings.strictMode}
              onChange={(e) => update('strictMode', e.target.checked)}
              className="mt-1 h-4 w-4 rounded accent-sky-600"
            />
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="font-semibold text-slate-800 dark:text-slate-200">
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-2 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span>Compile / Check</span>
              <span className="font-mono text-right text-slate-800 dark:text-slate-200">F9</span>
              <span>Run</span>
              <span className="font-mono text-right text-slate-800 dark:text-slate-200">F10 / Ctrl+Enter</span>
              <span>Compile &amp; Run</span>
              <span className="font-mono text-right text-slate-800 dark:text-slate-200">F11</span>
              <span>Save / Download</span>
              <span className="font-mono text-right text-slate-800 dark:text-slate-200">Ctrl+S</span>
              <span>Find &amp; Replace</span>
              <span className="font-mono text-right text-slate-800 dark:text-slate-200">Ctrl+F</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};

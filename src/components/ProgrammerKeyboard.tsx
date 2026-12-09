import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Delete,
  Keyboard,
  Redo2,
  Undo2,
  X,
} from 'lucide-react';
import { getLanguagePlugin } from '../runtimes/registry';
import type { LanguageId } from '../types/ide';
import {
  getEssentialSymbolStrip,
  getLanguageKeywords,
  getQwertyRows,
  getSymbolRows,
  type KeyboardAction,
  type KeyboardKey,
  type KeyboardTabId,
} from '../utils/programmerKeyboard';

interface ProgrammerKeyboardProps {
  language: LanguageId;
  onInsertText: (text: string, cursorBackOffset?: number) => void;
  onAction: (action: Exclude<KeyboardAction, 'shift' | 'caps'>) => void;
  onClose: () => void;
}

export const ProgrammerKeyboard: React.FC<ProgrammerKeyboardProps> = ({
  language,
  onInsertText,
  onAction,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<KeyboardTabId>('full');
  const [shift, setShift] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const plugin = getLanguagePlugin(language);
  const symbolStrip = useMemo(() => getEssentialSymbolStrip(), []);
  const qwertyRows = useMemo(() => getQwertyRows(shift, capsLock), [shift, capsLock]);
  const symbolRows = useMemo(() => getSymbolRows(), []);
  const keywordKeys = useMemo(() => getLanguageKeywords(language), [language]);

  const handleKeyPress = (key: KeyboardKey) => {
    if (key.action === 'shift') {
      setShift((prev) => !prev);
      return;
    }
    if (key.action === 'caps') {
      setCapsLock((prev) => !prev);
      return;
    }
    if (key.action) {
      onAction(key.action);
      return;
    }
    if (key.insertText !== undefined) {
      onInsertText(key.insertText, key.cursorBackOffset);
      // One-shot Shift automatically releases after typing a character (Caps Lock stays active)
      if (shift) {
        setShift(false);
      }
    }
  };

  // Prevent mouse/pointer clicks on keyboard buttons from stealing focus from CodeMirror
  const keepEditorFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const getKeyClasses = (key: KeyboardKey): string => {
    const base =
      'inline-flex h-7 sm:h-9 min-w-0 items-center justify-center rounded-md border px-0.5 sm:px-1.5 font-mono text-[11px] sm:text-xs font-medium select-none transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';
    switch (key.variant) {
      case 'primary':
        return `${base} border-sky-600 bg-sky-600 text-white hover:bg-sky-700 dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400`;
      case 'action':
        return `${base} border-slate-300 bg-slate-200/80 text-slate-800 hover:bg-slate-300/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700`;
      case 'symbol':
        return `${base} border-slate-300 bg-slate-50 text-sky-700 hover:bg-sky-50 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800 dark:hover:border-sky-700`;
      case 'keyword':
        return `${base} h-7 sm:h-8 px-2 sm:px-2.5 border-slate-300 bg-white text-slate-800 hover:bg-sky-50 hover:border-sky-400 hover:text-sky-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:border-sky-600 dark:hover:text-sky-300`;
      default:
        return `${base} border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-100 dark:hover:bg-slate-800`;
    }
  };

  const renderKeyLabel = (key: KeyboardKey) => {
    if (key.action === 'caps') {
      return (
        <>
          <span className="sm:hidden" aria-hidden="true">⇪</span>
          <span className="hidden sm:inline">Caps</span>
        </>
      );
    }
    if (key.action === 'shift') {
      return (
        <>
          <span className="sm:hidden" aria-hidden="true">⇧</span>
          <span className="hidden sm:inline">Shift</span>
        </>
      );
    }
    if (key.action === 'enter') {
      return (
        <>
          <span className="sm:hidden" aria-hidden="true">↵</span>
          <span className="hidden sm:inline">Enter ↵</span>
        </>
      );
    }
    if (key.action === 'tab') {
      return (
        <>
          <span className="sm:hidden" aria-hidden="true">⇥</span>
          <span className="hidden sm:inline">Tab</span>
        </>
      );
    }
    return <span className="truncate">{key.label}</span>;
  };

  return (
    <section
      aria-label="Programmer Keyboard"
      data-testid="programmer-keyboard"
      className="flex shrink-0 flex-col border-t border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-[#0B1120]"
    >
      {/* Top Bar: Mode Tabs + Cursor / Undo / Redo Navigation + Close */}
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-white px-2 py-1 dark:border-slate-800 dark:bg-[#0F172A]">
        {/* Left: Mode Tabs */}
        <div className="flex items-center gap-1 min-w-0">
          <Keyboard className="hidden sm:block h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <div
            role="tablist"
            aria-label="Keyboard layout modes"
            className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'full'}
              onMouseDown={keepEditorFocus}
              onClick={() => setActiveTab('full')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                activeTab === 'full'
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              ABC + Keys
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'symbols'}
              onMouseDown={keepEditorFocus}
              onClick={() => setActiveTab('symbols')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                activeTab === 'symbols'
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Symbols
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'keywords'}
              onMouseDown={keepEditorFocus}
              onClick={() => setActiveTab('keywords')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                activeTab === 'keywords'
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {plugin.shortName} Keywords
            </button>
          </div>
        </div>

        {/* Right: Quick Cursor Arrows + Undo/Redo + Close */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('undo')}
            aria-label="Undo edit"
            title="Undo"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('redo')}
            aria-label="Redo edit"
            title="Redo"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3 w-3" aria-hidden="true" />
          </button>

          <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('home')}
            aria-label="Move cursor to start of line"
            title="Start of line"
            className="hidden sm:inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-[10px] font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Home
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('left')}
            aria-label="Move cursor left"
            title="Move left"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('up')}
            aria-label="Move cursor up"
            title="Move up"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('down')}
            aria-label="Move cursor down"
            title="Move down"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('right')}
            aria-label="Move cursor right"
            title="Move right"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={() => onAction('end')}
            aria-label="Move cursor to end of line"
            title="End of line"
            className="hidden sm:inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-[10px] font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            End
          </button>

          {activeTab !== 'full' && (
            <>
              <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
              <button
                type="button"
                onMouseDown={keepEditorFocus}
                onClick={() => onAction('backspace')}
                aria-label="Backspace"
                title="Backspace"
                className="inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1.5 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Delete className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={keepEditorFocus}
                onClick={() => onAction('enter')}
                aria-label="Insert new line"
                title="Enter"
                className="inline-flex h-6 items-center justify-center rounded border border-sky-600 bg-sky-600 px-2 font-mono text-[10px] font-semibold text-white hover:bg-sky-700 dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950"
              >
                ↵
              </button>
            </>
          )}

          <button
            type="button"
            onMouseDown={keepEditorFocus}
            onClick={onClose}
            aria-label="Hide programmer keyboard"
            title="Hide keyboard"
            className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode 1: Full QWERTY + Essential Symbols Strip */}
      {activeTab === 'full' && (
        <div className="flex flex-col gap-1 p-1.5 sm:p-2">
          {/* Quick Essential Programming Symbols Bar (horizontally scrollable on narrow phones) */}
          <div
            aria-label="Essential programming symbols"
            className="flex items-center gap-1 overflow-x-auto pb-1"
          >
            {symbolStrip.map((key) => (
              <button
                key={key.id}
                type="button"
                onMouseDown={keepEditorFocus}
                onClick={() => handleKeyPress(key)}
                aria-label={key.ariaLabel}
                className="inline-flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-50 px-1.5 font-mono text-xs font-semibold text-sky-700 hover:border-sky-400 hover:bg-sky-50 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:border-sky-600 dark:hover:bg-slate-800"
              >
                {key.label}
              </button>
            ))}
          </div>

          {/* Full 5-row QWERTY Keyboard */}
          <div className="flex flex-col gap-0.5 sm:gap-1">
            {qwertyRows.map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-center gap-0.5 sm:gap-1">
                {row.map((key) => (
                  <button
                    key={key.id}
                    type="button"
                    onMouseDown={keepEditorFocus}
                    onClick={() => handleKeyPress(key)}
                    aria-label={key.ariaLabel}
                    aria-pressed={
                      key.action === 'shift'
                        ? shift
                        : key.action === 'caps'
                        ? capsLock
                        : undefined
                    }
                    style={{ flex: key.flex ?? 1 }}
                    className={getKeyClasses(key)}
                  >
                    {renderKeyLabel(key)}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mode 2: Complete Programming Symbols & Operators Pad */}
      {activeTab === 'symbols' && (
        <div className="flex flex-col gap-1 p-2 overflow-x-auto">
          {symbolRows.map((row, rowIdx) => (
            <div key={rowIdx} className="grid grid-cols-6 sm:grid-cols-12 gap-1 min-w-[300px]">
              {row.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  onMouseDown={keepEditorFocus}
                  onClick={() => handleKeyPress(key)}
                  aria-label={key.ariaLabel}
                  className={getKeyClasses(key)}
                >
                  <span className="truncate">{key.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Mode 3: Language-Specific Essential Keywords & Statements */}
      {activeTab === 'keywords' && (
        <div className="max-h-[192px] overflow-y-auto p-2">
          <div className="flex flex-wrap gap-1.5">
            {keywordKeys.map((key) => (
              <button
                key={key.id}
                type="button"
                onMouseDown={keepEditorFocus}
                onClick={() => handleKeyPress(key)}
                aria-label={key.ariaLabel}
                className={getKeyClasses(key)}
              >
                {key.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  CornerDownLeft,
  Download,
  HardDriveDownload,
  Image as ImageIcon,
  Terminal,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { formatBytes, getPackDefinition } from '../packs/packCatalog';
import type { ExecutionResult, LanguageId, PackId, PlotImage } from '../types/ide';
import { parseAnsiTerminalOutput } from '../utils/ansiTerminal';

interface ConsolePanelProps {
  language: LanguageId;
  requiredPackId: PackId;
  isPackReady: boolean;
  isOnline: boolean;
  isRunning: boolean;
  terminalTheme: 'dark' | 'follow';
  statusMessage: string;
  liveStdout: string;
  liveStderr: string;
  lastResult: ExecutionResult | null;
  plots: PlotImage[];
  stdin: string;
  expectedOutput: string;
  onStdinChange: (val: string) => void;
  onExpectedOutputChange: (val: string) => void;
  onSubmitInlineInput: (line: string) => void;
  onClearConsole: () => void;
  onDownloadNeededPack: (packId: PackId) => void;
  onOpenPacksModal: () => void;
}

type ConsoleTab = 'terminal' | 'plots' | 'compare';

export const ConsolePanel: React.FC<ConsolePanelProps> = ({
  requiredPackId,
  isPackReady,
  isOnline,
  isRunning,
  terminalTheme,
  statusMessage,
  liveStdout,
  liveStderr,
  lastResult,
  plots,
  stdin,
  expectedOutput,
  onStdinChange,
  onExpectedOutputChange,
  onSubmitInlineInput,
  onClearConsole,
  onDownloadNeededPack,
  onOpenPacksModal,
}) => {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('terminal');
  const [inlineInput, setInlineInput] = useState('');
  const [pressKeyDismissed, setPressKeyDismissed] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

  const packDef = getPackDefinition(requiredPackId);
  // Only interpret Turbo C++ conio.h ANSI escape codes in Turbo C++ mode.
  // In Dev-C++ mode and all other languages, show raw program output verbatim with zero translation.
  const isTurboOutput = lastResult?.resolvedCppMode === 'turbo';
  const followTheme = terminalTheme === 'follow' && !isTurboOutput;

  useEffect(() => {
    setPressKeyDismissed(false);
  }, [lastResult]);

  // Switch automatically to Plots tab when Matplotlib emits a figure
  useEffect(() => {
    if (plots.length > 0 && lastResult?.ran) {
      setActiveTab('plots');
    }
  }, [plots.length, lastResult]);

  // Focus inline terminal input automatically when program is waiting for input
  useEffect(() => {
    if (lastResult?.waitingForInput) {
      setActiveTab('terminal');
      inlineInputRef.current?.focus();
    }
  }, [lastResult?.waitingForInput]);

  const effectiveStdout = liveStdout || lastResult?.stdout || '';
  const effectiveStderr = liveStderr || lastResult?.stderr || '';

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [effectiveStdout, effectiveStderr, lastResult]);

  const parsedSpans = isTurboOutput ? parseAnsiTerminalOutput(effectiveStdout) : null;

  const handleInlineKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const typed = inlineInput;
      setInlineInput('');
      onSubmitInlineInput(typed);
    }
  };

  const exitHex =
    lastResult !== null
      ? `0x${(lastResult.exitCode >>> 0).toString(16).toUpperCase()}`
      : '0x0';

  const handleCopyOutput = async () => {
    const text = [effectiveStdout, effectiveStderr].filter(Boolean).join('\n');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1800);
    } catch {
      // Clipboard API unavailable (non-HTTPS or permission denied)
    }
  };

  return (
    <section
      aria-label="Output Console and Input"
      className="flex h-full flex-col bg-white dark:bg-[#0B1120]"
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-[#0F172A]">
        <div role="tablist" aria-label="Console views" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'terminal'}
            onClick={() => setActiveTab('terminal')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'terminal'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Console</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plots'}
            onClick={() => setActiveTab('plots')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'plots'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Plots{plots.length > 0 ? ` (${plots.length})` : ''}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compare'}
            onClick={() => setActiveTab('compare')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'compare'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Expected Output{expectedOutput.trim() ? ' (Active)' : ''}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!effectiveStdout && !effectiveStderr}
            onClick={() => void handleCopyOutput()}
            aria-label="Copy console output"
            title="Copy output to clipboard"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {copiedOutput ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="hidden sm:inline text-emerald-700 dark:text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClearConsole}
            aria-label="Clear console output"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Offline Pack Missing Banner */}
      {!isPackReady && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            {isOnline ? (
              <HardDriveDownload className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span>
              {isOnline ? (
                <>
                  <strong>{packDef.name}</strong> ({formatBytes(packDef.totalBytes)}) is not downloaded yet. Click <strong>Run</strong> or <strong>Download Now</strong> to install it once for 100% offline use.
                </>
              ) : (
                <>
                  <strong>{packDef.name}</strong> is not downloaded and you are offline. Connect to the internet once to download it.
                </>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isOnline && (
              <button
                type="button"
                onClick={() => onDownloadNeededPack(requiredPackId)}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Download Now
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPacksModal}
              className="rounded-md border border-amber-400/70 px-2.5 py-1 text-xs font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900/50"
            >
              Offline Packs
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {activeTab === 'terminal' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Prominent Input (stdin) Box */}
          <div className="border-b border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="stdin-box"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Input (stdin)
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Pre-fill values for scanf, cin, input(), Scanner, or type inline below
              </span>
            </div>
            <textarea
              id="stdin-box"
              rows={2}
              value={stdin}
              onChange={(e) => onStdinChange(e.target.value)}
              placeholder="Example: 24 36 (separate inputs by space or new line)"
              className="w-full resize-y rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Terminal Output Surface */}
          <div
            data-testid="terminal-output"
            onClick={() => {
              const hasSelection = (window.getSelection()?.toString() || '').length > 0;
              if (!hasSelection && lastResult?.showPressAnyKey && !pressKeyDismissed) {
                setPressKeyDismissed(true);
              }
            }}
            onKeyDown={() => {
              if (lastResult?.showPressAnyKey && !pressKeyDismissed) {
                setPressKeyDismissed(true);
              }
            }}
            tabIndex={0}
            className={`flex-1 overflow-y-auto p-3 font-mono text-xs leading-relaxed focus:outline-none ${
              followTheme
                ? 'bg-slate-50 text-slate-900 dark:bg-[#090E1A] dark:text-slate-100'
                : 'bg-[#090E1A] text-slate-100'
            }`}
          >
            {isRunning && (
              <div
                className={`mb-2 ${
                  followTheme ? 'text-sky-700 dark:text-sky-400' : 'text-sky-400'
                }`}
              >
                {statusMessage || 'Running program...'}
              </div>
            )}

            {!isRunning && !effectiveStdout && !effectiveStderr && !lastResult && (
              <div className={followTheme ? 'text-slate-500' : 'text-slate-400'}>
                Press Run (F10 / Ctrl+Enter) to execute your program, or Compile (F9) to check for errors first.
              </div>
            )}

            {/* Raw verbatim stdout (Dev-C++ & all standard languages) vs Turbo C++ conio.h styled stdout */}
            {effectiveStdout && (
              <pre className="whitespace-pre-wrap break-words font-mono">
                {parsedSpans
                  ? parsedSpans.map((span, idx) => (
                      <span
                        key={idx}
                        className={`${span.fgClass || ''} ${span.bgClass || ''}`.trim()}
                      >
                        {span.text}
                      </span>
                    ))
                  : effectiveStdout}
              </pre>
            )}

            {/* stderr */}
            {effectiveStderr && (
              <pre
                className={`mt-1 whitespace-pre-wrap break-words font-mono ${
                  followTheme ? 'text-rose-700 dark:text-rose-400' : 'text-rose-400'
                }`}
              >
                {effectiveStderr}
              </pre>
            )}

            {/* Waiting for input prompt */}
            {lastResult?.waitingForInput && (
              <div
                className={`mt-2 rounded border px-2.5 py-2 ${
                  followTheme
                    ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-950/50 dark:text-sky-200'
                    : 'border-sky-500/40 bg-sky-950/50 text-sky-200'
                }`}
              >
                Program is waiting for input. Type your input below and press Enter (or add all inputs in the Input (stdin) box above and click Run).
              </div>
            )}

            {/* Dev-C++ "Press any key to continue" end screen (Dev-C++ mode only) */}
            {lastResult?.showPressAnyKey && !pressKeyDismissed && !isRunning && (
              <div
                className={`mt-3 border-t pt-2 ${
                  followTheme
                    ? 'border-slate-300 text-slate-700 dark:border-slate-800 dark:text-slate-300'
                    : 'border-slate-800 text-slate-300'
                }`}
              >
                Press any key to continue . . .
              </div>
            )}

            {/* Standard Process Summary */}
            {lastResult && lastResult.ran && !isRunning && (
              <div
                data-testid="process-summary"
                className={`mt-3 border-t pt-2 text-[11px] ${
                  followTheme
                    ? 'border-slate-200 text-slate-600 dark:border-slate-800/80 dark:text-slate-400'
                    : 'border-slate-800/80 text-slate-400'
                }`}
              >
                Process returned {lastResult.exitCode} ({exitHex}) execution time:{' '}
                {lastResult.executionTimeSec.toFixed(2)} s
              </div>
            )}

            <div ref={terminalEndRef} />
          </div>

          {/* Interactive Inline Terminal Input Bar */}
          <div
            className={`flex items-center gap-2 border-t px-3 py-1.5 ${
              followTheme
                ? 'border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#0F172A]'
                : 'border-slate-800 bg-[#0F172A]'
            }`}
          >
            <span
              className={`font-mono text-xs font-semibold select-none ${
                followTheme ? 'text-sky-700 dark:text-sky-400' : 'text-sky-400'
              }`}
              aria-hidden="true"
            >
              &gt;
            </span>
            <label htmlFor="inline-terminal-input" className="sr-only">
              Inline terminal input
            </label>
            <input
              ref={inlineInputRef}
              id="inline-terminal-input"
              type="text"
              value={inlineInput}
              onChange={(e) => setInlineInput(e.target.value)}
              onKeyDown={handleInlineKeyDown}
              placeholder={
                lastResult?.waitingForInput
                  ? 'Program is waiting — type input here and press Enter...'
                  : 'Type terminal input inline and press Enter to send & run...'
              }
              className={`flex-1 bg-transparent font-mono text-xs focus:outline-none ${
                followTheme
                  ? 'text-slate-900 placeholder:text-slate-500 dark:text-slate-100'
                  : 'text-slate-100 placeholder:text-slate-400'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                const typed = inlineInput;
                setInlineInput('');
                onSubmitInlineInput(typed);
              }}
              aria-label="Send terminal input"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                followTheme
                  ? 'bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <span>Send</span>
              <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Plots Tab (Matplotlib PNG Output) */}
      {activeTab === 'plots' && (
        <div className="flex-1 overflow-y-auto p-4">
          {plots.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
              <ImageIcon className="h-8 w-8 text-slate-400 dark:text-slate-600" aria-hidden="true" />
              <p className="font-medium text-slate-700 dark:text-slate-300">No plots generated yet</p>
              <p className="max-w-sm">
                Download the optional NumPy and Matplotlib offline packs in Python, then call{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">plt.show()</code>{' '}
                to render figures here offline.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {plots.map((p) => (
                <figure
                  key={p.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {p.caption || 'Plot Output'}
                    </span>
                    <a
                      href={p.dataUrl}
                      download={`${p.caption || 'plot'}.png`}
                      className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save PNG</span>
                    </a>
                  </div>
                  <div className="flex justify-center bg-white p-3">
                    <img
                      src={p.dataUrl}
                      alt={p.caption || 'Matplotlib generated chart'}
                      className="max-h-[380px] w-auto object-contain"
                    />
                  </div>
                </figure>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Expected Output Comparison Tab */}
      {activeTab === 'compare' && (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
          <div className="space-y-1">
            <label
              htmlFor="expected-output-box"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Expected Output (optional logic check)
            </label>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              CodeForge can always check for syntax and runtime errors, but cannot read your lab assignment prompt. Paste your expected output here so Error Coach checks your result line by line.
            </p>
          </div>
          <textarea
            id="expected-output-box"
            rows={6}
            value={expectedOutput}
            onChange={(e) => onExpectedOutputChange(e.target.value)}
            placeholder="Paste expected program output here. Leave empty to skip output comparison."
            className="w-full flex-1 resize-none rounded-md border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#090E1A] dark:text-slate-100"
          />
          {expectedOutput.trim().length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onExpectedOutputChange('')}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear expected output
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

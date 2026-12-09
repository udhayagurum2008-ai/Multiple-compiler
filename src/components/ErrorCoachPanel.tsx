import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Lightbulb,
  Wand2,
} from 'lucide-react';
import type { CoachReport, DiagnosticItem, LanguageId, SafeFixPatch } from '../types/ide';

const LANG_DISPLAY: Record<LanguageId, string> = {
  c: 'C',
  cpp: 'C++',
  python: 'Python 3',
  java: 'Java',
  javascript: 'JavaScript',
  sql: 'SQL',
  lua: 'Lua',
};

interface ErrorCoachPanelProps {
  report: CoachReport;
  onJumpToLine: (line: number) => void;
  onApplyFix: (patch: SafeFixPatch) => void;
  onSwitchLanguageAndRun?: (language: LanguageId) => void;
}

const DiagnosticCard: React.FC<{
  item: DiagnosticItem;
  onJumpToLine: (line: number) => void;
  onApplyFix: (patch: SafeFixPatch) => void;
}> = ({ item, onJumpToLine, onApplyFix }) => {
  const [expanded, setExpanded] = useState(false);

  const isWarning = item.severity === 'warning';
  const caretOffset = Math.max(0, Math.min(item.column - 1, item.codeLine.length));
  const caretLine = `${' '.repeat(caretOffset)}^`;

  return (
    <article
      className={`rounded-lg border p-3.5 transition-colors ${
        isWarning
          ? 'border-amber-200 bg-amber-50/60 dark:border-amber-800/50 dark:bg-amber-950/20'
          : 'border-rose-200 bg-rose-50/50 dark:border-rose-800/50 dark:bg-rose-950/20'
      }`}
    >
      {/* Top Row: Severity Label + Line Jump Button */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onJumpToLine(item.line)}
          className="inline-flex items-center gap-1.5 text-left text-xs font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
        >
          {isWarning ? (
            <>
              <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="text-amber-800 dark:text-amber-300">
                Improve this · Line {item.line}
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <span className="text-rose-800 dark:text-rose-300">
                {item.severity === 'runtime' ? 'Runtime error' : 'Error'} · Line {item.line}
              </span>
            </>
          )}
        </button>

        {item.safeFix && (
          <button
            type="button"
            onClick={() => onApplyFix(item.safeFix!)}
            aria-label={`Apply fix on line ${item.line}: ${item.safeFix.description}`}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 shrink-0"
          >
            <Wand2 className="h-3 w-3" aria-hidden="true" />
            <span>Apply fix</span>
          </button>
        )}
      </div>

      {/* 1. Code Line + Exact Caret Marker */}
      {item.codeLine.trim().length > 0 && (
        <button
          type="button"
          onClick={() => onJumpToLine(item.line)}
          title={`Jump to line ${item.line}`}
          className="mt-2.5 block w-full overflow-x-auto rounded-md border border-slate-200 bg-slate-900 px-3 py-2 text-left font-mono text-xs text-slate-100 dark:border-slate-800 dark:bg-[#090E1A]"
        >
          <div className="flex gap-3">
            <span className="select-none text-slate-500">{item.line}</span>
            <span className="whitespace-pre">{item.codeLine}</span>
          </div>
          <div className="flex gap-3">
            <span className="select-none text-transparent">{item.line}</span>
            <span
              className={`whitespace-pre font-bold ${
                isWarning ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {caretLine}
            </span>
          </div>
        </button>
      )}

      {/* 2. What went wrong */}
      <div className="mt-2.5 space-y-1">
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          What went wrong
        </div>
        <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
          {item.whatWentWrong}
        </p>
      </div>

      {/* 3. How to fix it */}
      <div className="mt-2.5 space-y-1">
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          How to fix it
        </div>
        <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
          {item.howToFix}
        </p>
        {item.correctedLine && (
          <pre className="mt-1.5 overflow-x-auto rounded-md border border-emerald-300/60 bg-emerald-950/90 px-3 py-1.5 font-mono text-xs text-emerald-200 dark:border-emerald-800/60">
            {item.correctedLine}
          </pre>
        )}
      </div>

      {/* 5. Expandable Technical details */}
      <div className="mt-2.5 border-t border-slate-200/70 pt-2 dark:border-slate-800/70">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Technical details</span>
        </button>
        {expanded && (
          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-words rounded bg-slate-100 p-2 font-mono text-[11px] text-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {item.rawMessage}
          </pre>
        )}
      </div>
    </article>
  );
};

export const ErrorCoachPanel: React.FC<ErrorCoachPanelProps> = ({
  report,
  onJumpToLine,
  onApplyFix,
  onSwitchLanguageAndRun,
}) => {
  return (
    <section
      aria-label="Error Coach"
      data-testid="error-coach-panel"
      className="flex h-full flex-col bg-slate-50/50 dark:bg-[#0B1120]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Error Coach
          </h2>
        </div>
        {report.diagnostics.length > 0 && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {report.diagnostics.length} item{report.diagnostics.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {report.outcome === 'idle' && (
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Hi {report.studentName}! Ready when you are.
            </p>
            <p className="mt-1.5">
              Press <strong>Compile (F9)</strong> or <strong>Run (F10)</strong>. If there is a mistake, I will stop the program and explain exactly how to fix it in plain English.
            </p>
          </div>
        )}

        {/* Celebration Banner (ONLY on clean run!) */}
        {report.outcome === 'success' && (
          <div
            role="status"
            data-testid="coach-success-banner"
            className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-700/60 dark:bg-emerald-950/35"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  {report.headline}
                </h3>
                <p className="text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                  {report.subline}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Compiled OK (F9) */}
        {report.outcome === 'compiled-ok' && (
          <div
            role="status"
            className="rounded-lg border border-sky-300 bg-sky-50 p-4 dark:border-sky-800/60 dark:bg-sky-950/30"
          >
            <h3 className="text-sm font-semibold text-sky-900 dark:text-sky-200">
              {report.headline}
            </h3>
            <p className="mt-1 text-xs text-sky-800 dark:text-sky-300">{report.subline}</p>
          </div>
        )}

        {/* Waiting for Input */}
        {report.outcome === 'waiting-input' && (
          <div
            role="status"
            className="rounded-lg border border-sky-300 bg-sky-50 p-4 dark:border-sky-800/60 dark:bg-sky-950/30"
          >
            <h3 className="text-sm font-semibold text-sky-900 dark:text-sky-200">
              {report.headline}
            </h3>
            <p className="mt-1 text-xs text-sky-800 dark:text-sky-300">{report.subline}</p>
          </div>
        )}

        {/* Warnings Only Banner */}
        {report.outcome === 'warnings-only' && (
          <div
            role="status"
            data-testid="coach-warnings-banner"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/30"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  {report.headline}
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300">{report.subline}</p>
              </div>
            </div>
          </div>
        )}

        {/* Compile Blocked or Runtime Error Header */}
        {(report.outcome === 'compile-blocked' || report.outcome === 'runtime-error') && (
          <div
            role="alert"
            data-testid="coach-error-banner"
            className="rounded-lg border border-rose-300 bg-rose-50 p-3.5 dark:border-rose-800/60 dark:bg-rose-950/30"
          >
            <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
              {report.headline}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-rose-800 dark:text-rose-300">
              {report.subline}
            </p>
            {report.suggestedLanguage && onSwitchLanguageAndRun && (
              <button
                type="button"
                onClick={() => onSwitchLanguageAndRun(report.suggestedLanguage!)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                Switch to {LANG_DISPLAY[report.suggestedLanguage]} &amp; Run
              </button>
            )}
          </div>
        )}

        {/* Expected Output Mismatch Banner + Diff Table */}
        {report.outcome === 'output-mismatch' && report.comparison && (
          <div
            role="alert"
            data-testid="coach-mismatch-banner"
            className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/25"
          >
            <div>
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                {report.headline}
              </h3>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                {report.subline}
              </p>
            </div>

            <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#090E1A]">
              <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <span>Expected Output</span>
                <span>Your Output</span>
              </div>
              <div className="divide-y divide-slate-200 font-mono text-xs dark:divide-slate-800">
                {report.comparison.lines.map((row) => (
                  <div
                    key={row.lineNumber}
                    className={`grid grid-cols-2 px-2.5 py-1.5 ${
                      row.matches
                        ? 'text-slate-600 dark:text-slate-400'
                        : 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                    }`}
                  >
                    <span className="pr-2 break-all">
                      <span className="mr-1.5 text-slate-400">{row.lineNumber}.</span>
                      {row.expected || '(empty)'}
                    </span>
                    <span className="pl-2 border-l border-slate-200 break-all dark:border-slate-800">
                      {row.actual || '(empty)'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Diagnostic Cards (top to bottom) */}
        {report.diagnostics.map((item) => (
          <DiagnosticCard
            key={item.id}
            item={item}
            onJumpToLine={onJumpToLine}
            onApplyFix={onApplyFix}
          />
        ))}
      </div>
    </section>
  );
};

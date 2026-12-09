import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FilePlus2, Play, Search, X } from 'lucide-react';
import { getAllLanguagePlugins } from '../runtimes/registry';
import { SAMPLES_CATALOG } from '../samples/samplesCatalog';
import type { LanguageId, SampleProgram } from '../types/ide';

interface SamplesModalProps {
  open: boolean;
  activeLanguage: LanguageId;
  onClose: () => void;
  onLoadSample: (sample: SampleProgram, openInNewTab: boolean) => void;
}

export const SamplesModal: React.FC<SamplesModalProps> = ({
  open,
  activeLanguage,
  onClose,
  onLoadSample,
}) => {
  const [selectedLang, setSelectedLang] = useState<LanguageId | 'all'>(activeLanguage);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedLang(activeLanguage);
      setQuery('');
    }
  }, [open, activeLanguage]);

  const plugins = getAllLanguagePlugins();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SAMPLES_CATALOG.filter((s) => {
      if (selectedLang !== 'all' && s.language !== selectedLang) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [selectedLang, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="samples-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F172A]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2
              id="samples-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Engineering Lab Samples
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close samples browser"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#0B1120]">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedLang('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedLang === 'all'
                  ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              All
            </button>
            {plugins.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedLang(p.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedLang === p.id
                    ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {p.shortName}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="sample-search-input" className="sr-only">
              Search samples
            </label>
            <input
              id="sample-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search matrix, sort, Turbo C..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Sample Cards */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 md:grid-cols-2">
          {filtered.length === 0 ? (
            <div className="col-span-full py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No sample programs match your filter.
            </div>
          ) : (
            filtered.map((sample) => (
              <article
                key={sample.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase text-sky-700 dark:text-sky-400">
                      {sample.language}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.category}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {sample.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {sample.description}
                  </p>
                  <pre className="mt-2.5 max-h-24 overflow-hidden rounded border border-slate-200 bg-slate-950 p-2 font-mono text-[11px] leading-snug text-slate-300 dark:border-slate-800">
                    {sample.code.split('\n').slice(0, 5).join('\n')}
                  </pre>
                </div>

                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSample(sample, true);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Tab</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSample(sample, false);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Load</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

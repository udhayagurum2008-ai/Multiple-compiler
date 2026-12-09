import React, { useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  FolderOpen,
  Keyboard,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { CodeTab } from '../types/ide';

interface TabBarProps {
  tabs: CodeTab[];
  activeTabId: string;
  keyboardOpen: boolean;
  onSelectTab: (id: string) => void;
  onNewTab: () => void;
  onRenameTab: (id: string, newTitle: string) => void;
  onDeleteTab: (id: string) => void;
  onOpenLocalFile: (file: File) => void;
  onDownloadActiveTab: () => void;
  onOpenFindReplace: () => void;
  onToggleKeyboard: () => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  keyboardOpen,
  onSelectTab,
  onNewTab,
  onRenameTab,
  onDeleteTab,
  onOpenLocalFile,
  onDownloadActiveTab,
  onOpenFindReplace,
  onToggleKeyboard,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const commitRename = () => {
    if (editingId && draftTitle.trim()) {
      onRenameTab(editingId, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-2 dark:border-slate-800 dark:bg-[#0B1120]">
      {/* Scrollable Tabs */}
      <div
        role="tablist"
        aria-label="Open source files"
        className="flex flex-1 items-center gap-0.5 overflow-x-auto py-1"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isEditing = editingId === tab.id;
          return (
            <div
              key={tab.id}
              className={`group flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              {isEditing ? (
                <input
                  type="text"
                  aria-label="Rename file"
                  value={draftTitle}
                  autoFocus
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  className="w-28 rounded border border-sky-500 bg-white px-1 py-0.5 text-xs font-mono text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  onDoubleClick={() => {
                    setEditingId(tab.id);
                    setDraftTitle(tab.title);
                  }}
                  className="max-w-[140px] truncate font-mono text-xs"
                >
                  {tab.title}
                </button>
              )}

              {!isEditing && isActive && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(tab.id);
                    setDraftTitle(tab.title);
                  }}
                  aria-label={`Rename ${tab.title}`}
                  title="Rename file"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                </button>
              )}

              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteTab(tab.id)}
                  aria-label={`Close ${tab.title}`}
                  title="Close tab"
                  className="rounded p-0.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewTab}
          aria-label="Create new file tab"
          title="New tab"
          className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 shrink-0 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* File Utility Buttons */}
      <div className="flex items-center gap-1 shrink-0 py-1">
        <button
          type="button"
          onClick={onToggleKeyboard}
          aria-label="Toggle programmer keyboard"
          aria-pressed={keyboardOpen}
          title="Show/Hide on-screen Programmer Keyboard"
          className={`inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            keyboardOpen
              ? 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400'
              : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Keyboard</span>
        </button>

        <button
          type="button"
          onClick={onOpenFindReplace}
          aria-label="Find and replace in editor"
          title="Find & Replace (Ctrl+F)"
          className="inline-flex h-6 items-center gap-1 rounded px-2 text-xs text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Find</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".c,.cpp,.cc,.cxx,.h,.py,.java,.js,.sql,.lua,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onOpenLocalFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Open file from device"
          title="Open file from disk"
          className="inline-flex h-6 items-center gap-1 rounded px-2 text-xs text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Open</span>
        </button>

        <button
          type="button"
          onClick={onDownloadActiveTab}
          aria-label="Download active file"
          title="Download source file (Ctrl+S)"
          className="inline-flex h-6 items-center gap-1 rounded px-2 text-xs text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Download</span>
        </button>
      </div>
    </div>
  );
};

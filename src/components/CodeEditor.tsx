import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  cursorCharLeft,
  cursorCharRight,
  cursorLineDown,
  cursorLineEnd,
  cursorLineStart,
  cursorLineUp,
  defaultKeymap,
  deleteCharBackward,
  history,
  historyKeymap,
  indentWithTab,
  insertNewlineAndIndent,
  redo,
  undo,
} from '@codemirror/commands';
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import {
  closeSearchPanel,
  highlightSelectionMatches,
  openSearchPanel,
  searchKeymap,
  searchPanelOpen,
} from '@codemirror/search';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { oneDark } from '@codemirror/theme-one-dark';
import type { DiagnosticItem, LanguageId } from '../types/ide';

import type { KeyboardAction } from '../utils/programmerKeyboard';

export interface CodeEditorHandle {
  jumpToLine: (line: number) => void;
  openFindReplace: () => void;
  focus: () => void;
  insertText: (text: string, cursorBackOffset?: number) => void;
  runKeyboardAction: (action: Exclude<KeyboardAction, 'shift' | 'caps'>) => void;
}

interface CodeEditorProps {
  value: string;
  language: LanguageId;
  theme: 'dark' | 'light';
  fontSize: number;
  tabSize: number;
  diagnostics: DiagnosticItem[];
  onChange: (nextCode: string) => void;
}

const setDiagnosticsEffect = StateEffect.define<DiagnosticItem[]>();

const errorLineDeco = Decoration.line({ class: 'cm-error-line' });
const warningLineDeco = Decoration.line({ class: 'cm-warning-line' });

const diagnosticHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setDiagnosticsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const lineSeverity = new Map<number, 'error' | 'warning'>();
        for (const d of effect.value) {
          const ln = Math.min(Math.max(1, d.line), tr.state.doc.lines);
          const prev = lineSeverity.get(ln);
          if (d.severity === 'error' || d.severity === 'runtime' || !prev) {
            lineSeverity.set(ln, d.severity === 'warning' ? 'warning' : 'error');
          }
        }
        const sortedLines = Array.from(lineSeverity.keys()).sort((a, b) => a - b);
        for (const ln of sortedLines) {
          const lineObj = tr.state.doc.line(ln);
          builder.add(
            lineObj.from,
            lineObj.from,
            lineSeverity.get(ln) === 'warning' ? warningLineDeco : errorLineDeco
          );
        }
        next = builder.finish();
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function getLanguageExtension(language: LanguageId) {
  switch (language) {
    case 'c':
    case 'cpp':
      return cpp();
    case 'python':
      return python();
    case 'java':
      return java();
    case 'javascript':
      return javascript();
    case 'sql':
      return sql();
    case 'lua':
      return StreamLanguage.define(lua);
  }
}

function buildThemeExtension(theme: 'dark' | 'light', fontSize: number) {
  const baseSizing = EditorView.theme(
    {
      '&.cm-editor': {
        fontSize: `${fontSize}px`,
        height: '100%',
        backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
        color: theme === 'dark' ? '#E2E8F0' : '#0F172A',
      },
      '&.cm-editor .cm-scroller': {
        backgroundColor: theme === 'dark' ? '#0F172A' : '#FFFFFF',
      },
      '.cm-content': {
        padding: '12px 0',
        caretColor: theme === 'dark' ? '#38BDF8' : '#0284C7',
      },
      '&.cm-editor .cm-gutters': {
        backgroundColor: theme === 'dark' ? '#0B1120' : '#F8FAFC',
        color: theme === 'dark' ? '#64748B' : '#94A3B8',
        borderRight: theme === 'dark' ? '1px solid #1E293B' : '1px solid #E2E8F0',
      },
      '&.cm-editor .cm-activeLine': {
        backgroundColor: theme === 'dark' ? 'rgba(56, 189, 248, 0.06)' : 'rgba(2, 132, 199, 0.05)',
      },
      '&.cm-editor .cm-activeLineGutter': {
        backgroundColor: theme === 'dark' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)',
        color: theme === 'dark' ? '#E2E8F0' : '#0F172A',
      },
    },
    { dark: theme === 'dark' }
  );

  if (theme === 'dark') {
    return [oneDark, baseSizing];
  }
  return [syntaxHighlighting(defaultHighlightStyle, { fallback: true }), baseSizing];
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ value, language, theme, fontSize, tabSize, diagnostics, onChange }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const langComp = useRef(new Compartment()).current;
    const themeComp = useRef(new Compartment()).current;
    const tabComp = useRef(new Compartment()).current;

    useImperativeHandle(ref, () => ({
      jumpToLine(line: number) {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.min(Math.max(1, line), view.state.doc.lines);
        const info = view.state.doc.line(clamped);
        view.dispatch({
          selection: { anchor: info.from },
          effects: EditorView.scrollIntoView(info.from, { y: 'center' }),
        });
        view.focus();
      },
      openFindReplace() {
        const view = viewRef.current;
        if (!view) return;
        if (searchPanelOpen(view.state)) {
          closeSearchPanel(view);
          view.focus();
        } else {
          openSearchPanel(view);
        }
      },
      focus() {
        viewRef.current?.focus();
      },
      insertText(text: string, cursorBackOffset = 0) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        const clampedBack = Math.min(Math.max(0, cursorBackOffset), text.length);
        const nextCursor = from + text.length - clampedBack;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: nextCursor },
          scrollIntoView: true,
        });
        view.focus();
      },
      runKeyboardAction(action: Exclude<KeyboardAction, 'shift' | 'caps'>) {
        const view = viewRef.current;
        if (!view) return;
        switch (action) {
          case 'backspace':
            deleteCharBackward(view);
            break;
          case 'enter':
            insertNewlineAndIndent(view);
            break;
          case 'tab': {
            const spaces = ' '.repeat(tabSize);
            const { from, to } = view.state.selection.main;
            view.dispatch({
              changes: { from, to, insert: spaces },
              selection: { anchor: from + spaces.length },
              scrollIntoView: true,
            });
            break;
          }
          case 'space': {
            const { from, to } = view.state.selection.main;
            view.dispatch({
              changes: { from, to, insert: ' ' },
              selection: { anchor: from + 1 },
              scrollIntoView: true,
            });
            break;
          }
          case 'left':
            cursorCharLeft(view);
            break;
          case 'right':
            cursorCharRight(view);
            break;
          case 'up':
            cursorLineUp(view);
            break;
          case 'down':
            cursorLineDown(view);
            break;
          case 'home':
            cursorLineStart(view);
            break;
          case 'end':
            cursorLineEnd(view);
            break;
          case 'undo':
            undo(view);
            break;
          case 'redo':
            redo(view);
            break;
        }
        view.focus();
      },
    }));

    // Mount CodeMirror 6 once
    useEffect(() => {
      if (!containerRef.current) return;

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          diagnosticHighlightField,
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          langComp.of(getLanguageExtension(language)),
          themeComp.of(buildThemeExtension(theme, fontSize)),
          tabComp.of([EditorState.tabSize.of(tabSize), indentUnit.of(' '.repeat(tabSize))]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
          EditorView.contentAttributes.of({
            'aria-label': 'Code editor',
            spellcheck: 'false',
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: containerRef.current,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync external value changes (switching tabs, loading sample, applying Error Coach autofix)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Sync language syntax highlighting
    useEffect(() => {
      viewRef.current?.dispatch({
        effects: langComp.reconfigure(getLanguageExtension(language)),
      });
    }, [language, langComp]);

    // Sync theme and font size
    useEffect(() => {
      viewRef.current?.dispatch({
        effects: themeComp.reconfigure(buildThemeExtension(theme, fontSize)),
      });
    }, [theme, fontSize, themeComp]);

    // Sync tab size (default 4 spaces)
    useEffect(() => {
      viewRef.current?.dispatch({
        effects: tabComp.reconfigure([
          EditorState.tabSize.of(tabSize),
          indentUnit.of(' '.repeat(tabSize)),
        ]),
      });
    }, [tabSize, tabComp]);

    // Sync error & warning line highlights
    useEffect(() => {
      viewRef.current?.dispatch({
        effects: setDiagnosticsEffect.of(diagnostics),
      });
    }, [diagnostics]);

    return (
      <div
        ref={containerRef}
        data-testid="code-editor"
        className="h-full w-full overflow-hidden bg-white dark:bg-[#0F172A]"
      />
    );
  }
);

CodeEditor.displayName = 'CodeEditor';

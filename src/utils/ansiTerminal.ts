export interface TerminalSpan {
  text: string;
  fgClass?: string;
  bgClass?: string;
}

const ANSI_FG: Record<number, string> = {
  30: 'text-slate-900 dark:text-slate-400',
  31: 'text-red-500',
  32: 'text-emerald-500',
  33: 'text-amber-500',
  34: 'text-blue-500',
  35: 'text-fuchsia-500',
  36: 'text-cyan-500',
  37: 'text-slate-200',
  90: 'text-slate-500',
  91: 'text-rose-400',
  92: 'text-emerald-400',
  93: 'text-yellow-300',
  94: 'text-sky-400',
  95: 'text-pink-400',
  96: 'text-cyan-300',
  97: 'text-white',
};

const ANSI_BG: Record<number, string> = {
  40: 'bg-slate-950',
  41: 'bg-red-900/70',
  42: 'bg-emerald-900/70',
  43: 'bg-amber-900/70',
  44: 'bg-blue-900/70',
  45: 'bg-fuchsia-900/70',
  46: 'bg-cyan-900/70',
  47: 'bg-slate-300 text-slate-950',
  100: 'bg-slate-800',
  101: 'bg-rose-700/70',
  102: 'bg-emerald-700/70',
  103: 'bg-amber-600/70',
  104: 'bg-blue-700/70',
  105: 'bg-fuchsia-700/70',
  106: 'bg-cyan-700/70',
  107: 'bg-white text-slate-950',
};

/**
 * Parses ANSI escape sequences emitted by Turbo C conio.h (clrscr, textcolor,
 * textbackground, gotoxy, clreol) into clean styled spans for our terminal.
 */
export function parseAnsiTerminalOutput(raw: string): TerminalSpan[] {
  // Handle clrscr() (\x1b[2J\x1b[H): keep output after the last full screen clear
  const clearMarker = '\x1b[2J';
  const lastClear = raw.lastIndexOf(clearMarker);
  const working = lastClear >= 0 ? raw.slice(lastClear + clearMarker.length) : raw;

  const spans: TerminalSpan[] = [];
  // eslint-disable-next-line no-control-regex
  const ansiRegex = /\x1b\[([0-9;]*)([A-Za-z])/g;

  let fgClass: string | undefined;
  let bgClass: string | undefined;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = ansiRegex.exec(working)) !== null) {
    if (match.index > lastIndex) {
      spans.push({
        text: working.slice(lastIndex, match.index),
        fgClass,
        bgClass,
      });
    }

    const params = match[1];
    const cmd = match[2];

    if (cmd === 'm') {
      const codes = (params || '0').split(';').map((n) => Number(n));
      for (const code of codes) {
        if (code === 0) {
          fgClass = undefined;
          bgClass = undefined;
        } else if (ANSI_FG[code]) {
          fgClass = ANSI_FG[code];
        } else if (ANSI_BG[code]) {
          bgClass = ANSI_BG[code];
        }
      }
    } else if (cmd === 'H' && params && params.includes(';')) {
      // gotoxy(x, y): insert clean spacing/newline cue if cursor moved
      const [rowStr, colStr] = params.split(';');
      const col = Math.max(1, Number(colStr) || 1);
      if (spans.length > 0 && rowStr !== '1') {
        spans.push({ text: `\n${' '.repeat(Math.min(col - 1, 40))}`, fgClass, bgClass });
      }
    }

    lastIndex = ansiRegex.lastIndex;
  }

  if (lastIndex < working.length) {
    spans.push({
      text: working.slice(lastIndex),
      fgClass,
      bgClass,
    });
  }

  return spans;
}

export function stripAnsiCodes(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

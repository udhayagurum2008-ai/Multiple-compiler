import type { CppCompatibilityMode, RawDiagnostic, ResolvedCppMode } from '../../types/ide';

export interface CppPreprocessResult {
  resolvedMode: ResolvedCppMode;
  transformedCode: string;
  virtualHeaders: Record<string, string>;
  unsupportedError?: RawDiagnostic;
}

const UNSUPPORTED_DOS_PATTERNS: Array<{ regex: RegExp; feature: string }> = [
  { regex: /#\s*include\s*[<"]graphics\.h[>"]/i, feature: 'graphics.h (BGI DOS graphics)' },
  { regex: /\binitgraph\s*\(/, feature: 'initgraph() (BGI DOS graphics)' },
  { regex: /#\s*include\s*[<"]bios\.h[>"]/i, feature: 'bios.h (16-bit BIOS hardware calls)' },
  { regex: /\b(int86|int86x|intdos|intdosx|intr)\s*\(/, feature: 'DOS software interrupts (int86/intdos)' },
  { regex: /\b(inport|inportb|outport|outportb)\s*\(/, feature: 'Direct hardware I/O ports (inport/outport)' },
];

export function detectCppMode(_code: string, requestedMode: CppCompatibilityMode): ResolvedCppMode {
  return requestedMode === 'turbo' ? 'turbo' : 'gcc';
}

export function checkUnsupportedDosFeatures(code: string): RawDiagnostic | undefined {
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip single-line comments
    if (/^\s*\/\//.test(line)) continue;
    for (const item of UNSUPPORTED_DOS_PATTERNS) {
      const m = item.regex.exec(line);
      if (m) {
        return {
          severity: 'error',
          line: i + 1,
          column: (m.index ?? 0) + 1,
          message: `UNSUPPORTED_DOS:${item.feature}`,
          raw: `${item.feature} is a 16-bit MS-DOS feature and is not supported in a web browser.`,
        };
      }
    }
  }
  return undefined;
}

export const BITS_STDC_HEADER = `#ifndef _CODEFORGE_BITS_STDCPP_H
#define _CODEFORGE_BITS_STDCPP_H
#include <iostream>
#include <iomanip>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <array>
#include <deque>
#include <list>
#include <forward_list>
#include <set>
#include <map>
#include <unordered_set>
#include <unordered_map>
#include <stack>
#include <queue>
#include <algorithm>
#include <numeric>
#include <functional>
#include <iterator>
#include <utility>
#include <tuple>
#include <bitset>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cctype>
#include <climits>
#include <cfloat>
#include <ctime>
#include <cassert>
#include <limits>
#include <memory>
#include <type_traits>
#include <stdexcept>
#endif
`;

export const CONIO_HEADER = `#ifndef _CODEFORGE_CONIO_H
#define _CODEFORGE_CONIO_H
#include <stdio.h>
#include <stdarg.h>
#include <stdlib.h>
#include <time.h>

#ifdef __cplusplus
extern "C" {
#endif

enum COLORS {
  BLACK = 0,
  BLUE = 1,
  GREEN = 2,
  CYAN = 3,
  RED = 4,
  MAGENTA = 5,
  BROWN = 6,
  LIGHTGRAY = 7,
  DARKGRAY = 8,
  LIGHTBLUE = 9,
  LIGHTGREEN = 10,
  LIGHTCYAN = 11,
  LIGHTRED = 12,
  LIGHTMAGENTA = 13,
  YELLOW = 14,
  WHITE = 15
};

static inline void clrscr(void) {
  printf("\\033[2J\\033[H");
  fflush(stdout);
}

static inline void clreol(void) {
  printf("\\033[K");
  fflush(stdout);
}

static inline void gotoxy(int x, int y) {
  if (x < 1) x = 1;
  if (y < 1) y = 1;
  printf("\\033[%d;%dH", y, x);
  fflush(stdout);
}

static inline void textcolor(int c) {
  static const int ansi_fg[16] = {
    30, 34, 32, 36, 31, 35, 33, 37,
    90, 94, 92, 96, 91, 95, 93, 97
  };
  int idx = c & 15;
  printf("\\033[%dm", ansi_fg[idx]);
  fflush(stdout);
}

static inline void textbackground(int c) {
  static const int ansi_bg[16] = {
    40, 44, 42, 46, 41, 45, 43, 47,
    100, 104, 102, 106, 101, 105, 103, 107
  };
  int idx = c & 15;
  printf("\\033[%dm", ansi_bg[idx]);
  fflush(stdout);
}

static inline int cprintf(const char *fmt, ...) {
  va_list args;
  va_start(args, fmt);
  int r = vprintf(fmt, args);
  va_end(args);
  fflush(stdout);
  return r;
}

static inline int cscanf(const char *fmt, ...) {
  va_list args;
  va_start(args, fmt);
  int r = vscanf(fmt, args);
  va_end(args);
  return r;
}

static inline int kbhit(void) {
  int ch = getchar();
  if (ch == EOF) return 0;
  ungetc(ch, stdin);
  return 1;
}

static inline int getch(void) {
  fflush(stdout);
  int ch = getchar();
  if (ch == EOF) return '\\n';
  return ch;
}

static inline int getche(void) {
  fflush(stdout);
  int ch = getchar();
  if (ch == EOF) return '\\n';
  putchar(ch);
  fflush(stdout);
  return ch;
}

static inline void delay(unsigned int ms) {
  if (ms > 5000) ms = 5000;
  struct timespec start, now;
  clock_gettime(CLOCK_MONOTONIC, &start);
  long long target_ns = (long long)ms * 1000000LL;
  while (1) {
    clock_gettime(CLOCK_MONOTONIC, &now);
    long long elapsed = (now.tv_sec - start.tv_sec) * 1000000000LL + (now.tv_nsec - start.tv_nsec);
    if (elapsed >= target_ns) break;
  }
}

static inline int flushall(void) {
  return fflush(NULL);
}

#ifdef __cplusplus
}
#endif
#endif
`;

export const DOS_HEADER = `#ifndef _CODEFORGE_DOS_H
#define _CODEFORGE_DOS_H
#include <conio.h>
#endif
`;

export const IOSTREAM_H_SHIM = `#ifndef _CODEFORGE_IOSTREAM_H
#define _CODEFORGE_IOSTREAM_H
#include <iostream>
#include <iomanip>
using namespace std;
#endif
`;

export const TURBO_COMPAT_PRELUDE = `#include <stdio.h>
#include <string.h>
#include <stdlib.h>
static inline char* _codeforge_gets(char* s) {
  if (!fgets(s, 1024, stdin)) return NULL;
  size_t len = strlen(s);
  if (len > 0 && s[len - 1] == '\\n') s[len - 1] = '\\0';
  return s;
}
static inline int _codeforge_fflush(FILE* f) {
  if (f == stdin) return 0;
  return fflush(f);
}
static inline int _codeforge_system(const char* cmd) {
  if (!cmd) return 0;
  if (strcmp(cmd, "cls") == 0 || strcmp(cmd, "clear") == 0) {
    printf("\\033[2J\\033[H");
    fflush(stdout);
    return 0;
  }
  if (strcmp(cmd, "pause") == 0) {
    printf("\\nPress any key to continue . . .\\n");
    fflush(stdout);
    return 0;
  }
  return 0;
}
#define gets(s) _codeforge_gets(s)
#define fflush(f) _codeforge_fflush(f)
#define system(c) _codeforge_system(c)
`;

export const STDIO_UNBUFFER_HEADER = `#ifndef _CODEFORGE_STDIO_INIT_H
#define _CODEFORGE_STDIO_INIT_H
#include <stdio.h>
static void __attribute__((constructor, used)) _codeforge_unbuffer_stdio(void) {
  setvbuf(stdout, NULL, _IONBF, 0);
  setvbuf(stderr, NULL, _IONBF, 0);
}
#endif
`;

/**
 * Strictly separates Dev-C++ ('gcc') and Turbo C++ ('turbo') preprocessing:
 * - Dev-C++ mode: standard C17/C++17 + bits/stdc++.h only, zero Turbo headers or code rewrites.
 * - Turbo C++ mode: conio.h, dos.h, iostream.h, Turbo prelude + void main()/bare main() support, no bits/stdc++.h.
 * Line numbers always remain 1-to-1 with the user's editor.
 */
export function preprocessCppSource(
  code: string,
  _language: 'c' | 'cpp',
  requestedMode: CppCompatibilityMode
): CppPreprocessResult {
  const resolvedMode = detectCppMode(code, requestedMode);

  // Strict header isolation between Dev-C++ and Turbo C++ modes
  const virtualHeaders: Record<string, string> =
    resolvedMode === 'turbo'
      ? {
          'conio.h': CONIO_HEADER,
          'dos.h': DOS_HEADER,
          'iostream.h': IOSTREAM_H_SHIM,
          '_codeforge_stdio_init.h': STDIO_UNBUFFER_HEADER,
          '_codeforge_turbo_prelude.h': TURBO_COMPAT_PRELUDE,
        }
      : {
          'bits/stdc++.h': BITS_STDC_HEADER,
          '_codeforge_stdio_init.h': STDIO_UNBUFFER_HEADER,
        };

  const unsupportedError = checkUnsupportedDosFeatures(code);
  if (unsupportedError) {
    return {
      resolvedMode,
      transformedCode: code,
      virtualHeaders,
      unsupportedError,
    };
  }

  // Dev-C++ mode compiles user source completely verbatim (zero rewrites)
  if (resolvedMode === 'gcc') {
    return {
      resolvedMode,
      transformedCode: code,
      virtualHeaders,
    };
  }

  // Turbo C++ mode: rewrite void main() / bare main() and Turbo headers on the exact same line
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*void\s+main\s*\(/.test(lines[i])) {
      lines[i] = lines[i].replace(/(\b)void(\s+main\s*\()/, '$1int$2');
    } else if (/^\s*main\s*\(/.test(lines[i])) {
      lines[i] = lines[i].replace(/^(\s*)main(\s*\()/, '$1int main$2');
    }
    if (/^\s*#\s*include\s*<iostream\.h>/.test(lines[i])) {
      lines[i] = lines[i].replace(/<iostream\.h>/, '"iostream.h"');
    }
    if (/^\s*#\s*include\s*<conio\.h>/.test(lines[i])) {
      lines[i] = lines[i].replace(/<conio\.h>/, '"conio.h"');
    }
    if (/^\s*#\s*include\s*<dos\.h>/.test(lines[i])) {
      lines[i] = lines[i].replace(/<dos\.h>/, '"dos.h"');
    }
  }

  return {
    resolvedMode,
    transformedCode: lines.join('\n'),
    virtualHeaders,
  };
}

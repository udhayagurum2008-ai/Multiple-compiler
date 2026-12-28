import type {
  CoachReport,
  DiagnosticItem,
  DiagnosticSeverity,
  ExecutionResult,
  LanguageId,
  OutputComparison,
  OutputDiffLine,
  RawDiagnostic,
} from '../types/ide';

const ENCOURAGING_LINES = [
  'Clean logic and zero mistakes. Keep up this great habit!',
  'Your code compiled smoothly and finished with exit code 0.',
  'Great work! Try tweaking the inputs or testing edge cases next.',
  'Spotless run! You are building strong engineering fundamentals.',
];

const KNOWN_FUNCTIONS: Record<LanguageId, string[]> = {
  c: [
    'printf', 'scanf', 'puts', 'gets', 'fgets', 'getchar', 'putchar', 'strlen',
    'strcpy', 'strcmp', 'strcat', 'malloc', 'calloc', 'realloc', 'free', 'sqrt',
    'pow', 'abs', 'fabs', 'sin', 'cos', 'clrscr', 'getch', 'getche', 'gotoxy',
    'textcolor', 'textbackground', 'cprintf', 'cscanf', 'clreol', 'delay', 'main',
  ],
  cpp: [
    'cout', 'cin', 'endl', 'printf', 'scanf', 'getline', 'push_back', 'size',
    'length', 'sort', 'reverse', 'swap', 'min', 'max', 'sqrt', 'pow', 'abs',
    'clrscr', 'getch', 'gotoxy', 'textcolor', 'main',
  ],
  python: [
    'print', 'input', 'len', 'range', 'int', 'float', 'str', 'list', 'dict',
    'set', 'tuple', 'sum', 'min', 'max', 'sorted', 'enumerate', 'zip', 'map',
    'filter', 'abs', 'round', 'open', 'type', 'isinstance', 'append', 'split',
  ],
  java: [
    'println', 'print', 'printf', 'nextInt', 'nextDouble', 'nextLine', 'next',
    'length', 'charAt', 'substring', 'equals', 'toString', 'valueOf', 'parseInt',
    'parseDouble', 'sort', 'sqrt', 'pow', 'abs', 'max', 'min', 'main',
  ],
  javascript: [
    'console.log', 'log', 'parseInt', 'parseFloat', 'Number', 'String', 'Array',
    'Math.sqrt', 'Math.pow', 'Math.max', 'Math.min', 'Math.floor', 'Math.round',
    'push', 'pop', 'map', 'filter', 'reduce', 'forEach', 'length', 'readline',
  ],
  sql: [
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'CREATE', 'TABLE',
    'UPDATE', 'SET', 'DELETE', 'ORDER', 'GROUP', 'HAVING', 'JOIN', 'COUNT',
    'SUM', 'AVG', 'MIN', 'MAX',
  ],
  lua: [
    'print', 'tonumber', 'tostring', 'type', 'pairs', 'ipairs', 'table.insert',
    'table.sort', 'string.len', 'string.sub', 'math.sqrt', 'math.floor', 'io.read',
    'io.write',
  ],
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function suggestClosestFunction(name: string, language: LanguageId): string | null {
  const candidates = KNOWN_FUNCTIONS[language] || [];
  let best: string | null = null;
  let bestDist = Infinity;
  const lower = name.toLowerCase();
  for (const c of candidates) {
    const dist = levenshtein(lower, c.toLowerCase());
    const maxAllowed = c.length <= 4 ? 1 : 2;
    if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

function getLine(lines: string[], lineNum: number): string {
  if (lineNum < 1 || lineNum > lines.length) return '';
  return lines[lineNum - 1];
}

function makeId(prefix: string, line: number, col: number, idx: number): string {
  return `${prefix}-${line}-${col}-${idx}`;
}

const LANGUAGE_LABELS: Record<LanguageId, string> = {
  c: 'C',
  cpp: 'C++',
  python: 'Python 3',
  java: 'Java',
  javascript: 'JavaScript',
  sql: 'SQL',
  lua: 'Lua',
};

/**
 * Detects when a student pasted code for a different language than the currently selected tab.
 * Only returns a suggestion when the syntax signature is unmistakable.
 */
export function detectLikelyLanguageMismatch(
  code: string,
  currentLanguage: LanguageId
): LanguageId | null {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const hasCppInclude =
    /#\s*include\s*<(?:iostream|bits\/stdc\+\+\.h|vector|string|algorithm|cmath)>/.test(trimmed) ||
    /\busing\s+namespace\s+std\s*;/.test(trimmed) ||
    /\bstd::(?:cout|cin)\b/.test(trimmed);
  const hasCInclude = /#\s*include\s*<(?:stdio\.h|stdlib\.h|conio\.h|math\.h|string\.h)>/.test(trimmed);
  const hasJavaSignature =
    /\bpublic\s+static\s+void\s+main\s*\(/.test(trimmed) || /\bSystem\.out\.print/.test(trimmed);
  const hasPythonSignature =
    /(?:^|\n)\s*def\s+[A-Za-z_]\w*\s*\([^)]*\)\s*:/.test(trimmed) ||
    (/(?:^|\n)\s*(?:import|from)\s+[A-Za-z_]\w*/.test(trimmed) && !/[{};]/.test(trimmed));
  const hasSqlSignature =
    /^\s*(?:SELECT|CREATE\s+TABLE|INSERT\s+INTO|UPDATE\s+\w+\s+SET)\b/i.test(trimmed) &&
    !/\b(function|const|let|var|int\s+main|def\s+|public\s+class)\b/.test(trimmed);

  if (hasCppInclude && currentLanguage !== 'cpp') return 'cpp';
  if (hasCInclude && !hasCppInclude && currentLanguage !== 'c' && currentLanguage !== 'cpp') return 'c';
  if (hasJavaSignature && currentLanguage !== 'java') return 'java';
  if (hasPythonSignature && currentLanguage !== 'python') return 'python';
  if (hasSqlSignature && currentLanguage !== 'sql') return 'sql';
  return null;
}

/**
 * Optional static helper checks (used for unit tests and targeted diagnostics).
 * Compilation itself relies on real Clang / OpenJDK / CPython / V8 / SQLite / Lua compilers
 * so valid student programs are never falsely blocked.
 */
export function runStaticBeginnerChecks(
  code: string,
  language: LanguageId,
  fileName: string,
  resolvedCppMode?: 'gcc' | 'turbo'
): RawDiagnostic[] {
  const diagnostics: RawDiagnostic[] = [];
  const lines = code.split('\n');

  if (language === 'c' || language === 'cpp') {
    // Track declared scalar/array variable types for format-specifier & scanf & array-bound checks
    const varTypes = new Map<string, { type: string; isArray: boolean; isPointer: boolean; arraySize?: number; initialized: boolean; declLine: number }>();

    const declRegex = /\b(int|float|double|char|long|short)\s+([^;]+);/;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('#')) continue;

      // Parse simple variable declarations (skip function definitions with '(')
      if (!trimmed.includes('(')) {
        const m = declRegex.exec(trimmed);
        if (m) {
          const baseType = m[1];
          const rest = m[2];
          for (const part of rest.split(',')) {
            const cleaned = part.trim();
            const arrMatch = /^(\*?)([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]/.exec(cleaned);
            if (arrMatch) {
              varTypes.set(arrMatch[2], {
                type: baseType,
                isArray: true,
                isPointer: false,
                arraySize: Number(arrMatch[3]),
                initialized: cleaned.includes('='),
                declLine: i + 1,
              });
              continue;
            }
            const varMatch = /^(\*?)([A-Za-z_]\w*)(?:\s*=(.*))?$/.exec(cleaned);
            if (varMatch) {
              varTypes.set(varMatch[2], {
                type: baseType,
                isArray: false,
                isPointer: varMatch[1] === '*',
                initialized: varMatch[3] !== undefined,
                declLine: i + 1,
              });
            }
          }
        }
      }

      // Check scanf("%d", x) without & (CRITICAL beginner mistake!)
      const scanfMatch = /\b(?:scanf|cscanf)\s*\(\s*"([^"]*)"\s*,\s*([^)]+)\)/.exec(line);
      if (scanfMatch) {
        const fmt = scanfMatch[1];
        const specs = fmt.match(/%(?:[0-9.*]*)(?:ll|l|h)?(?:\[[^\]]+\]|[diuoxXfFeEgGaAcsp])/g) || [];
        // Filter out assignment-suppressed specs like %*d which do not consume an argument
        const activeSpecs = specs.filter((s) => !s.startsWith('%*'));
        const args = scanfMatch[2].split(',').map((a) => a.trim());

        for (let k = 0; k < Math.min(activeSpecs.length, args.length); k++) {
          const spec = activeSpecs[k];
          const arg = args[k];
          const isStringSpec = spec.endsWith('s') || spec.includes('[');
          const cleanIdent = arg.replace(/^&/, '').trim();
          const info = varTypes.get(cleanIdent);

          // Missing & on non-string, non-pointer, non-array scalar variable that we actually saw declared
          if (!isStringSpec && !arg.startsWith('&') && /^[A-Za-z_]\w*$/.test(arg)) {
            if (info && !info.isArray && !info.isPointer) {
              const commaIdx = line.indexOf(',', scanfMatch.index);
              const searchFrom = commaIdx !== -1 ? commaIdx + 1 : scanfMatch.index;
              const col = line.indexOf(arg, searchFrom) + 1;
              diagnostics.push({
                severity: 'error',
                line: i + 1,
                column: Math.max(1, col),
                message: `SCANF_MISSING_AMP:${arg}`,
                raw: `scanf expects a memory address (&${arg}) for format '${spec}', not the variable value '${arg}'.`,
              });
            }
          }

          // Wrong format specifier (%d vs %f)
          if (info) {
            if (/%[diu]/.test(spec) && (info.type === 'float' || info.type === 'double')) {
              diagnostics.push({
                severity: 'error',
                line: i + 1,
                column: line.indexOf(spec, scanfMatch.index) + 1,
                message: `FORMAT_MISMATCH:${spec}:${info.type}:${cleanIdent}`,
                raw: `Format specifies integer '${spec}' but argument '${arg}' has type '${info.type}'.`,
              });
            } else if (/%f/.test(spec) && info.type === 'int') {
              diagnostics.push({
                severity: 'error',
                line: i + 1,
                column: line.indexOf(spec, scanfMatch.index) + 1,
                message: `FORMAT_MISMATCH:${spec}:${info.type}:${cleanIdent}`,
                raw: `Format specifies float '${spec}' but argument '${arg}' has type 'int'.`,
              });
            }
          }
        }
      }

      // Check printf format mismatch (%d with float/double or %f with int)
      const printfMatch = /\b(?:printf|cprintf)\s*\(\s*"([^"]*)"\s*,\s*([^)]+)\)/.exec(line);
      if (printfMatch) {
        const fmt = printfMatch[1];
        const specs = fmt.match(/%(?:[-+0 #]*\d*(?:\.\d*)?)(?:ll|l|h)?[diuoxXfFeEgGaAcsp]/g) || [];
        const args = printfMatch[2].split(',').map((a) => a.trim());
        for (let k = 0; k < Math.min(specs.length, args.length); k++) {
          const spec = specs[k];
          const arg = args[k];
          const info = varTypes.get(arg);
          if (!info) continue;
          if (/^%[0-9.]*[diu]$/.test(spec) && (info.type === 'float' || info.type === 'double')) {
            diagnostics.push({
              severity: 'warning',
              line: i + 1,
              column: line.indexOf(spec, printfMatch.index) + 1,
              message: `FORMAT_MISMATCH:${spec}:${info.type}:${arg}`,
              raw: `printf format '${spec}' expects an integer, but '${arg}' is '${info.type}'.`,
            });
          } else if (/^%[0-9.]*[fF]$/.test(spec) && info.type === 'int') {
            diagnostics.push({
              severity: 'warning',
              line: i + 1,
              column: line.indexOf(spec, printfMatch.index) + 1,
              message: `FORMAT_MISMATCH:${spec}:${info.type}:${arg}`,
              raw: `printf format '${spec}' expects a decimal number, but '${arg}' is 'int'.`,
            });
          }
        }
      }

      // Check `=` used instead of `==` inside if(...) or while(...)
      const condAssign = /\b(if|while)\s*\(\s*([A-Za-z_]\w*)\s*=\s*([^=][^)]*)\)/.exec(line);
      if (condAssign && !line.includes('==') && !line.includes('!=') && !line.includes('<=') && !line.includes('>=')) {
        const col = line.indexOf('=', condAssign.index) + 1;
        diagnostics.push({
          severity: 'warning',
          line: i + 1,
          column: Math.max(1, col),
          message: `ASSIGN_IN_CONDITION:${condAssign[1]}:${condAssign[2]}:${condAssign[3].trim()}`,
          raw: `Using '=' instead of '==' inside ${condAssign[1]}() assigns a value instead of comparing.`,
        });
      }

      // Check static constant array index out of bounds: arr[N] where N >= arraySize or N < 0
      const arrAccessRegex = /\b([A-Za-z_]\w*)\s*\[\s*(-?\d+)\s*\]/g;
      let am: RegExpExecArray | null;
      while ((am = arrAccessRegex.exec(line)) !== null) {
        const varName = am[1];
        const idxVal = Number(am[2]);
        const info = varTypes.get(varName);
        if (info && info.isArray && info.arraySize !== undefined && info.declLine !== i + 1) {
          if (idxVal < 0 || idxVal >= info.arraySize) {
            diagnostics.push({
              severity: 'error',
              line: i + 1,
              column: am.index + 1,
              message: `ARRAY_OOB:${varName}:${idxVal}:${info.arraySize}`,
              raw: `Array index ${idxVal} is out of bounds for '${varName}[${info.arraySize}]' (valid indexes: 0 to ${info.arraySize - 1}).`,
            });
          }
        }
      }
    }

    // Check missing main() in C/C++
    if (!/\bmain\s*\(/.test(code)) {
      diagnostics.push({
        severity: 'error',
        line: Math.max(1, lines.length),
        column: 1,
        message: 'MISSING_MAIN',
        raw: `No main() function found. Every ${language === 'c' ? 'C' : 'C++'} program needs a main() entry point.`,
      });
    }

    // In Dev-C++ mode, check if void main() was used
    if (resolvedCppMode === 'gcc') {
      const vmIdx = lines.findIndex((l) => /^\s*void\s+main\s*\(/.test(l));
      if (vmIdx !== -1) {
        diagnostics.push({
          severity: 'error',
          line: vmIdx + 1,
          column: lines[vmIdx].indexOf('void') + 1,
          message: 'VOID_MAIN_IN_GCC',
          raw: `'main' must return 'int' in Dev-C++ mode (change to 'int main()' or switch to Turbo C++ mode).`,
        });
      }
    }
  }

  if (language === 'java') {
    // Check missing public static void main
    const hasMain =
      /\b(?:public\s+static|static\s+public)\s+void\s+main\s*\(\s*(?:final\s+)?(?:java\.lang\.)?String\s*(?:\[\s*\]\s*\w+|\w+\s*\[\s*\]|\.\.\.\s*\w+)\s*\)/.test(
        code
      );
    if (!hasMain && /\bclass\s+\w+/.test(code)) {
      const classLine = lines.findIndex((l) => /\bclass\s+\w+/.test(l));
      diagnostics.push({
        severity: 'error',
        line: classLine >= 0 ? classLine + 1 : 1,
        column: 1,
        message: 'JAVA_MISSING_MAIN',
        raw: 'Main method not found. Define: public static void main(String[] args)',
      });
    }

    // Check file name vs public class name tip ONLY when student explicitly gave a different custom filename
    // (Default names like Main.java, main.java, Untitled*.java are auto-named silently so any public class runs cleanly!)
    const pubMatch = /\bpublic\s+class\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(code);
    if (pubMatch && fileName.endsWith('.java')) {
      const base = fileName.replace(/\.java$/, '');
      if (base !== pubMatch[1] && base.toLowerCase() !== 'main' && !/^Untitled/i.test(base)) {
        const lineIdx = lines.findIndex((l) => l.includes(`class ${pubMatch[1]}`));
        diagnostics.push({
          severity: 'warning',
          line: lineIdx >= 0 ? lineIdx + 1 : 1,
          column: 1,
          message: `JAVA_CLASS_FILE_MISMATCH:${pubMatch[1]}:${fileName}`,
          raw: `Public class '${pubMatch[1]}' does not match tab filename '${fileName}'. In standard javac, the file must be named '${pubMatch[1]}.java'.`,
        });
      }
    }
  }

  return diagnostics;
}

/**
 * Translates a single raw compiler/interpreter/static diagnostic into a warm,
 * plain-English Error Coach card with caret marker and optional safe autofix.
 */
export function translateDiagnostic(
  raw: RawDiagnostic,
  code: string,
  language: LanguageId,
  index: number
): DiagnosticItem {
  const lines = code.split('\n');
  const lineNum = Math.min(Math.max(1, raw.line || 1), Math.max(1, lines.length));
  const codeLine = getLine(lines, lineNum);
  const col = Math.min(Math.max(1, raw.column || 1), Math.max(1, codeLine.length + 1));
  const msg = raw.message || raw.raw || 'Unknown error';
  const lower = msg.toLowerCase();

  // 1. Unsupported DOS feature (graphics.h / DOS interrupts)
  if (msg.startsWith('UNSUPPORTED_DOS:')) {
    const feature = msg.slice('UNSUPPORTED_DOS:'.length);
    return {
      id: makeId('dos', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `${feature} is a 16-bit MS-DOS feature and is not supported in a web browser.`,
      howToFix: `Remove this line to run text-mode Turbo C (conio.h colors, clrscr, gotoxy work great!), or use Python with Matplotlib for charts and drawings.`,
      rawMessage: raw.raw,
    };
  }

  // 2. scanf missing &
  if (msg.startsWith('SCANF_MISSING_AMP:')) {
    const varName = msg.slice('SCANF_MISSING_AMP:'.length);
    const fixedLine = codeLine.replace(new RegExp(`(,\\s*)(${varName})\\b`), `$1&${varName}`);
    return {
      id: makeId('scanf', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You passed '${varName}' to scanf without '&'. scanf needs the memory address of '${varName}' so it knows where to store the typed input.`,
      howToFix: `Add '&' right before '${varName}'.`,
      correctedLine: fixedLine,
      safeFix:
        fixedLine !== codeLine
          ? {
              line: lineNum,
              replacementLine: fixedLine,
              description: `Add & before ${varName}`,
            }
          : undefined,
      rawMessage: raw.raw,
    };
  }

  // 2b. Real Clang -Wformat: scanf missing & (e.g. format specifies type 'int *' but the argument has type 'int')
  const clangScanfAmp =
    /format specifies type '([^']*\*)' but the argument has type '((?:(?:unsigned|signed)\s+)?(?:int|long|long long|short|float|double|char))'/i.exec(
      msg
    );
  if (clangScanfAmp) {
    const restFromCol = codeLine.slice(Math.max(0, col - 1));
    const identMatch = /^([A-Za-z_]\w*(?:\s*\[[^\]]+\])?)/.exec(restFromCol);
    const varName = identMatch ? identMatch[1] : 'the variable';
    const canFix = Boolean(identMatch) && !restFromCol.startsWith('&');
    const fixedLine = canFix
      ? `${codeLine.slice(0, col - 1)}&${codeLine.slice(col - 1)}`
      : undefined;
    return {
      id: makeId('scanf-clang', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You passed '${varName}' to scanf without '&'. scanf needs the memory address (&${varName}) so it knows where to store the typed input.`,
      howToFix: `Add '&' right before '${varName}'.`,
      correctedLine: fixedLine,
      safeFix:
        fixedLine && fixedLine !== codeLine
          ? {
              line: lineNum,
              replacementLine: fixedLine,
              description: `Add & before ${varName}`,
            }
          : undefined,
      rawMessage: raw.raw,
    };
  }

  // 3. Wrong format specifier (%d vs %f) — static OR real Clang -Wformat
  if (msg.startsWith('FORMAT_MISMATCH:')) {
    const [, spec, varType, varName] = msg.split(':');
    const rightSpec = varType === 'int' ? '%d' : varType === 'double' ? '%lf' : '%f';
    const fixedLine = codeLine.replace(spec, rightSpec);
    return {
      id: makeId('fmt', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You used '${spec}', but '${varName}' is a '${varType}' variable. Using the wrong format code prints or reads garbage values.`,
      howToFix: `Change '${spec}' to '${rightSpec}' so it matches '${varName}'.`,
      correctedLine: fixedLine,
      safeFix:
        fixedLine !== codeLine
          ? {
              line: lineNum,
              replacementLine: fixedLine,
              description: `Change ${spec} to ${rightSpec}`,
            }
          : undefined,
      rawMessage: raw.raw,
    };
  }

  const clangFmtMismatch = /format specifies type '([^']+)' but the argument has type '([^']+)'/i.exec(msg);
  if (clangFmtMismatch) {
    const expectedType = clangFmtMismatch[1];
    const actualType = clangFmtMismatch[2];
    const baseActual = actualType.replace(/\s*\*\s*$/, '').trim();
    const suggestedSpec =
      baseActual === 'double'
        ? expectedType.includes('*')
          ? '%lf'
          : '%f'
        : baseActual === 'float'
        ? '%f'
        : baseActual === 'long long'
        ? '%lld'
        : baseActual === 'long'
        ? '%ld'
        : baseActual === 'char' && !actualType.includes('*')
        ? '%c'
        : actualType.includes('char *')
        ? '%s'
        : '%d';
    return {
      id: makeId('fmt-clang', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `Format specifier mismatch: your format string expects '${expectedType}', but the argument has type '${actualType}'.`,
      howToFix: `Use '${suggestedSpec}' in the format string so it matches '${actualType}'.`,
      rawMessage: raw.raw,
    };
  }

  // 3b. C++ try/throw under WASI -fno-exceptions
  if (/cannot use '(?:try|throw)' with exceptions disabled/i.test(msg)) {
    return {
      id: makeId('noexc', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `The offline WebAssembly C++ runtime runs with C++ exceptions disabled, so 'try'/'throw' is not enabled.`,
      howToFix: `Check error conditions with normal 'if' statements or return error codes instead of 'try'/'throw'.`,
      rawMessage: raw.raw,
    };
  }

  // 4. = used instead of == inside if/while
  if (msg.startsWith('ASSIGN_IN_CONDITION:') || /using the result of an assignment as a condition/i.test(msg)) {
    const fixedLine = codeLine.replace(/(\b(?:if|while)\s*\([^=<>!]+?)\s*=\s*([^=])/, '$1 == $2');
    return {
      id: makeId('assign', lineNum, col, index),
      severity: 'warning',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You used a single '=' inside a condition. A single '=' assigns a value, while '==' checks if two values are equal.`,
      howToFix: `Use '==' to compare values.`,
      correctedLine: fixedLine !== codeLine ? fixedLine : undefined,
      safeFix:
        fixedLine !== codeLine
          ? {
              line: lineNum,
              replacementLine: fixedLine,
              description: 'Replace = with == in condition',
            }
          : undefined,
      rawMessage: raw.raw,
    };
  }

  // 5. Array index out of range (static or runtime)
  if (
    msg.startsWith('ARRAY_OOB:') ||
    /array index .* is past the end of the array/i.test(msg) ||
    /ArrayIndexOutOfBoundsException/i.test(msg) ||
    /IndexError: list index out of range/i.test(msg)
  ) {
    let detail = 'Your code tried to read or write an array position that does not exist.';
    if (msg.startsWith('ARRAY_OOB:')) {
      const [, name, idxVal, size] = msg.split(':');
      detail = `Array '${name}' has size ${size}, so valid indexes are 0 to ${Number(size) - 1}. Index ${idxVal} is outside the array.`;
    }
    return {
      id: makeId('oob', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: detail,
      howToFix: `Keep your index between 0 and (size - 1). For loops usually use 'i < size' instead of 'i <= size'.`,
      rawMessage: raw.raw,
    };
  }

  // 6. Void main in Dev-C++ mode
  if (msg === 'VOID_MAIN_IN_GCC' || /'main' must return 'int'/i.test(msg)) {
    const fixedLine = codeLine.replace(/\bvoid(\s+main\s*\()/, 'int$1');
    return {
      id: makeId('voidmain', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `Dev-C++ mode requires 'int main()' instead of 'void main()'.`,
      howToFix: `Change 'void main()' to 'int main()' (and add 'return 0;'), or switch to Turbo C++ mode in the top toolbar.`,
      correctedLine: fixedLine,
      safeFix:
        fixedLine !== codeLine
          ? {
              line: lineNum,
              replacementLine: fixedLine,
              description: 'Change void main() to int main()',
            }
          : undefined,
      rawMessage: raw.raw,
    };
  }

  // 6b. Mode-specific header mismatch (Turbo C++ header in Dev-C++ mode, or Dev-C++ header in Turbo C++ mode)
  const turboHeaderNotFound = /'(conio\.h|dos\.h|iostream\.h)' file not found/i.exec(msg);
  if (turboHeaderNotFound) {
    const hdr = turboHeaderNotFound[1];
    return {
      id: makeId('modehdr-turbo', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `'${hdr}' is a Turbo C++ header, and you are currently in Dev-C++ mode.`,
      howToFix: `Click "Turbo C++" in the top toolbar to run this program in Turbo C++ mode, or use standard Dev-C++ headers like <stdio.h> / <iostream>.`,
      rawMessage: raw.raw,
    };
  }

  if (/'bits\/stdc\+\+\.h' file not found/i.test(msg)) {
    return {
      id: makeId('modehdr-devcpp', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `'bits/stdc++.h' is a Dev-C++ header, and you are currently in Turbo C++ mode.`,
      howToFix: `Click "Dev-C++" in the top toolbar to run this program in Dev-C++ mode, or use <iostream.h> / <stdio.h> in Turbo C++ mode.`,
      rawMessage: raw.raw,
    };
  }

  // 7. Missing main()
  if (msg === 'MISSING_MAIN' || msg === 'JAVA_MISSING_MAIN' || /undefined symbol: main/i.test(msg)) {
    const fixHint =
      language === 'java'
        ? 'Add `public static void main(String[] args) { ... }` inside your class.'
        : 'Add an `int main() { ... return 0; }` function where your program starts.';
    return {
      id: makeId('main', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `Your program does not have a main() entry point, so the computer does not know where to start running.`,
      howToFix: fixHint,
      rawMessage: raw.raw,
    };
  }

  // 8. Java class / file name mismatch
  if (msg.startsWith('JAVA_CLASS_FILE_MISMATCH:') || /is public, should be declared in a file named/i.test(msg)) {
    const parts = msg.split(':');
    const cls = parts[1] || 'Main';
    return {
      id: makeId('javacls', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `In Java, a public class named '${cls}' is normally saved in a file named '${cls}.java'.`,
      howToFix: `CodeForge auto-names it when compiling, but renaming your tab to '${cls}.java' is good Java practice.`,
      rawMessage: raw.raw,
    };
  }

  // 9. Missing semicolon (Clang, Javac)
  if (/expected ';'|';' expected/i.test(msg)) {
    // Often Clang reports missing ';' on the NEXT line after the statement
    let targetLine = lineNum;
    let targetText = codeLine;
    if (/after expression|at end of declaration/i.test(msg) && targetText.trim() && !targetText.trim().endsWith(';')) {
      targetLine = lineNum;
    } else if (lineNum > 1) {
      const prev = getLine(lines, lineNum - 1);
      const pt = prev.trim();
      if (pt && !pt.endsWith(';') && !pt.endsWith('{') && !pt.endsWith('}') && !pt.startsWith('#') && !pt.startsWith('//')) {
        targetLine = lineNum - 1;
        targetText = prev;
      }
    }
    const fixedLine = `${targetText.replace(/\s+$/, '')};`;
    return {
      id: makeId('semi', targetLine, targetText.length + 1, index),
      severity: 'error',
      line: targetLine,
      column: Math.max(1, targetText.trimEnd().length + 1),
      codeLine: targetText,
      whatWentWrong: `A semicolon ';' is missing at the end of this statement.`,
      howToFix: `Put a ';' at the end of line ${targetLine}.`,
      correctedLine: fixedLine,
      safeFix: {
        line: targetLine,
        replacementLine: fixedLine,
        description: `Add missing ';' at end of line ${targetLine}`,
      },
      rawMessage: raw.raw,
    };
  }

  // 10. Python missing colon
  if (language === 'python' && /expected ':'|invalid syntax/i.test(msg)) {
    const isColonCandidate = (text: string) => {
      const t = text.trim();
      return /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(t) && !t.endsWith(':');
    };
    let targetLine = lineNum;
    let targetText = codeLine;
    if (!isColonCandidate(targetText) && lineNum > 1 && isColonCandidate(getLine(lines, lineNum - 1))) {
      targetLine = lineNum - 1;
      targetText = getLine(lines, lineNum - 1);
    }
    if (isColonCandidate(targetText)) {
      const fixedLine = `${targetText.replace(/\s+$/, '')}:`;
      return {
        id: makeId('pycolon', targetLine, targetText.length + 1, index),
        severity: 'error',
        line: targetLine,
        column: Math.max(1, targetText.trimEnd().length + 1),
        codeLine: targetText,
        whatWentWrong: `Python needs a colon ':' at the end of an if, for, while, def, or class line.`,
        howToFix: `Add ':' at the end of line ${targetLine}.`,
        correctedLine: fixedLine,
        safeFix: {
          line: targetLine,
          replacementLine: fixedLine,
          description: `Add missing ':' at end of line ${targetLine}`,
        },
        rawMessage: raw.raw,
      };
    }
  }

  // 11. Python indentation error
  if (language === 'python' && /IndentationError|expected an indented block|unexpected indent|unindent does not match/i.test(msg)) {
    const needsIndent = /expected an indented block/i.test(msg);
    const fixedLine = needsIndent ? `    ${codeLine.trimStart()}` : codeLine.trimStart();
    return {
      id: makeId('pyindent', lineNum, 1, index),
      severity: 'error',
      line: lineNum,
      column: 1,
      codeLine,
      whatWentWrong: needsIndent
        ? `This line must be indented (4 spaces) because it belongs inside the block above it.`
        : `The spaces at the start of this line do not line up with the surrounding code block.`,
      howToFix: needsIndent
        ? `Press Tab (4 spaces) at the start of line ${lineNum}.`
        : `Align the leading spaces on line ${lineNum} using multiples of 4 spaces.`,
      correctedLine: needsIndent ? fixedLine : undefined,
      safeFix: needsIndent
        ? {
            line: lineNum,
            replacementLine: fixedLine,
            description: `Indent line ${lineNum} by 4 spaces`,
          }
        : undefined,
      rawMessage: raw.raw,
    };
  }

  // 12. Missing or extra bracket / brace / parenthesis
  if (
    /expected '\)'|expected '\}'|expected '\]'|unmatched|unclosed|reached end of file while parsing|Unexpected token '\}'|Unexpected end of input|was never closed/i.test(
      msg
    )
  ) {
    return {
      id: makeId('brace', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `A bracket, brace, or parenthesis '( )', '{ }', or '[ ]' is missing or has an extra unmatched partner.`,
      howToFix: `Check that every opening '(', '{', or '[' has a matching closing ')', '}', or ']' around line ${lineNum}.`,
      rawMessage: raw.raw,
    };
  }

  // 13. Missing header or import
  if (
    /implicitly declaring library function|did you forget to '#include|no member named 'cout' in namespace 'std'|use of undeclared identifier '(cout|cin|endl|string|vector|printf|scanf|sqrt|pow|strlen|malloc)'|cannot find symbol.*(Scanner|BufferedReader|InputStreamReader|Arrays|ArrayList)/i.test(
      msg
    )
  ) {
    let headerHint = '';
    if (/(cout|cin|endl)/.test(msg)) headerHint = '#include <iostream>';
    else if (/(printf|scanf|puts|fgets)/.test(msg)) headerHint = '#include <stdio.h>';
    else if (/(sqrt|pow|fabs|sin|cos)/.test(msg)) headerHint = language === 'cpp' ? '#include <cmath>' : '#include <math.h>';
    else if (/(strlen|strcpy|strcmp)/.test(msg)) headerHint = language === 'cpp' ? '#include <cstring>' : '#include <string.h>';
    else if (/(malloc|calloc|free)/.test(msg)) headerHint = '#include <stdlib.h>';
    else if (/Scanner/.test(msg)) headerHint = 'import java.util.Scanner;';
    else if (/(BufferedReader|InputStreamReader)/.test(msg)) headerHint = 'import java.io.*;';
    else if (/(Arrays|ArrayList)/.test(msg)) headerHint = 'import java.util.*;';

    return {
      id: makeId('include', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You used a built-in function or class without including its header or import at the top of your file.`,
      howToFix: headerHint
        ? `Add \`${headerHint}\` at the top of your program.`
        : `Add the missing #include or import statement at the top of your file.`,
      correctedLine: headerHint || undefined,
      rawMessage: raw.raw,
    };
  }

  // 14. Undeclared variable OR misspelled function name
  const undefMatch =
    /use of undeclared identifier '([^']+)'|call to undeclared function '([^']+)'|NameError: name '([^']+)' is not defined|ReferenceError: ([^\s]+) is not defined|cannot find symbol[\s\S]*?(?:variable|method|class)\s+([A-Za-z_$]\w*)/i.exec(
      msg
    );
  if (undefMatch) {
    const sym = undefMatch[1] || undefMatch[2] || undefMatch[3] || undefMatch[4] || undefMatch[5] || '';
    const suggestion = sym ? suggestClosestFunction(sym, language) : null;
    if (suggestion) {
      const fixedLine = codeLine.replace(new RegExp(`\\b${sym}\\b`), suggestion);
      return {
        id: makeId('typo', lineNum, col, index),
        severity: 'error',
        line: lineNum,
        column: col,
        codeLine,
        whatWentWrong: `'${sym}' is misspelled — the compiler doesn't recognize it. Did you mean '${suggestion}'?`,
        howToFix: `Change '${sym}' to '${suggestion}'.`,
        correctedLine: fixedLine,
        safeFix:
          fixedLine !== codeLine
            ? {
                line: lineNum,
                replacementLine: fixedLine,
                description: `Rename '${sym}' to '${suggestion}'`,
              }
            : undefined,
        rawMessage: raw.raw,
      };
    }

    return {
      id: makeId('undecl', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `'${sym}' has not been declared yet (or its spelling/capitalization does not match where you declared it).`,
      howToFix:
        language === 'python' || language === 'javascript' || language === 'lua'
          ? `Assign a value to '${sym}' before using it, or check its spelling.`
          : `Declare '${sym}' with a type (like \`int ${sym} = 0;\`) before line ${lineNum}, or check its spelling.`,
      rawMessage: raw.raw,
    };
  }

  // 15. Wrong data type / incompatible types
  if (
    /incompatible types|cannot convert|invalid conversion|TypeError|incompatible pointer|passing '.*' to parameter of incompatible type/i.test(
      msg
    )
  ) {
    return {
      id: makeId('type', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `Two different data types were mixed together (for example, putting text into an integer variable, or passing the wrong type to a function).`,
      howToFix: `Make sure the value on line ${lineNum} matches the variable's declared type, or convert it explicitly.`,
      rawMessage: raw.raw,
    };
  }

  // 16. Missing return statement
  if (/non-void function does not return a value|missing return statement|control reaches end of non-void/i.test(msg)) {
    return {
      id: makeId('ret', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `This function promised to return a value, but one path reaches the closing '}' without a 'return' statement.`,
      howToFix: `Add a \`return ...;\` statement (such as \`return 0;\`) before the closing '}'.`,
      rawMessage: raw.raw,
    };
  }

  // 17. Uninitialized variable
  if (/is uninitialized when used|might not have been initialized|used uninitialized/i.test(msg)) {
    return {
      id: makeId('uninit', lineNum, col, index),
      severity: raw.severity,
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `A variable is being read before you gave it a starting value. It could hold random garbage.`,
      howToFix: `Give the variable an initial value when you declare it, such as \`int sum = 0;\`.`,
      rawMessage: raw.raw,
    };
  }

  // 18. Unused variable warning
  if (/unused variable '([^']+)'/i.test(msg)) {
    const m = /unused variable '([^']+)'/i.exec(msg);
    const v = m ? m[1] : 'this variable';
    return {
      id: makeId('unused', lineNum, col, index),
      severity: 'warning',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `You declared '${v}' but never used it anywhere in your program.`,
      howToFix: `Remove '${v}' if you don't need it, or use it in your calculation.`,
      rawMessage: raw.raw,
    };
  }

  // 19. Runtime: Infinite loop / timeout
  if (/time limit|timed out|infinite loop|stopped by user/i.test(lower)) {
    const stoppedByUser = /stopped by user/i.test(lower);
    return {
      id: makeId('timeout', lineNum, col, index),
      severity: 'runtime',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: stoppedByUser
        ? `You stopped the program while it was still running.`
        : `Your program ran longer than the time limit and was stopped automatically. This usually means an infinite loop.`,
      howToFix: `Check your while/for loop conditions and make sure the loop counter moves toward the stop condition every step.`,
      rawMessage: raw.raw,
    };
  }

  // 20. Runtime: Division by zero
  if (/division by zero|ZeroDivisionError|ArithmeticException: \/ by zero|integer divide by zero/i.test(msg)) {
    return {
      id: makeId('div0', lineNum, col, index),
      severity: 'runtime',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: `Your program tried to divide a number by 0, which is mathematically undefined.`,
      howToFix: `Check that the denominator is not 0 before dividing (for example: \`if (b != 0)\`).`,
      rawMessage: raw.raw,
    };
  }

  // 21. Runtime: Segmentation fault / WASM memory out of bounds / NullPointerException
  if (/memory access out of bounds|segmentation fault|unreachable|NullPointerException|stack overflow|Maximum call stack|RecursionError/i.test(msg)) {
    const isStack = /stack overflow|Maximum call stack|RecursionError/i.test(msg);
    const isNull = /NullPointerException/i.test(msg);
    return {
      id: makeId('mem', lineNum, col, index),
      severity: 'runtime',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: isStack
        ? `A recursive function kept calling itself without stopping and ran out of stack memory.`
        : isNull
        ? `Your code tried to use an object variable that is null (empty).`
        : `Memory access error (like a segmentation fault). Your code read or wrote outside valid memory — often from a bad pointer, missing '&' in scanf, or an array index out of bounds.`,
      howToFix: isStack
        ? `Check your recursion base case so it eventually returns instead of calling itself forever.`
        : isNull
        ? `Initialize the object with \`new ...\` or check \`if (obj != null)\` before calling a method on it.`
        : `Verify your array bounds, pointer addresses, and scanf '&' arguments.`,
      rawMessage: raw.raw,
    };
  }

  // 22. SQL syntax error
  if (language === 'sql' && /syntax error|no such table|no such column/i.test(lower)) {
    return {
      id: makeId('sql', lineNum, col, index),
      severity: 'error',
      line: lineNum,
      column: col,
      codeLine,
      whatWentWrong: /no such table/i.test(lower)
        ? `The table name you queried does not exist yet.`
        : /no such column/i.test(lower)
        ? `A column name in your query does not match the columns in the table.`
        : `There is a SQL syntax mistake near line ${lineNum}.`,
      howToFix: /no such table/i.test(lower)
        ? `Check the table name spelling or run CREATE TABLE before SELECT/INSERT.`
        : `Double-check commas, quotes, keywords (SELECT, FROM, WHERE), and semicolons.`,
      rawMessage: raw.raw,
    };
  }

  // Fallback friendly translation
  return {
    id: makeId('gen', lineNum, col, index),
    severity: raw.severity,
    line: lineNum,
    column: col,
    codeLine,
    whatWentWrong: cleanRawMessage(msg),
    howToFix: `Review line ${lineNum} carefully and compare it with the technical details below.`,
    rawMessage: raw.raw,
  };
}

function cleanRawMessage(msg: string): string {
  return msg
    .replace(/^(?:error|warning):\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compareExpectedOutput(actualRaw: string, expectedRaw: string): OutputComparison {
  const norm = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trimEnd());

  const expectedLines = norm(expectedRaw.trimEnd());
  const actualLines = norm(actualRaw.trimEnd());
  const maxLen = Math.max(expectedLines.length, actualLines.length);

  const lines: OutputDiffLine[] = [];
  let allMatch = true;
  for (let i = 0; i < maxLen; i++) {
    const exp = expectedLines[i] ?? '';
    const act = actualLines[i] ?? '';
    const matches = exp === act;
    if (!matches) allMatch = false;
    lines.push({
      lineNumber: i + 1,
      expected: exp,
      actual: act,
      matches,
    });
  }

  return {
    matches: allMatch,
    expectedRaw,
    actualRaw,
    lines,
  };
}

/**
 * Applies a single safe fix patch to source code cleanly.
 */
export function applySafeFixToCode(code: string, line: number, replacementLine: string): string {
  const lines = code.split('\n');
  if (line < 1 || line > lines.length) return code;
  lines[line - 1] = replacementLine;
  return lines.join('\n');
}

/**
 * Builds the complete Error Coach report from static + compiler + runtime results.
 */
export function buildCoachReport(params: {
  studentName: string;
  language: LanguageId;
  code: string;
  expectedOutput: string;
  strictMode: boolean;
  compileOnly: boolean;
  result: ExecutionResult;
}): CoachReport {
  const name = params.studentName.trim() || 'Uday Guru';
  const { language, code, expectedOutput, strictMode, compileOnly, result } = params;

  // Deduplicate diagnostics by (line, severity, normalized message) and sort top-to-bottom
  const seen = new Set<string>();
  const uniqueRaw: RawDiagnostic[] = [];
  for (const d of result.rawDiagnostics) {
    const key = `${d.severity}:${d.line}:${d.message.slice(0, 48)}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueRaw.push(d);
    }
  }
  uniqueRaw.sort((a, b) => a.line - b.line || a.column - b.column);

  const items: DiagnosticItem[] = uniqueRaw.map((r, idx) =>
    translateDiagnostic(r, code, language, idx)
  );

  const errors = items.filter((d) => d.severity === 'error');
  const warnings = items.filter((d) => d.severity === 'warning');

  // 1. Blocked by compile errors (or warnings in strict mode)
  if (!result.compiled || errors.length > 0 || (strictMode && warnings.length > 0)) {
    const blocking = strictMode ? [...errors, ...warnings] : errors;
    const likelyLang = detectLikelyLanguageMismatch(code, language);
    const mismatchTip = likelyLang
      ? ` Notice: this code looks like ${LANGUAGE_LABELS[likelyLang]}, while the language selector at the top is set to ${LANGUAGE_LABELS[language]}. Switch the language selector to ${LANGUAGE_LABELS[likelyLang]}!`
      : '';
    return {
      outcome: 'compile-blocked',
      studentName: name,
      headline: `${name}, you should correct it like this:`,
      subline:
        (blocking.length > 1
          ? 'Errors are listed top to bottom. Fixing the first one often makes later errors disappear.'
          : 'Fix this mistake below, then click Run again — your program will not run until it is fixed.') +
        mismatchTip,
      diagnostics: [...errors, ...warnings],
      suggestedLanguage: likelyLang ?? undefined,
    };
  }

  // 2. Waiting for interactive stdin
  if (result.waitingForInput) {
    return {
      outcome: 'waiting-input',
      studentName: name,
      headline: `${name}, your program is waiting for input.`,
      subline: 'Type your input directly in the Console below and press Enter, or fill the Input (stdin) box and click Run.',
      diagnostics: warnings,
    };
  }

  // 2.5 Internal worker / runner error (never blame user code line 1)
  if (result.internalError) {
    return {
      outcome: 'runtime-error',
      studentName: name,
      headline: `${name}, the compiler runner hit an internal error:`,
      subline:
        result.stderr ||
        'Your code may be completely fine — the background runtime worker failed to load or crashed. Refresh the page and try again.',
      diagnostics: warnings,
    };
  }

  // 2.6 Execution manually stopped by user
  if (result.aborted) {
    return {
      outcome: 'warnings-only',
      studentName: name,
      headline: `${name}, execution was stopped.`,
      subline: 'You stopped the program before it finished. Click Run whenever you are ready to try again.',
      diagnostics: warnings,
    };
  }

  // 3. Runtime error / timeout
  if (result.runtimeError || (result.ran && result.exitCode !== 0)) {
    const rtRaw: RawDiagnostic = result.runtimeError ?? {
      severity: 'runtime',
      line: 1,
      column: 1,
      message: result.stderr || `Program exited with non-zero code ${result.exitCode}`,
      raw: result.stderr || `Exit code ${result.exitCode}`,
    };
    const rtItem = translateDiagnostic(rtRaw, code, language, 0);
    return {
      outcome: 'runtime-error',
      studentName: name,
      headline: `${name}, you should correct it like this:`,
      subline: 'Your program compiled, but stopped with a runtime error while executing.',
      diagnostics: [rtItem, ...warnings],
    };
  }

  // 4. Compile-only check (F9) succeeded
  if (compileOnly && !result.ran) {
    if (warnings.length > 0) {
      return {
        outcome: 'warnings-only',
        studentName: name,
        headline: `Nice work ${name}! It compiles cleanly. Let's make it even better:`,
        subline: 'No errors found — press F10 or Run to execute your program.',
        diagnostics: warnings,
      };
    }
    return {
      outcome: 'compiled-ok',
      studentName: name,
      headline: `No errors found, ${name}!`,
      subline: 'Your code compiled with zero errors and zero warnings. Press Run (F10) to execute it.',
      diagnostics: [],
    };
  }

  // 5. Expected Output Comparison (if user filled Expected Output)
  const trimmedExpected = expectedOutput.trim();
  if (trimmedExpected.length > 0) {
    const comparison = compareExpectedOutput(result.stdout, expectedOutput);
    if (!comparison.matches) {
      return {
        outcome: 'output-mismatch',
        studentName: name,
        headline: `${name}, your output is different here:`,
        subline: 'Your code ran without errors, but the printed output does not match your Expected Output yet.',
        diagnostics: warnings,
        comparison,
      };
    }
    if (warnings.length > 0) {
      return {
        outcome: 'warnings-only',
        studentName: name,
        headline: `Nice work ${name}! It runs. Let's make it even better:`,
        subline: 'Your output matches Expected Output! Review these small improvement tips.',
        diagnostics: warnings,
        comparison,
      };
    }
    const lineIdx = Math.abs(code.length) % ENCOURAGING_LINES.length;
    return {
      outcome: 'success',
      studentName: name,
      headline: `Super ${name}! You did the program correctly 🎉`,
      subline: `Your output matches Expected Output exactly! ${ENCOURAGING_LINES[lineIdx]}`,
      diagnostics: [],
      comparison,
    };
  }

  // 6. Warnings only (runs normally)
  if (warnings.length > 0) {
    return {
      outcome: 'warnings-only',
      studentName: name,
      headline: `Nice work ${name}! It runs. Let's make it even better:`,
      subline: 'Your program ran without errors. These tips will make your code cleaner and safer.',
      diagnostics: warnings,
    };
  }

  // 7. Clean success (no errors, no warnings, normal exit)
  const lineIdx = Math.abs(code.length) % ENCOURAGING_LINES.length;
  return {
    outcome: 'success',
    studentName: name,
    headline: `Super ${name}! You did the program correctly 🎉`,
    subline: `${ENCOURAGING_LINES[lineIdx]} (Tip: Fill "Expected Output" to verify your logic too.)`,
    diagnostics: [],
  };
}

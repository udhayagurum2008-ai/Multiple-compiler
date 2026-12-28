import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySafeFixToCode,
  buildCoachReport,
  compareExpectedOutput,
  detectLikelyLanguageMismatch,
  runStaticBeginnerChecks,
  translateDiagnostic,
} from './errorCoach';

test('detects scanf without & in C and provides a safe autofix', () => {
  const code = `#include <stdio.h>\nint main() {\n    int n;\n    scanf("%d", n);\n    return 0;\n}`;
  const raw = runStaticBeginnerChecks(code, 'c', 'main.c', 'gcc');
  assert.equal(raw.length, 1);
  assert.match(raw[0].message, /SCANF_MISSING_AMP:n/);
  assert.equal(raw[0].column, 17);

  const item = translateDiagnostic(raw[0], code, 'c', 0);
  assert.equal(item.severity, 'error');
  assert.ok(item.safeFix, 'Expected a safe fix for scanf without &');
  const fixed = applySafeFixToCode(code, item.safeFix!.line, item.safeFix!.replacementLine);
  assert.ok(fixed.includes('scanf("%d", &n);'));
});

test('translates real Clang -Wformat scanf missing & with exact column autofix', () => {
  const code = `#include <stdio.h>\nint main() {\n    int a, b;\n    scanf("%d %d", &a, b);\n    return 0;\n}`;
  const item = translateDiagnostic(
    {
      severity: 'error',
      line: 4,
      column: 24,
      message: "format specifies type 'int *' but the argument has type 'int' [-Wformat]",
      raw: "main.c:4:24: warning: format specifies type 'int *' but the argument has type 'int' [-Wformat]",
    },
    code,
    'c',
    0
  );
  assert.equal(item.severity, 'error');
  assert.match(item.whatWentWrong, /'b'/);
  assert.ok(item.safeFix);
  const fixed = applySafeFixToCode(code, item.safeFix!.line, item.safeFix!.replacementLine);
  assert.ok(fixed.includes('scanf("%d %d", &a, &b);'));
});

test('produces ZERO false positives on valid C pointers, scansets, and Java final String[] args', () => {
  const validC = `#include <stdio.h>
void readIntoPtr(int *p) {
    scanf("%d", p);
}
int main() {
    char line[100];
    int x = 0;
    scanf("%[^\\n]", line);
    scanf("%*d %d", &x);
    readIntoPtr(&x);
    return 0;
}`;
  assert.equal(runStaticBeginnerChecks(validC, 'c', 'main.c', 'gcc').length, 0);

  const validJava = `public class Demo {
    public static void main(final String[] args) {
        System.out.println("ok");
    }
}`;
  assert.equal(runStaticBeginnerChecks(validJava, 'java', 'Main.java').length, 0);
});

test('detects language mismatch when C++/C/Java/Python code is pasted into JavaScript tab', () => {
  assert.equal(
    detectLikelyLanguageMismatch('#include <iostream>\nusing namespace std;\nint main(){return 0;}', 'javascript'),
    'cpp'
  );
  assert.equal(
    detectLikelyLanguageMismatch('#include <stdio.h>\nint main(){printf("hi");return 0;}', 'javascript'),
    'c'
  );
  assert.equal(
    detectLikelyLanguageMismatch('public class A { public static void main(String[] args) {} }', 'javascript'),
    'java'
  );
  assert.equal(
    detectLikelyLanguageMismatch('def greet(name):\n    print(name)\ngreet("hi")', 'javascript'),
    'python'
  );
  assert.equal(detectLikelyLanguageMismatch('const x = 1; console.log(x);', 'javascript'), null);
});

test('detects format specifier mismatch (%d vs float) and offers safe fix', () => {
  const code = `#include <stdio.h>\nint main() {\n    float x = 3.14;\n    scanf("%d", &x);\n    return 0;\n}`;
  const raw = runStaticBeginnerChecks(code, 'c', 'main.c', 'gcc');
  const mismatch = raw.find((d) => d.message.startsWith('FORMAT_MISMATCH'));
  assert.ok(mismatch);
  const item = translateDiagnostic(mismatch!, code, 'c', 0);
  assert.ok(item.safeFix?.replacementLine.includes('%f'));
});

test('detects = instead of == inside if() as a warning with safe fix', () => {
  const code = `#include <stdio.h>\nint main() {\n    int a = 5;\n    if (a = 10) printf("hi");\n    return 0;\n}`;
  const raw = runStaticBeginnerChecks(code, 'c', 'main.c', 'gcc');
  const warn = raw.find((d) => d.message.startsWith('ASSIGN_IN_CONDITION'));
  assert.ok(warn);
  assert.equal(warn!.severity, 'warning');
  const item = translateDiagnostic(warn!, code, 'c', 0);
  assert.ok(item.safeFix?.replacementLine.includes('if (a == 10)'));
});

test('detects static array index out of range in C', () => {
  const code = `#include <stdio.h>\nint main() {\n    int arr[5];\n    arr[5] = 42;\n    return 0;\n}`;
  const raw = runStaticBeginnerChecks(code, 'c', 'main.c', 'gcc');
  const oob = raw.find((d) => d.message.startsWith('ARRAY_OOB:arr:5:5'));
  assert.ok(oob);
  const item = translateDiagnostic(oob!, code, 'c', 0);
  assert.match(item.whatWentWrong, /0 to 4/);
});

test('translates missing semicolon and produces safe autofix', () => {
  const code = `#include <stdio.h>\nint main() {\n    printf("hello")\n    return 0;\n}`;
  const item = translateDiagnostic(
    { severity: 'error', line: 3, column: 20, message: "expected ';' after expression", raw: "error: expected ';'" },
    code,
    'c',
    0
  );
  assert.equal(item.line, 3);
  assert.ok(item.safeFix);
  assert.equal(item.safeFix!.replacementLine, '    printf("hello");');
});

test('translates misspelled function name using closest match', () => {
  const code = `#include <stdio.h>\nint main() {\n    pritnf("hello");\n    return 0;\n}`;
  const item = translateDiagnostic(
    {
      severity: 'error',
      line: 3,
      column: 5,
      message: "call to undeclared function 'pritnf'",
      raw: "error: call to undeclared function 'pritnf'",
    },
    code,
    'c',
    0
  );
  assert.match(item.whatWentWrong, /printf/);
  assert.equal(item.safeFix?.replacementLine, '    printf("hello");');
});

test('translates Python missing colon and indentation errors', () => {
  const pyColon = `if x > 5\n    print(x)`;
  const cItem = translateDiagnostic(
    { severity: 'error', line: 1, column: 9, message: "SyntaxError: expected ':'", raw: "SyntaxError: expected ':'" },
    pyColon,
    'python',
    0
  );
  assert.equal(cItem.safeFix?.replacementLine, 'if x > 5:');

  const pyIndent = `if True:\nprint("hi")`;
  const iItem = translateDiagnostic(
    {
      severity: 'error',
      line: 2,
      column: 1,
      message: 'IndentationError: expected an indented block',
      raw: 'IndentationError: expected an indented block',
    },
    pyIndent,
    'python',
    0
  );
  assert.equal(iItem.safeFix?.replacementLine, '    print("hi")');
});

test('buildCoachReport enforces custom student name, success banner, warnings-only, and expected output diff', () => {
  const okResult = {
    compiled: true,
    ran: true,
    exitCode: 0,
    stdout: 'Hello World\n',
    stderr: '',
    executionTimeSec: 0.01,
    rawDiagnostics: [],
  };

  const success = buildCoachReport({
    studentName: 'Uday Guru',
    language: 'python',
    code: 'print("Hello World")',
    expectedOutput: '',
    strictMode: false,
    compileOnly: false,
    result: okResult,
  });
  assert.equal(success.outcome, 'success');
  assert.equal(success.headline, 'Super Uday Guru! You did the program correctly 🎉');

  const mismatch = buildCoachReport({
    studentName: 'Aarav',
    language: 'python',
    code: 'print("Hello World")',
    expectedOutput: 'Hello India',
    strictMode: false,
    compileOnly: false,
    result: okResult,
  });
  assert.equal(mismatch.outcome, 'output-mismatch');
  assert.equal(mismatch.headline, 'Aarav, your output is different here:');
  assert.equal(mismatch.comparison?.matches, false);

  const warnResult = {
    ...okResult,
    rawDiagnostics: [
      { severity: 'warning' as const, line: 2, column: 5, message: "unused variable 'x'", raw: "warning: unused variable 'x'" },
    ],
  };
  const warnNormal = buildCoachReport({
    studentName: 'Uday Guru',
    language: 'c',
    code: 'int main() {\nint x;\nreturn 0;\n}',
    expectedOutput: '',
    strictMode: false,
    compileOnly: false,
    result: warnResult,
  });
  assert.equal(warnNormal.outcome, 'warnings-only');
  assert.equal(warnNormal.headline, "Nice work Uday Guru! It runs. Let's make it even better:");

  const warnStrict = buildCoachReport({
    studentName: 'Uday Guru',
    language: 'c',
    code: 'int main() {\nint x;\nreturn 0;\n}',
    expectedOutput: '',
    strictMode: true,
    compileOnly: false,
    result: warnResult,
  });
  assert.equal(warnStrict.outcome, 'compile-blocked');
  assert.equal(warnStrict.headline, 'Uday Guru, you should correct it like this:');
});

test('compareExpectedOutput ignores trailing whitespace differences per line', () => {
  const cmp = compareExpectedOutput('1 2 3  \n4 5 6\n', '1 2 3\n4 5 6');
  assert.equal(cmp.matches, true);
});

test('Java auto-names default main.java without warning, but tips on custom mismatched filename', () => {
  const javaCode = `public class AdderLab {\n    public static void main(String[] args) {\n        System.out.println("ok");\n    }\n}`;
  assert.equal(runStaticBeginnerChecks(javaCode, 'java', 'main.java').length, 0);
  assert.equal(runStaticBeginnerChecks(javaCode, 'java', 'Main.java').length, 0);
  const customMismatch = runStaticBeginnerChecks(javaCode, 'java', 'OtherName.java');
  assert.equal(customMismatch.length, 1);
  assert.equal(customMismatch[0].severity, 'warning');
  assert.match(customMismatch[0].message, /JAVA_CLASS_FILE_MISMATCH:AdderLab/);
});

test('buildCoachReport does not blame user code line 1 on internal worker errors or aborted runs', () => {
  const internalCrash = buildCoachReport({
    studentName: '',
    language: 'javascript',
    code: 'console.log("valid");',
    expectedOutput: '',
    strictMode: false,
    compileOnly: false,
    result: {
      compiled: true,
      ran: false,
      exitCode: 1,
      stdout: '',
      stderr: 'Runtime worker failed to load or crashed unexpectedly.',
      executionTimeSec: 0,
      rawDiagnostics: [],
      internalError: true,
    },
  });
  assert.equal(internalCrash.outcome, 'runtime-error');
  assert.equal(internalCrash.studentName, 'Uday Guru');
  assert.match(internalCrash.headline, /internal error/i);
  assert.equal(internalCrash.diagnostics.length, 0);

  const stopped = buildCoachReport({
    studentName: 'Aarav',
    language: 'javascript',
    code: 'while (true) {}',
    expectedOutput: '',
    strictMode: false,
    compileOnly: false,
    result: {
      compiled: true,
      ran: true,
      exitCode: 130,
      stdout: '',
      stderr: 'Execution stopped by user.',
      executionTimeSec: 1.2,
      rawDiagnostics: [],
      aborted: true,
    },
  });
  assert.equal(stopped.outcome, 'warnings-only');
  assert.match(stopped.headline, /execution was stopped/i);
  assert.equal(stopped.diagnostics.length, 0);

  const success = buildCoachReport({
    studentName: 'Aarav',
    language: 'javascript',
    code: 'console.log("ok");',
    expectedOutput: '',
    strictMode: false,
    compileOnly: false,
    result: {
      compiled: true,
      ran: true,
      exitCode: 0,
      stdout: 'ok\n',
      stderr: '',
      executionTimeSec: 0.01,
      rawDiagnostics: [],
    },
  });
  assert.ok(success.subline.includes('Expected Output'));
  assert.ok(!success.subline.includes('Compare Output'));
});

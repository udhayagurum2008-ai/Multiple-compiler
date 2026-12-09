import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCppMode, preprocessCppSource } from './turboPreprocessor';

test('strictly separates Dev-C++ (gcc) and Turbo C++ (turbo) modes with zero auto-switching', () => {
  // Dev-C++ mode never silently switches to Turbo C++ even when conio.h or void main() is present
  assert.equal(detectCppMode('#include <conio.h>\nvoid main() { clrscr(); }', 'gcc'), 'gcc');
  // Turbo C++ mode never silently switches to Dev-C++ even when standard int main() is used
  assert.equal(detectCppMode('#include <stdio.h>\nint main() { return 0; }', 'turbo'), 'turbo');
});

test('Dev-C++ mode compiles source verbatim and never injects Turbo C++ headers', () => {
  const src = `#include <bits/stdc++.h>\nusing namespace std;\nvoid main() {\n    cout << "Hi";\n}`;
  const res = preprocessCppSource(src, 'cpp', 'gcc');
  assert.equal(res.resolvedMode, 'gcc');
  assert.equal(res.unsupportedError, undefined);
  // Zero code rewriting in Dev-C++ mode
  assert.equal(res.transformedCode, src);
  // Dev-C++ includes bits/stdc++.h, NEVER conio.h / dos.h / iostream.h / turbo prelude
  assert.ok(res.virtualHeaders['bits/stdc++.h'].includes('#include <vector>'));
  assert.equal(res.virtualHeaders['conio.h'], undefined);
  assert.equal(res.virtualHeaders['dos.h'], undefined);
  assert.equal(res.virtualHeaders['iostream.h'], undefined);
  assert.equal(res.virtualHeaders['_codeforge_turbo_prelude.h'], undefined);
});

test('Turbo C++ mode rewrites void main() on the exact same line and never injects Dev-C++ bits/stdc++.h', () => {
  const src = `#include <iostream.h>\n#include <conio.h>\nvoid main() {\n    clrscr();\n    cout << "Hi";\n    getch();\n}`;
  const res = preprocessCppSource(src, 'cpp', 'turbo');
  assert.equal(res.resolvedMode, 'turbo');
  assert.equal(res.unsupportedError, undefined);
  const origLines = src.split('\n');
  const transLines = res.transformedCode.split('\n');
  assert.equal(transLines.length, origLines.length);
  assert.equal(transLines[0], '#include "iostream.h"');
  assert.equal(transLines[1], '#include "conio.h"');
  assert.equal(transLines[2], 'int main() {');
  assert.ok(res.virtualHeaders['conio.h'].includes('void clrscr'));
  assert.ok(res.virtualHeaders['iostream.h'].includes('using namespace std;'));
  // Strictly isolated: Turbo C++ does NOT inject Dev-C++'s bits/stdc++.h
  assert.equal(res.virtualHeaders['bits/stdc++.h'], undefined);
});

test('rejects graphics.h and DOS interrupts with a friendly unsupported diagnostic', () => {
  const gfx = `#include <graphics.h>\nvoid main() {\n    int gd = 0, gm;\n    initgraph(&gd, &gm, "");\n}`;
  const res = preprocessCppSource(gfx, 'c', 'turbo');
  assert.ok(res.unsupportedError);
  assert.equal(res.unsupportedError!.line, 1);
  assert.match(res.unsupportedError!.message, /UNSUPPORTED_DOS:graphics\.h/);
});

import type { ExecutionRequest, LanguagePlugin, RunningHandle } from '../../types/ide';
import ClangWorker from '../../workers/clangWorker?worker&inline';
import { preprocessCppSource } from '../cpp/turboPreprocessor';
import { runManagedWorker } from '../workerRunner';

function executeCOrCpp(language: 'c' | 'cpp', req: ExecutionRequest): RunningHandle {
  const prep = preprocessCppSource(req.code, language, req.cppMode);

  // Block immediately on unsupported 16-bit DOS graphics/interrupts (graphics.h, bios.h, int86)
  if (prep.unsupportedError) {
    return {
      promise: Promise.resolve({
        compiled: false,
        ran: false,
        exitCode: 1,
        stdout: '',
        stderr: prep.unsupportedError.raw,
        executionTimeSec: 0,
        rawDiagnostics: [prep.unsupportedError],
        resolvedCppMode: prep.resolvedMode,
      }),
      stop: () => {},
    };
  }

  // Strip comments before checking if the program reads from stdin
  const codeWithoutComments = req.code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const expectsStdin = /\b(scanf|cscanf|fgets|gets|getchar|getc|fgetc|cin\s*>>|cin\.get|getline)\b/.test(
    codeWithoutComments
  );

  // Let real Clang/LLVM validate syntax, types, scopes, format specifiers, and array bounds
  // so valid C/C++ programs are NEVER falsely blocked by brittle regexes.
  return runManagedWorker({
    createWorker: () => new ClangWorker(),
    poolKey: 'clang',
    payload: {
      language,
      code: prep.transformedCode,
      stdin: req.stdin,
      compileOnly: req.compileOnly,
      resolvedMode: prep.resolvedMode,
      virtualHeaders: prep.virtualHeaders,
      strictMode: req.strictMode,
      expectsStdin,
      origin: window.location.origin,
    },
    req,
    preDiagnostics: [],
    compileWarmupGraceSec: 45,
  });
}

export const cPlugin: LanguagePlugin = {
  id: 'c',
  name: 'C (C17)',
  shortName: 'C',
  extension: '.c',
  packId: 'clang',
  supportsCppModes: true,
  defaultFileName: 'main.c',
  defaultCode: `#include <stdio.h>

int main() {
    printf("Hello, Engineering World!\\n");
    return 0;
}
`,
  run: (req) => executeCOrCpp('c', req),
};

export const cppPlugin: LanguagePlugin = {
  id: 'cpp',
  name: 'C++ (C++17)',
  shortName: 'C++',
  extension: '.cpp',
  packId: 'clang',
  supportsCppModes: true,
  defaultFileName: 'main.cpp',
  defaultCode: `#include <bits/stdc++.h>
using namespace std;

int main() {
    cout << "Hello from C++17!" << endl;
    return 0;
}
`,
  run: (req) => executeCOrCpp('cpp', req),
};

import type { PackDefinition, PackId } from '../types/ide';
export { PACK_CACHE_NAME } from './packStore';

export const PACK_CATALOG: PackDefinition[] = [
  {
    id: 'js-builtin',
    name: 'JavaScript Engine',
    subtitle: 'Sandboxed Web Worker runtime (built into app shell)',
    languages: ['javascript'],
    builtin: true,
    totalBytes: 0,
    files: [],
  },
  {
    id: 'clang',
    name: 'C & C++ Compiler Pack',
    subtitle: 'Clang/LLVM 22 + LLD + WASI sysroot (C17, C++17, Dev-C++ & Turbo C modes)',
    languages: ['c', 'cpp'],
    totalBytes: 253926 + 22694336 + 37626 + 5458 + 787 + 4315397,
    files: [
      { url: '/packs/clang/bundle.js', bytes: 253926, contentType: 'application/javascript' },
      {
        url: '/packs/clang/llvm.core.wasm',
        bytes: 22694336,
        contentType: 'application/wasm',
        gzipped: true,
        parts: [
          { url: '/packs/clang/llvm.core.p0.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm.core.p1.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm.core.p2.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm.core.p3.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm.core.p4.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm.core.p5.bin', bytes: 1722816 },
        ],
      },
      { url: '/packs/clang/llvm.core2.wasm', bytes: 37626, contentType: 'application/wasm' },
      { url: '/packs/clang/llvm.core3.wasm', bytes: 5458, contentType: 'application/wasm' },
      { url: '/packs/clang/llvm.core4.wasm', bytes: 787, contentType: 'application/wasm' },
      {
        url: '/packs/clang/llvm-resources.tar',
        bytes: 4315397,
        contentType: 'application/octet-stream',
        gzipped: true,
        parts: [
          { url: '/packs/clang/llvm-resources.p0.bin', bytes: 4194304 },
          { url: '/packs/clang/llvm-resources.p1.bin', bytes: 121093 },
        ],
      },
    ],
  },
  {
    id: 'python',
    name: 'Python 3 Pack',
    subtitle: 'CPython 3.14 via Pyodide WebAssembly + full Python standard library',
    languages: ['python'],
    totalBytes: 17758 + 1250259 + 3600730 + 2545550 + 119077,
    files: [
      { url: '/packs/python/pyodide.mjs', bytes: 17758, contentType: 'application/javascript' },
      { url: '/packs/python/pyodide.asm.mjs', bytes: 1250259, contentType: 'application/javascript' },
      {
        url: '/packs/python/pyodide.asm.wasm',
        bytes: 3600730,
        contentType: 'application/wasm',
        gzipped: true,
        parts: [{ url: '/packs/python/pyodide.asm.p0.bin', bytes: 3600730 }],
      },
      { url: '/packs/python/python_stdlib.zip', bytes: 2545550, contentType: 'application/zip' },
      { url: '/packs/python/pyodide-lock.json', bytes: 119077, contentType: 'application/json' },
    ],
  },
  {
    id: 'python-numpy',
    name: 'Python NumPy Add-on',
    subtitle: 'Optional scientific array & linear algebra pack for Python 3',
    languages: ['python'],
    optional: true,
    requires: ['python'],
    totalBytes: 2960568,
    files: [
      {
        url: '/packs/python/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
        bytes: 2960568,
        contentType: 'application/octet-stream',
      },
    ],
  },
  {
    id: 'python-matplotlib',
    name: 'Python Matplotlib Add-on',
    subtitle: 'Optional engineering plotting pack — renders charts in the Plots tab',
    languages: ['python'],
    optional: true,
    requires: ['python', 'python-numpy'],
    totalBytes:
      118874 + 8321 + 1152647 + 36616 + 6982033 + 95852 + 1037806 + 122781 + 229892 + 510489 + 11050,
    files: [
      {
        url: '/packs/python/matplotlib-3.10.8-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
        bytes: 6982033,
        contentType: 'application/octet-stream',
        parts: [
          { url: '/packs/python/matplotlib.p0.bin', bytes: 4194304 },
          { url: '/packs/python/matplotlib.p1.bin', bytes: 2787729 },
        ],
      },
      {
        url: '/packs/python/fonttools-4.62.1-py3-none-any.whl',
        bytes: 1152647,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/pillow-12.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
        bytes: 1037806,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/pytz-2026.1.post1-py2.py3-none-any.whl',
        bytes: 510489,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/python_dateutil-2.9.0.post0-py2.py3-none-any.whl',
        bytes: 229892,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/pyparsing-3.3.2-py3-none-any.whl',
        bytes: 122781,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/contourpy-1.3.3-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
        bytes: 118874,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/packaging-26.1-py3-none-any.whl',
        bytes: 95852,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/kiwisolver-1.5.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl',
        bytes: 36616,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/six-1.17.0-py2.py3-none-any.whl',
        bytes: 11050,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/python/cycler-0.12.1-py3-none-any.whl',
        bytes: 8321,
        contentType: 'application/octet-stream',
      },
    ],
  },
  {
    id: 'java',
    name: 'Java Compiler & Runtime Pack',
    subtitle: 'OpenJDK javac + TeaVM WebAssembly compiler and runner',
    languages: ['java'],
    totalBytes: 2332 + 221666 + 1869559 + 40499 + 16781 + 2367751 + 23798,
    files: [
      { url: '/packs/java/java-wasm.iife.js', bytes: 2332, contentType: 'application/javascript' },
      { url: '/packs/java/worker-java.js', bytes: 23798, contentType: 'application/javascript' },
      {
        url: '/packs/java/teavm/compiler.wasm',
        bytes: 1869559,
        contentType: 'application/wasm',
        gzipped: true,
        parts: [{ url: '/packs/java/teavm/compiler.p0.bin', bytes: 1869559 }],
      },
      {
        url: '/packs/java/teavm/runtime-classlib-teavm.bin',
        bytes: 2367751,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/java/teavm/compile-classlib-teavm.bin',
        bytes: 221666,
        contentType: 'application/octet-stream',
      },
      {
        url: '/packs/java/teavm/compiler.wasm-deobfuscator.wasm',
        bytes: 40499,
        contentType: 'application/wasm',
      },
      {
        url: '/packs/java/teavm/compiler.wasm-runtime.js',
        bytes: 16781,
        contentType: 'application/javascript',
      },
    ],
  },
  {
    id: 'sql',
    name: 'SQL (SQLite) Pack',
    subtitle: 'Real SQLite database engine compiled to WebAssembly',
    languages: ['sql'],
    totalBytes: 63692 + 688280,
    files: [
      { url: '/packs/sql/sql-wasm.js', bytes: 63692, contentType: 'application/javascript' },
      { url: '/packs/sql/sql-wasm.wasm', bytes: 688280, contentType: 'application/wasm' },
    ],
  },
  {
    id: 'lua',
    name: 'Lua 5.4 Pack',
    subtitle: 'Real Lua 5.4 VM compiled to WebAssembly via Wasmoon',
    languages: ['lua'],
    totalBytes: 151652 + 271581,
    files: [
      { url: '/packs/lua/index.js', bytes: 151652, contentType: 'application/javascript' },
      { url: '/packs/lua/glue.wasm', bytes: 271581, contentType: 'application/wasm' },
    ],
  },
];

export function getPackDefinition(packId: PackId): PackDefinition {
  const def = PACK_CATALOG.find((p) => p.id === packId);
  if (!def) {
    throw new Error(`Unknown pack: ${packId}`);
  }
  return def;
}

export function formatBytes(bytes: number, zeroLabel = '0 B'): string {
  if (bytes <= 0) return zeroLabel;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

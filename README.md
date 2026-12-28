# CodeForge Offline IDE

Offline-first multi-language IDE for engineering students powered by **WebAssembly compilers** running completely inside the browser — no cloud backend required.

## Supported Languages & Runtimes
- **JavaScript (ES2022)** — built-in sandboxed Web Worker runtime
- **C (C17) & C++ (C++17)** — Clang/LLVM 22 + LLD + WASI sysroot (with separated **Dev-C++** and **Turbo C++** modes)
- **Python 3** — CPython 3.14 via Pyodide WebAssembly (+ optional **NumPy** and **Matplotlib** offline packs)
- **Java** — OpenJDK `javac` + TeaVM WebAssembly
- **SQL (SQLite)** — SQLite compiled to WebAssembly (`sql.js`)
- **Lua 5.4** — Wasmoon WebAssembly VM

## Key Features
- **Error Coach** with plain-English explanations, line highlights, safe one-click autofixes, language-mismatch detection, and Expected Output comparison
- **Per-tab workspaces** preserving code, `stdin`, expected output, console output, plots, and Error Coach diagnostics independently across tabs
- **Offline Packs Manager** storing compiler assets locally in Cache Storage / IndexedDB (with in-memory fallback)
- **Engineering Lab Samples** searchable catalog across all 7 languages
- **On-screen Programmer Keyboard** for mobile/tablet coding
- **Installable PWA** with Dark & Light themes (plus configurable Console Terminal theme) and Copy Output support
- **Keyboard shortcuts**: `F9` Compile, `F10` / `Ctrl+Enter` Run, `F11` Compile & Run, `Ctrl+S` Save locally, `Ctrl+F` Find & Replace

## Local Development

```bash
npm ci
npm run dev
```

## Verification & Build

```bash
npm run check   # runs type-check, unit tests, and production PWA build
```

Individual commands:
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm test` — Run all unit and pack manifest tests (`node:test` via `tsx`)
- `npm run build` — Build production bundle + service worker into `dist/`
- `npm run preview` — Preview the production build locally

> Tip: Set `VITE_DEV_PWA=true npm run dev` only if you explicitly want to test the Workbox service worker during development.

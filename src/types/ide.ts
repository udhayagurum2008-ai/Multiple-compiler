export type LanguageId = 'c' | 'cpp' | 'python' | 'java' | 'javascript' | 'sql' | 'lua';

export type CppCompatibilityMode = 'gcc' | 'turbo';
export type ResolvedCppMode = 'gcc' | 'turbo';

export type PackId =
  | 'js-builtin'
  | 'clang'
  | 'python'
  | 'python-numpy'
  | 'python-matplotlib'
  | 'java'
  | 'sql'
  | 'lua';

export type PackDownloadState = 'not-downloaded' | 'downloading' | 'ready' | 'error';

export interface PackFilePart {
  url: string;
  bytes: number;
}

export interface PackFileEntry {
  url: string;
  bytes: number;
  contentType: string;
  parts?: PackFilePart[];
  gzipped?: boolean;
}

export interface PackDefinition {
  id: PackId;
  name: string;
  subtitle: string;
  languages: LanguageId[];
  optional?: boolean;
  requires?: PackId[];
  builtin?: boolean;
  totalBytes: number;
  files: PackFileEntry[];
}

export interface PackRuntimeStatus {
  packId: PackId;
  state: PackDownloadState;
  bytesLoaded: number;
  totalBytes: number;
  installedAt?: number;
  errorMessage?: string;
}

export interface IDESettings {
  studentName: string;
  fontSize: number;
  theme: 'dark' | 'light';
  terminalTheme: 'dark' | 'follow';
  tabSize: number;
  timeLimitSec: number;
  strictMode: boolean;
  cppMode: CppCompatibilityMode;
}

export const DEFAULT_SETTINGS: IDESettings = {
  studentName: 'Uday Guru',
  fontSize: 14,
  theme: 'dark',
  terminalTheme: 'follow',
  tabSize: 4,
  timeLimitSec: 10,
  strictMode: false,
  cppMode: 'gcc',
};

export interface CodeTab {
  id: string;
  title: string;
  language: LanguageId;
  code: string;
  stdin: string;
  expectedOutput: string;
  updatedAt: number;
  order?: number;
}

export type DiagnosticSeverity = 'error' | 'warning' | 'runtime';

export interface SafeFixPatch {
  line: number; // 1-indexed
  replacementLine: string;
  description: string;
}

export interface DiagnosticItem {
  id: string;
  severity: DiagnosticSeverity;
  line: number; // 1-indexed
  column: number; // 1-indexed
  codeLine: string;
  whatWentWrong: string;
  howToFix: string;
  correctedLine?: string;
  safeFix?: SafeFixPatch;
  rawMessage: string;
}

export interface OutputDiffLine {
  lineNumber: number;
  expected: string;
  actual: string;
  matches: boolean;
}

export interface OutputComparison {
  matches: boolean;
  expectedRaw: string;
  actualRaw: string;
  lines: OutputDiffLine[];
}

export type CoachOutcome =
  | 'idle'
  | 'compile-blocked'
  | 'runtime-error'
  | 'output-mismatch'
  | 'warnings-only'
  | 'success'
  | 'compiled-ok'
  | 'waiting-input';

export interface CoachReport {
  outcome: CoachOutcome;
  studentName: string;
  headline: string;
  subline: string;
  diagnostics: DiagnosticItem[];
  comparison?: OutputComparison;
  suggestedLanguage?: LanguageId;
}

export interface PlotImage {
  id: string;
  dataUrl: string;
  caption?: string;
}

export interface ExecutionRequest {
  code: string;
  stdin: string;
  compileOnly: boolean;
  timeLimitSec: number;
  strictMode: boolean;
  cppMode: CppCompatibilityMode;
  fileName: string;
  installedPacks: PackId[];
  onStdout?: (chunk: string) => void;
  onStderr?: (chunk: string) => void;
  onStatus?: (message: string) => void;
  onPlot?: (plot: PlotImage) => void;
}

export interface ExecutionResult {
  compiled: boolean;
  ran: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  executionTimeSec: number;
  rawDiagnostics: RawDiagnostic[];
  runtimeError?: RawDiagnostic;
  waitingForInput?: boolean;
  resolvedCppMode?: ResolvedCppMode;
  resolvedJavaClass?: string;
  plots?: PlotImage[];
  aborted?: boolean;
  timedOut?: boolean;
  internalError?: boolean;
  showPressAnyKey?: boolean;
}

export interface TabExecutionState {
  statusMessage: string;
  liveStdout: string;
  liveStderr: string;
  plots: PlotImage[];
  lastResult: ExecutionResult | null;
  coachReport: CoachReport;
}

export interface RawDiagnostic {
  severity: DiagnosticSeverity;
  line: number;
  column: number;
  message: string;
  raw: string;
}

export interface SampleProgram {
  id: string;
  title: string;
  category:
    | 'Basics'
    | 'Input & I/O'
    | 'Arrays & Matrices'
    | 'Sorting & Searching'
    | 'Functions & Recursion'
    | 'Strings & Pointers'
    | 'Structs & OOP'
    | 'Turbo C & Input'
    | 'Scientific & Data';
  language: LanguageId;
  description: string;
  code: string;
  sampleStdin?: string;
  expectedOutput?: string;
  cppMode?: CppCompatibilityMode;
  requiresPacks?: PackId[];
}

export interface RunningHandle {
  promise: Promise<ExecutionResult>;
  stop: () => void;
}

export interface LanguagePlugin {
  id: LanguageId;
  name: string;
  shortName: string;
  extension: string;
  packId: PackId;
  supportsCppModes?: boolean;
  defaultFileName: string;
  defaultCode: string;
  run: (req: ExecutionRequest) => RunningHandle;
}

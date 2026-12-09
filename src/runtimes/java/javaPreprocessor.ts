export interface JavaPreprocessResult {
  mainClass: string;
  virtualFileName: string;
  transformedCode: string;
  strippedPackage?: string;
  hasMainMethod: boolean;
  publicClasses: Array<{ name: string; line: number }>;
}

/**
 * Inspects and normalizes Java source code for in-browser javac + TeaVM:
 * - Accepts ANY public class name and auto-names the virtual file `<ClassName>.java`.
 * - If there is no `public class`, chooses the class containing `main(...)` (or first class).
 * - Comments out `package ...;` lines IN PLACE so compiler line numbers stay 1:1.
 */
export function preprocessJavaSource(code: string): JavaPreprocessResult {
  const lines = code.split('\n');
  const publicClasses: Array<{ name: string; line: number }> = [];
  let firstClassName: string | null = null;
  let currentClassName: string | null = null;
  let classWithMain: string | null = null;
  let strippedPackage: string | undefined;

  let inBlockComment = false;

  const mainMethodRx =
    /\b(?:public\s+static|static\s+public)\s+void\s+main\s*\(\s*(?:final\s+)?(?:java\.lang\.)?String\s*(?:\[\s*\]\s*\w+|\w+\s*\[\s*\]|\.\.\.\s*\w+)\s*\)/;

  const transformedLines = lines.map((rawLine, idx) => {
    let line = rawLine;

    const trimmed = line.trim();
    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      return rawLine;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      return rawLine;
    }
    if (trimmed.startsWith('//')) {
      return rawLine;
    }

    // Ignore package declarations cleanly on the exact same line (preserves line numbers!)
    const pkgMatch = /^(\s*)package\s+([A-Za-z0-9_.]+)\s*;(.*)$/.exec(line);
    if (pkgMatch) {
      strippedPackage = pkgMatch[2];
      line = `${pkgMatch[1]}// package ${pkgMatch[2]}; (ignored in single-file mode)${pkgMatch[3]}`;
      return line;
    }

    const pubClassMatch = /\bpublic\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(line);
    if (pubClassMatch) {
      publicClasses.push({ name: pubClassMatch[1], line: idx + 1 });
      currentClassName = pubClassMatch[1];
    } else {
      const anyClassMatch = /\bclass\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(line);
      if (anyClassMatch) {
        currentClassName = anyClassMatch[1];
        if (!firstClassName) {
          firstClassName = anyClassMatch[1];
        }
      }
    }

    if (mainMethodRx.test(line) && currentClassName && !classWithMain) {
      classWithMain = currentClassName;
    }

    return line;
  });

  const mainClass =
    publicClasses.length > 0
      ? publicClasses[0].name
      : classWithMain ?? firstClassName ?? 'Main';

  const hasMainMethod = mainMethodRx.test(code);

  return {
    mainClass,
    virtualFileName: `${mainClass}.java`,
    transformedCode: transformedLines.join('\n'),
    strippedPackage,
    hasMainMethod,
    publicClasses,
  };
}

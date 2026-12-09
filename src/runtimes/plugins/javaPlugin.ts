import type { LanguagePlugin, RawDiagnostic } from '../../types/ide';
import JavaWorker from '../../workers/javaWorker?worker&inline';
import { preprocessJavaSource } from '../java/javaPreprocessor';
import { runManagedWorker } from '../workerRunner';

export const javaPlugin: LanguagePlugin = {
  id: 'java',
  name: 'Java (OpenJDK + TeaVM)',
  shortName: 'Java',
  extension: '.java',
  packId: 'java',
  defaultFileName: 'Main.java',
  defaultCode: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
    }
}
`,
  run: (req) => {
    const prep = preprocessJavaSource(req.code);

    // Optional non-blocking filename tip ONLY when student explicitly gave a custom mismatched .java filename
    const preDiagnostics: RawDiagnostic[] = [];
    if (prep.publicClasses.length > 0 && req.fileName.endsWith('.java')) {
      const pubCls = prep.publicClasses[0];
      const base = req.fileName.replace(/\.java$/, '');
      if (base !== pubCls.name && base.toLowerCase() !== 'main' && !/^Untitled/i.test(base)) {
        preDiagnostics.push({
          severity: 'warning',
          line: pubCls.line,
          column: 1,
          message: `JAVA_CLASS_FILE_MISMATCH:${pubCls.name}:${req.fileName}`,
          raw: `Public class '${pubCls.name}' does not match tab filename '${req.fileName}'. In standard javac, the file must be named '${pubCls.name}.java'.`,
        });
      }
    }

    const codeWithoutComments = req.code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '');
    const expectsStdin = /\b(Scanner|BufferedReader|System\.in)\b/.test(codeWithoutComments);

    // Let real OpenJDK javac + TeaVM compile and validate Java code without brittle regex blocking
    return runManagedWorker({
      createWorker: () => new JavaWorker(),
      poolKey: 'java',
      payload: {
        code: prep.transformedCode,
        mainClass: prep.mainClass,
        stdin: req.stdin,
        compileOnly: req.compileOnly,
        expectsStdin,
        origin: window.location.origin,
      },
      req,
      preDiagnostics,
      compileWarmupGraceSec: 30,
    });
  },
};

import type { LanguagePlugin } from '../../types/ide';
import JsWorker from '../../workers/jsWorker?worker&inline';
import { runManagedWorker } from '../workerRunner';

export const jsPlugin: LanguagePlugin = {
  id: 'javascript',
  name: 'JavaScript (ES2022)',
  shortName: 'JS',
  extension: '.js',
  packId: 'js-builtin',
  defaultFileName: 'main.js',
  defaultCode: `console.log("Hello from JavaScript!");
const nums = [10, 25, 8, 42, 17];
const sum = nums.reduce((a, b) => a + b, 0);
console.log("Numbers:", nums.join(", "));
console.log("Sum:", sum, "Max:", Math.max(...nums));
`,
  run: (req) =>
    runManagedWorker({
      createWorker: () => new JsWorker(),
      poolKey: 'js',
      payload: {
        code: req.code,
        stdin: req.stdin,
        compileOnly: req.compileOnly,
      },
      req,
    }),
};

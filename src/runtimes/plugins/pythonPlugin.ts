import type { LanguagePlugin } from '../../types/ide';
import PythonWorker from '../../workers/pythonWorker?worker&inline';
import { runManagedWorker } from '../workerRunner';

export const pythonPlugin: LanguagePlugin = {
  id: 'python',
  name: 'Python 3',
  shortName: 'Python',
  extension: '.py',
  packId: 'python',
  defaultFileName: 'main.py',
  defaultCode: `print("Hello from Python 3!")
for i in range(1, 6):
    print(f"Square of {i} = {i * i}")
`,
  run: (req) =>
    runManagedWorker({
      createWorker: () => new PythonWorker(),
      poolKey: 'python',
      payload: {
        code: req.code,
        stdin: req.stdin,
        compileOnly: req.compileOnly,
        installedPacks: req.installedPacks,
        origin: window.location.origin,
      },
      req,
      compileWarmupGraceSec: 35,
    }),
};

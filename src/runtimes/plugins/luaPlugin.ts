import type { LanguagePlugin } from '../../types/ide';
import LuaWorker from '../../workers/luaWorker?worker&inline';
import { runManagedWorker } from '../workerRunner';

export const luaPlugin: LanguagePlugin = {
  id: 'lua',
  name: 'Lua 5.4',
  shortName: 'Lua',
  extension: '.lua',
  packId: 'lua',
  defaultFileName: 'main.lua',
  defaultCode: `print("Hello from Lua 5.4!")
local sum = 0
for i = 1, 10 do
    sum = sum + i
end
print("Sum of 1..10 =", sum)
`,
  run: (req) =>
    runManagedWorker({
      createWorker: () => new LuaWorker(),
      poolKey: 'lua',
      payload: {
        code: req.code,
        stdin: req.stdin,
        compileOnly: req.compileOnly,
        origin: window.location.origin,
      },
      req,
      compileWarmupGraceSec: 10,
    }),
};

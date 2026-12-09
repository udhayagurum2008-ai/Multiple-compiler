import type { LanguageId, LanguagePlugin } from '../types/ide';
import { cPlugin, cppPlugin } from './plugins/cPlugin';
import { javaPlugin } from './plugins/javaPlugin';
import { jsPlugin } from './plugins/jsPlugin';
import { luaPlugin } from './plugins/luaPlugin';
import { pythonPlugin } from './plugins/pythonPlugin';
import { sqlPlugin } from './plugins/sqlPlugin';

/**
 * Plugin-based Language Registry.
 * Adding a new language later requires adding only ONE runtime plugin module
 * implementing LanguagePlugin and registering it here.
 */
const pluginRegistry = new Map<LanguageId, LanguagePlugin>();

export function registerLanguagePlugin(plugin: LanguagePlugin): void {
  pluginRegistry.set(plugin.id, plugin);
}

registerLanguagePlugin(cPlugin);
registerLanguagePlugin(cppPlugin);
registerLanguagePlugin(pythonPlugin);
registerLanguagePlugin(javaPlugin);
registerLanguagePlugin(jsPlugin);
registerLanguagePlugin(sqlPlugin);
registerLanguagePlugin(luaPlugin);

export function getLanguagePlugin(id: LanguageId): LanguagePlugin {
  const plugin = pluginRegistry.get(id);
  if (!plugin) {
    throw new Error(`Language plugin '${id}' is not registered.`);
  }
  return plugin;
}

export function getAllLanguagePlugins(): LanguagePlugin[] {
  return Array.from(pluginRegistry.values());
}

export function inferLanguageFromFileName(fileName: string): LanguageId | null {
  const lower = fileName.toLowerCase();
  for (const p of pluginRegistry.values()) {
    if (lower.endsWith(p.extension)) return p.id;
  }
  if (lower.endsWith('.cc') || lower.endsWith('.cxx')) return 'cpp';
  if (lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'javascript';
  return null;
}

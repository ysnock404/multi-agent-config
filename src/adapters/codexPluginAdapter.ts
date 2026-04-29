import { Plugin, pluginKey, type Entity } from '@/ontology'
import { codexConfigPath, type Location } from './paths'
import { fs, type CodexPluginShape } from './fs'

const scopeKey = (loc: Location) =>
  loc.scope.type === 'user' ? 'user' : loc.scope.projectId

const splitPluginId = (id: string): { name: string; marketplace: string } => {
  const at = id.lastIndexOf('@')
  if (at > 0 && at < id.length - 1) {
    return { name: id.slice(0, at), marketplace: id.slice(at + 1) }
  }
  return { name: id, marketplace: 'codex' }
}

const toEntity = (
  loc: Location,
  path: string,
  raw: CodexPluginShape,
): Entity<Plugin> => {
  const identity = splitPluginId(raw.name)
  const value = Plugin.parse({
    ...identity,
    state: 'installed',
    scope: loc.scope.type === 'project' ? 'project' : 'user',
    enabled: raw.enabled ?? true,
    manifestFound: true,
    description: 'Configured in Codex config.toml',
    keywords: ['codex'],
    source: { config: path },
  })

  return {
    id: `plugin:codex:${scopeKey(loc)}:${pluginKey(value)}`,
    kind: 'plugin',
    scope: loc.scope,
    path,
    value,
    origin: value,
    raw: JSON.stringify(raw),
  }
}

const toRaw = (plugin: Plugin): CodexPluginShape => ({
  name: plugin.marketplace === 'codex' ? plugin.name : pluginKey(plugin),
  enabled: plugin.enabled,
})

export const readCodexPlugins = async (
  loc: Location,
): Promise<Entity<Plugin>[]> => {
  if (loc.scope.type !== 'user') return []
  const path = codexConfigPath(loc)
  const plugins = await fs.readCodexPlugins(path)
  return plugins.map((plugin) => toEntity(loc, path, plugin))
}

export const writeCodexPlugin = async (
  loc: Location,
  _original: Entity<Plugin> | null,
  next: Plugin,
): Promise<void> => {
  if (loc.scope.type !== 'user') {
    throw new Error('Codex plugins are currently managed only at user scope')
  }
  await fs.writeCodexPlugin(codexConfigPath(loc), toRaw(next))
}

export const deleteCodexPlugin = async (
  loc: Location,
  entity: Entity<Plugin>,
): Promise<void> => {
  if (loc.scope.type !== 'user') return
  await fs.deleteCodexPlugin(codexConfigPath(loc), toRaw(entity.origin).name)
}

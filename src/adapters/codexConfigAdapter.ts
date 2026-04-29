import { CodexConfig, type Entity } from '@/ontology'
import { codexConfigPath, type Location } from './paths'
import { fs, readTextOrNull } from './fs'

const scopeSlug = (loc: Location): string =>
  loc.scope.type === 'user' ? 'user' : loc.scope.projectId

export const readCodexConfig = async (
  loc: Location,
): Promise<Entity<CodexConfig>[]> => {
  const path = codexConfigPath(loc)
  const raw = (await readTextOrNull(path)) ?? ''
  const value = CodexConfig.parse({
    name: loc.scope.type === 'user' ? 'User config.toml' : 'Project config.toml',
    body: raw,
  })
  return [
    {
      id: `codexConfig:${scopeSlug(loc)}`,
      kind: 'codexConfig',
      scope: loc.scope,
      path,
      value,
      origin: value,
      raw,
    },
  ]
}

export const writeCodexConfig = async (
  loc: Location,
  _original: Entity<CodexConfig> | null,
  next: CodexConfig,
): Promise<void> => {
  await fs.writeText(codexConfigPath(loc), next.body)
}

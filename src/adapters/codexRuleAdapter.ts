import { Rule, type Entity } from '@/ontology'
import { codexRulesDir, type Location } from './paths'
import { fs, join, stripExt } from './fs'

const clean = (s: string): string =>
  s.replace(/[^a-zA-Z0-9_\-\/]+/g, '-').replace(/^-+|-+$/g, '')

const scopeSlug = (loc: Location): string =>
  loc.scope.type === 'user' ? 'user' : loc.scope.projectId

const isRuleFile = (name: string): boolean =>
  name.endsWith('.rules') || name.endsWith('.md')

const toEntity = (
  loc: Location,
  root: string,
  path: string,
  body: string,
): Entity<Rule> => {
  const rel = path.replace(root.replace(/\/+$/, '') + '/', '')
  const base = rel.endsWith('.rules') ? stripExt(rel, '.rules') : stripExt(rel, '.md')
  const segments = base.split('/')
  const name = segments.pop() ?? 'rule'
  const dirPath = segments.join('/')
  const value = Rule.parse({
    name,
    path: dirPath,
    description: '',
    body,
  })
  return {
    id: `rule:codex:${scopeSlug(loc)}:${base}`,
    kind: 'rule',
    scope: loc.scope,
    path,
    value,
    origin: value,
    raw: body,
  }
}

export const readCodexRules = async (loc: Location): Promise<Entity<Rule>[]> => {
  const root = codexRulesDir(loc)
  if (!(await fs.pathExists(root))) return []
  const entries = (await fs.listDirRecursive(root, 8)).filter(
    (entry) => entry.is_file && isRuleFile(entry.name),
  )
  const entities = await Promise.all(
    entries.map(async (entry) => {
      const body = await fs.readText(entry.path).catch(() => null)
      return body === null ? null : toEntity(loc, root, entry.path, body)
    }),
  )
  return entities.filter((entity): entity is Entity<Rule> => entity !== null)
}

const toFile = (rule: Rule): string => {
  const safeName = clean(rule.name)
  const safePath = clean(rule.path)
  return safePath ? `${safePath}/${safeName}.rules` : `${safeName}.rules`
}

export const codexRuleTargetPath = (loc: Location, rule: Rule): string =>
  join(codexRulesDir(loc), toFile(rule))

export const writeCodexRule = async (
  loc: Location,
  original: Entity<Rule> | null,
  next: Rule,
): Promise<string> => {
  const nextPath = codexRuleTargetPath(loc, next)
  if (original && original.path !== nextPath) {
    if (await fs.pathExists(original.path)) await fs.removePath(original.path)
  }
  await fs.writeText(nextPath, next.body)
  return nextPath
}

export const deleteCodexRule = async (
  _loc: Location,
  entity: Entity<Rule>,
): Promise<void> => {
  if (await fs.pathExists(entity.path)) await fs.removePath(entity.path)
}

import { McpServer, type Entity } from '@/ontology'
import { codexConfigPath, type Location } from './paths'
import { fs, type CodexMcpServerShape } from './fs'

const scopeKey = (loc: Location) =>
  loc.scope.type === 'user' ? 'user' : loc.scope.projectId

const toEntity = (
  loc: Location,
  path: string,
  raw: CodexMcpServerShape,
): Entity<McpServer> => {
  const value = McpServer.parse({
    name: raw.name,
    type: raw.type ?? 'stdio',
    command: raw.command ?? '',
    args: raw.args ?? [],
    env: raw.env ?? {},
    url: raw.url,
    enabled: raw.enabled ?? true,
  })
  return {
    id: `mcp:codex:${scopeKey(loc)}:${value.name}`,
    kind: 'mcp',
    scope: loc.scope,
    path,
    value,
    origin: value,
    raw: JSON.stringify(raw),
  }
}

const toRaw = (server: McpServer): CodexMcpServerShape => ({
  name: server.name,
  type: server.type,
  command: server.command || undefined,
  args: server.args,
  env: server.env,
  url: server.url,
  enabled: server.enabled,
})

export const readCodexMcpServers = async (
  loc: Location,
): Promise<Entity<McpServer>[]> => {
  const path = codexConfigPath(loc)
  const servers = await fs.readCodexMcpServers(path)
  return servers.map((server) => toEntity(loc, path, server))
}

export const writeCodexMcpServer = async (
  loc: Location,
  _original: Entity<McpServer> | null,
  next: McpServer,
): Promise<void> => {
  await fs.writeCodexMcpServer(codexConfigPath(loc), toRaw(next))
}

export const deleteCodexMcpServer = async (
  loc: Location,
  entity: Entity<McpServer>,
): Promise<void> => {
  await fs.deleteCodexMcpServer(codexConfigPath(loc), entity.origin.name)
}

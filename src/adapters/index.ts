import type { AnyEntity, Entity, Kind } from '@/ontology'
import type { Location } from './paths'
import { readAgents, writeAgent, deleteAgent } from './agentAdapter'
import { readCommands, writeCommand, deleteCommand } from './commandAdapter'
import { readSkills, writeSkill, deleteSkill } from './skillAdapter'
import {
  readCodexSkills,
  writeCodexSkill,
  deleteCodexSkill,
} from './codexSkillAdapter'
import { readRules, writeRule, deleteRule } from './ruleAdapter'
import {
  readCodexRules,
  writeCodexRule,
  deleteCodexRule,
} from './codexRuleAdapter'
import { readHooks, writeHook, deleteHook } from './hookAdapter'
import { readMcpServers, writeMcpServer, deleteMcpServer } from './mcpAdapter'
import {
  readCodexMcpServers,
  writeCodexMcpServer,
  deleteCodexMcpServer,
} from './codexMcpAdapter'
import { readPlugins, writePlugin, deletePlugin } from './pluginAdapter'
import {
  readCodexPlugins,
  writeCodexPlugin,
  deleteCodexPlugin,
} from './codexPluginAdapter'
import {
  readMarketplaces,
  writeMarketplace,
  deleteMarketplace,
} from './marketplaceAdapter'
import { readCodexConfig, writeCodexConfig } from './codexConfigAdapter'
import { readCodexUsage } from './codexUsageAdapter'
import { readClaudeMds, writeClaudeMd, deleteClaudeMd } from './claudemdAdapter'
import { readMemories, writeMemoryEntry, deleteMemoryEntry } from './memoryAdapter'
import {
  readConversations,
  writeConversation,
  deleteConversation,
} from './conversationAdapter'
import { readCodexConversations } from './codexConversationAdapter'

export * from './fs'
export * from './paths'
export * from './selfWrites'
export * from './frontmatter'
export * from './conversationAdapter'
export * from './tokenCounter'

export const readAll = async (
  loc: Location,
  home: string,
  provider: 'claude' | 'codex' = 'claude',
): Promise<AnyEntity[]> => {
  if (provider === 'codex') {
    const results = await Promise.all([
      readCodexConfig(loc),
      readCodexUsage(loc, home),
      readCodexMcpServers(loc),
      readCodexSkills(loc),
      readCodexRules(loc),
      readCodexPlugins(loc),
      readCodexConversations(loc, home).then((r) => r.entities),
    ])
    return results.flat() as AnyEntity[]
  }
  const results = await Promise.all([
    readAgents(loc),
    readCommands(loc),
    readSkills(loc),
    readRules(loc),
    readHooks(loc),
    readMcpServers(loc, home),
    readPlugins(loc, home),
    readMarketplaces(loc, home),
    readClaudeMds(loc),
    readMemories(loc, home),
    readConversations(loc, home).then((r) => r.entities),
  ])
  return results.flat() as AnyEntity[]
}

export const readByKind = async (
  kind: Kind,
  loc: Location,
  home: string,
  provider: 'claude' | 'codex' = 'claude',
): Promise<AnyEntity[]> => {
  if (provider === 'codex') {
    switch (kind) {
      case 'codexConfig':
        return readCodexConfig(loc)
      case 'codexUsage':
        return readCodexUsage(loc, home)
      case 'mcp':
        return readCodexMcpServers(loc)
      case 'skill':
        return readCodexSkills(loc)
      case 'rule':
        return readCodexRules(loc)
      case 'plugin':
        return readCodexPlugins(loc)
      case 'conversation':
        return (await readCodexConversations(loc, home)).entities
      default:
        return []
    }
  }
  switch (kind) {
    case 'codexConfig':
      return []
    case 'codexUsage':
      return []
    case 'agent':
      return readAgents(loc)
    case 'command':
      return readCommands(loc)
    case 'skill':
      return readSkills(loc)
    case 'rule':
      return readRules(loc)
    case 'hook':
      return readHooks(loc)
    case 'mcp':
      return readMcpServers(loc, home)
    case 'plugin':
      return readPlugins(loc, home)
    case 'marketplace':
      return readMarketplaces(loc, home)
    case 'claudemd':
      return readClaudeMds(loc)
    case 'memory':
      return readMemories(loc, home)
    case 'conversation':
      return (await readConversations(loc, home)).entities
  }
}

export const readProviderConversations = async (
  loc: Location,
  home: string,
  provider: 'claude' | 'codex' = 'claude',
) =>
  provider === 'codex'
    ? readCodexConversations(loc, home)
    : readConversations(loc, home)

export interface WriteContext {
  loc: Location
  home: string
  provider?: 'claude' | 'codex'
}

export const writeEntity = async (
  ctx: WriteContext,
  entity: Entity<any>,
  nextValue: any,
): Promise<void> => {
  if (ctx.provider === 'codex') {
    if (entity.kind === 'codexConfig') {
      await writeCodexConfig(ctx.loc, entity, nextValue)
    }
    if (entity.kind === 'plugin') {
      await writeCodexPlugin(ctx.loc, entity, nextValue)
    }
    if (entity.kind === 'mcp') {
      await writeCodexMcpServer(ctx.loc, entity, nextValue)
    }
    if (entity.kind === 'skill') {
      await writeCodexSkill(ctx.loc, entity, nextValue)
    }
    if (entity.kind === 'rule') {
      await writeCodexRule(ctx.loc, entity, nextValue)
    }
    return
  }
  switch (entity.kind) {
    case 'codexConfig':
      return
    case 'codexUsage':
      return
    case 'agent':
      await writeAgent(ctx.loc, entity, nextValue)
      return
    case 'command':
      await writeCommand(ctx.loc, entity, nextValue)
      return
    case 'skill':
      await writeSkill(ctx.loc, entity, nextValue)
      return
    case 'rule':
      await writeRule(ctx.loc, entity, nextValue)
      return
    case 'hook':
      await writeHook(ctx.loc, entity, nextValue)
      return
    case 'mcp':
      await writeMcpServer(ctx.loc, ctx.home, entity, nextValue)
      return
    case 'plugin':
      await writePlugin(ctx.loc, ctx.home, entity, nextValue)
      return
    case 'marketplace':
      await writeMarketplace(ctx.loc, ctx.home, entity, nextValue)
      return
    case 'claudemd':
      await writeClaudeMd(ctx.loc, entity, nextValue)
      return
    case 'memory':
      await writeMemoryEntry(ctx.loc, ctx.home, entity, nextValue)
      return
    case 'conversation':
      return
  }
}

export const createEntity = async (
  ctx: WriteContext,
  kind: Kind,
  value: any,
): Promise<void> => {
  if (ctx.provider === 'codex') {
    if (kind === 'codexConfig') await writeCodexConfig(ctx.loc, null, value)
    if (kind === 'plugin') await writeCodexPlugin(ctx.loc, null, value)
    if (kind === 'mcp') await writeCodexMcpServer(ctx.loc, null, value)
    if (kind === 'skill') await writeCodexSkill(ctx.loc, null, value)
    if (kind === 'rule') await writeCodexRule(ctx.loc, null, value)
    return
  }
  switch (kind) {
    case 'codexConfig':
      return
    case 'codexUsage':
      return
    case 'agent':
      await writeAgent(ctx.loc, null, value)
      return
    case 'command':
      await writeCommand(ctx.loc, null, value)
      return
    case 'skill':
      await writeSkill(ctx.loc, null, value)
      return
    case 'rule':
      await writeRule(ctx.loc, null, value)
      return
    case 'hook':
      await writeHook(ctx.loc, null, value)
      return
    case 'mcp':
      await writeMcpServer(ctx.loc, ctx.home, null, value)
      return
    case 'plugin':
      await writePlugin(ctx.loc, ctx.home, null, value)
      return
    case 'marketplace':
      await writeMarketplace(ctx.loc, ctx.home, null, value)
      return
    case 'claudemd':
      await writeClaudeMd(ctx.loc, null, value)
      return
    case 'memory':
      await writeMemoryEntry(ctx.loc, ctx.home, null, value)
      return
    case 'conversation':
      await writeConversation(ctx.loc, ctx.home, value)
      return
  }
}

export const deleteEntity = async (
  ctx: WriteContext,
  entity: Entity<any>,
): Promise<void> => {
  if (ctx.provider === 'codex') {
    if (entity.kind === 'mcp') await deleteCodexMcpServer(ctx.loc, entity)
    if (entity.kind === 'skill') await deleteCodexSkill(ctx.loc, entity)
    if (entity.kind === 'rule') await deleteCodexRule(ctx.loc, entity)
    if (entity.kind === 'plugin') await deleteCodexPlugin(ctx.loc, entity)
    return
  }
  switch (entity.kind) {
    case 'codexConfig':
      return
    case 'codexUsage':
      return
    case 'agent':
      await deleteAgent(ctx.loc, entity)
      return
    case 'command':
      await deleteCommand(ctx.loc, entity)
      return
    case 'skill':
      await deleteSkill(ctx.loc, entity)
      return
    case 'rule':
      await deleteRule(ctx.loc, entity)
      return
    case 'hook':
      await deleteHook(ctx.loc, entity)
      return
    case 'mcp':
      await deleteMcpServer(ctx.loc, ctx.home, entity)
      return
    case 'plugin':
      await deletePlugin(ctx.loc, ctx.home, entity)
      return
    case 'marketplace':
      await deleteMarketplace(ctx.loc, ctx.home, entity)
      return
    case 'claudemd':
      await deleteClaudeMd(ctx.loc, entity)
      return
    case 'memory':
      await deleteMemoryEntry(ctx.loc, ctx.home, entity)
      return
    case 'conversation':
      await deleteConversation(entity)
      return
  }
}

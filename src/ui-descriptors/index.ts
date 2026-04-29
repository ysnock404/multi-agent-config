import type { Kind } from '@/ontology'
import type { UiDescriptor } from './types'
import { agentDescriptor } from './agent'
import { commandDescriptor } from './command'
import { skillDescriptor } from './skill'
import { ruleDescriptor } from './rule'
import { hookDescriptor } from './hook'
import { mcpDescriptor } from './mcp'
import { pluginDescriptor } from './plugin'
import { marketplaceDescriptor } from './marketplace'
import { codexConfigDescriptor } from './codexConfig'
import { codexUsageDescriptor } from './codexUsage'
import { claudemdDescriptor } from './claudemd'
import { memoryDescriptor } from './memory'
import { conversationDescriptor } from './conversation'

export * from './types'
export * from './knowledge'

export const descriptors: Record<Kind, UiDescriptor<any>> = {
  codexConfig: codexConfigDescriptor,
  codexUsage: codexUsageDescriptor,
  claudemd: claudemdDescriptor,
  memory: memoryDescriptor,
  agent: agentDescriptor,
  command: commandDescriptor,
  skill: skillDescriptor,
  rule: ruleDescriptor,
  hook: hookDescriptor,
  mcp: mcpDescriptor,
  plugin: pluginDescriptor,
  marketplace: marketplaceDescriptor,
  conversation: conversationDescriptor,
}

export const descriptorFor = <T = any>(kind: Kind): UiDescriptor<T> =>
  descriptors[kind] as UiDescriptor<T>

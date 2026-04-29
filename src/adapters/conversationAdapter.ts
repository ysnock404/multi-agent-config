import { type Conversation } from '@/ontology'
import { claudeProjectEncoding } from '@/ontology'
import type { Entity } from '@/ontology'
import { fs, join, type DirEntry } from './fs'
import type { Location } from './paths'
import {
  getConversationMeta,
  setConversationMeta,
  type ConversationMeta,
  type FileStamp,
} from '@/registry'

const stampOf = (e: DirEntry): FileStamp => ({ mtime: e.mtime, size: e.size })

const sessionIdOf = (fileName: string): string => fileName.slice(0, -6)

const extractMetadata = async (
  filePath: string,
  sessionId: string,
): Promise<ConversationMeta | null> => {
  try {
    const raw = await fs.readText(filePath)
    const lines = raw.split('\n').filter(Boolean)
    let title = sessionId
    let startTime = ''
    let lastTime = ''
    let turnCount = 0
    let tokenCount = 0
    for (const line of lines) {
      try {
        const obj = JSON.parse(line)
        if (obj.timestamp) {
          if (!startTime || obj.timestamp < startTime) startTime = obj.timestamp
          if (!lastTime || obj.timestamp > lastTime) lastTime = obj.timestamp
        }
        if (obj.type === 'ai-title' && obj.aiTitle) title = obj.aiTitle
        if (obj.type === 'user' && !obj.isSidechain && obj.message?.role === 'user') turnCount++
        if (obj.type === 'assistant' && !obj.isSidechain && obj.message?.usage) {
          const u = obj.message.usage
          tokenCount += (u.input_tokens ?? 0) + (u.output_tokens ?? 0)
        }
      } catch {}
    }
    return { title, startTime, lastTime, turnCount, tokenCount }
  } catch {
    return null
  }
}

const buildValue = (
  sessionId: string,
  dirName: string,
  filePath: string,
  meta: ConversationMeta,
): Conversation => ({
  sessionId,
  title: meta.title,
  startTime: meta.startTime,
  lastTime: meta.lastTime,
  turnCount: meta.turnCount,
  tokenCount: meta.tokenCount > 0 ? meta.tokenCount : undefined,
  projectDir: dirName,
  filePath,
})

const buildEntity = (
  value: Conversation,
  scope: Entity<Conversation>['scope'],
  dirName: string,
  filePath: string,
): Entity<Conversation> => ({
  id: `conversation:${dirName}:${value.sessionId}`,
  kind: 'conversation',
  scope,
  path: filePath,
  value,
  origin: value,
  raw: '',
})

const skeletonMeta = (entry: DirEntry, sessionId: string): ConversationMeta => ({
  title: sessionId,
  startTime: '',
  lastTime: entry.mtime > 0 ? new Date(entry.mtime).toISOString() : '',
  turnCount: 0,
  tokenCount: 0,
})

export interface ConversationEnrichJob {
  path: string
  stamp: FileStamp
  dirName: string
  scope: Entity<Conversation>['scope']
}

const readFromDir = async (
  projectDir: string,
  dirName: string,
  scope: Entity<Conversation>['scope'],
): Promise<{ entities: Entity<Conversation>[]; jobs: ConversationEnrichJob[] }> => {
  if (!(await fs.pathExists(projectDir)))
    return { entities: [], jobs: [] }
  const entries = (await fs.listDir(projectDir)).filter(
    (e) => e.is_file && e.name.endsWith('.jsonl'),
  )
  const entities: Entity<Conversation>[] = []
  const jobs: ConversationEnrichJob[] = []
  for (const e of entries) {
    const sessionId = sessionIdOf(e.name)
    const stamp = stampOf(e)
    const cachedMeta = getConversationMeta(e.path, stamp)
    const meta = cachedMeta ?? skeletonMeta(e, sessionId)
    const value = buildValue(sessionId, dirName, e.path, meta)
    entities.push(buildEntity(value, scope, dirName, e.path))
    if (!cachedMeta) jobs.push({ path: e.path, stamp, dirName, scope })
  }
  return { entities, jobs }
}

const conversationTargetPath = (
  home: string,
  loc: Location,
  sessionId: string,
): string =>
  join(home, '.claude', 'projects', claudeProjectEncoding(loc.root), `${sessionId}.jsonl`)

export const writeConversation = async (
  loc: Location,
  home: string,
  value: Conversation,
): Promise<void> => {
  if (loc.scope.type !== 'project') return
  const targetDir = join(home, '.claude', 'projects', claudeProjectEncoding(loc.root))
  const targetPath = conversationTargetPath(home, loc, value.sessionId)
  if (value.filePath === targetPath) return
  if (await fs.pathExists(targetPath))
    throw new Error(`A conversation with session id ${value.sessionId} already exists in the target project.`)
  const contents = await fs.readText(value.filePath)
  await fs.ensureDir(targetDir)
  await fs.writeText(targetPath, contents)
}

export const deleteConversation = async (
  entity: Entity<Conversation>,
): Promise<void> => {
  if (await fs.pathExists(entity.path)) await fs.removePath(entity.path)
}

export interface ConversationReadResult {
  entities: Entity<Conversation>[]
  /** Skeleton entries that still need enrichment, with cache stamp in hand. */
  jobs: ConversationEnrichJob[]
}

export const readConversations = async (
  loc: Location,
  home: string,
): Promise<ConversationReadResult> => {
  const entities: Entity<Conversation>[] = []
  const jobs: ConversationEnrichJob[] = []

  if (loc.scope.type === 'project') {
    const dirName = claudeProjectEncoding(loc.root)
    const projectDir = join(home, '.claude', 'projects', dirName)
    const res = await readFromDir(projectDir, dirName, loc.scope)
    entities.push(...res.entities)
    jobs.push(...res.jobs)
  } else {
    const projectsDir = join(home, '.claude', 'projects')
    if (await fs.pathExists(projectsDir)) {
      const dirs = (await fs.listDir(projectsDir)).filter((d) => d.is_dir)
      const batches = await Promise.all(
        dirs.map((d) => readFromDir(d.path, d.name, loc.scope)),
      )
      for (const b of batches) {
        entities.push(...b.entities)
        jobs.push(...b.jobs)
      }
    }
  }

  entities.sort((a, b) => b.value.lastTime.localeCompare(a.value.lastTime))
  return { entities, jobs }
}

/**
 * Parse a conversation file and build the fully-enriched Entity. Writes
 * the derived metadata to the persistent cache under the supplied stamp
 * so subsequent reads — across sessions — skip the parse entirely.
 * Returns null when the file can't be read or yields no metadata.
 */
export const enrichConversation = async (
  job: ConversationEnrichJob,
): Promise<Entity<Conversation> | null> => {
  const sessionId = sessionIdOf(
    job.path.replace(/\\/g, '/').split('/').pop() ?? '',
  )
  const meta = await extractMetadata(job.path, sessionId)
  if (!meta) return null
  setConversationMeta(job.path, job.stamp, meta)
  const value = buildValue(sessionId, job.dirName, job.path, meta)
  return buildEntity(value, job.scope, job.dirName, job.path)
}

export interface ToolUse {
  id: string
  name: string
  input: Record<string, any>
}

export interface ParsedMessage {
  uuid: string
  role: 'user' | 'assistant'
  timestamp: string
  textBlocks: string[]
  toolUses: ToolUse[]
}

import {
  getCachedConversation,
  setCachedConversation,
  getPendingConversation,
  setPendingConversation,
  clearPendingConversation,
  getCachedToolResults,
  setCachedToolResults,
  getPendingToolResults,
  setPendingToolResults,
  clearPendingToolResults,
} from '@/registry'

const isSystemInjection = (text: string): boolean => {
  const t = text.trimStart()
  return (
    t.startsWith('<ide_') ||
    t.startsWith('<system') ||
    t.startsWith('<user-prompt') ||
    t.startsWith('<command-') ||
    t.startsWith('<parameter name="')
  )
}

const extractResultText = (c: any): string => {
  if (typeof c.content === 'string') return c.content
  if (Array.isArray(c.content))
    return c.content.filter((b: any) => b.type === 'text').map((b: any) => b.text as string).join('')
  return ''
}

const isCodexSessionFile = (filePath: string): boolean =>
  filePath.replace(/\\/g, '/').includes('/.codex/sessions/')

const codexTextBlocks = (content: any): string[] => {
  if (typeof content === 'string') return content.trim() ? [content] : []
  if (!Array.isArray(content)) {
    const text = content?.text ?? content?.content ?? content?.value
    return typeof text === 'string' && text.trim() ? [text] : []
  }
  return content
    .map((item) => {
      if (typeof item === 'string') return item
      if (!item || typeof item !== 'object') return ''
      return item.text ?? item.content ?? item.value ?? ''
    })
    .filter((text): text is string => typeof text === 'string' && text.trim().length > 0)
}

const codexPayloadTextBlocks = (payload: any): string[] => {
  if (!payload) return []
  if (payload.content !== undefined) return codexTextBlocks(payload.content)
  if (payload.message !== undefined) {
    if (typeof payload.message === 'string') return codexTextBlocks(payload.message)
    if (payload.message?.content !== undefined) return codexTextBlocks(payload.message.content)
    if (payload.message?.text !== undefined) return codexTextBlocks(payload.message.text)
  }
  if (payload.text !== undefined) return codexTextBlocks(payload.text)
  return []
}

const parseCodexInput = (value: any): Record<string, any> => {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {}
    return { input: value }
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) return value
  return {}
}

const codexToolUsesFromContent = (content: any): ToolUse[] => {
  if (!Array.isArray(content)) return []
  return content
    .filter((item) => item && typeof item === 'object')
    .filter((item) => {
      const type = String(item.type ?? '').toLowerCase()
      return type.includes('tool_call') || type === 'function_call' || !!item.tool_name
    })
    .map((item, index) => ({
      id: String(item.id ?? item.call_id ?? item.tool_call_id ?? `tool:${index}`),
      name: String(item.name ?? item.tool_name ?? item.tool ?? 'tool'),
      input: parseCodexInput(item.input ?? item.arguments ?? {}),
    }))
}

const codexResultText = (value: any): string => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return codexTextBlocks(value).join('\n')
  if (value && typeof value === 'object') {
    if (typeof value.output === 'string') return value.output
    if (typeof value.content === 'string') return value.content
    if (value.content !== undefined) return codexTextBlocks(value.content).join('\n')
    return JSON.stringify(value, null, 2)
  }
  return value == null ? '' : String(value)
}

const parseCodexMessagesUncached = async (filePath: string): Promise<ParsedMessage[]> => {
  const raw = await fs.readText(filePath)
  const lines = raw.split('\n').filter(Boolean)
  const messages: ParsedMessage[] = []

  for (const line of lines) {
    try {
      const obj = JSON.parse(line)
      const timestamp = obj.timestamp ?? ''

      if (obj.type === 'response_item') {
        const payload = obj.payload ?? {}
        if (payload.type === 'message') {
          const role = payload.role === 'user' || payload.role === 'assistant'
            ? payload.role
            : null
          if (!role) continue
          const textBlocks = codexTextBlocks(payload.content)
            .filter((text) => role !== 'user' || !isSystemInjection(text))
          if (textBlocks.length > 0) {
            messages.push({
              uuid: String(payload.id ?? `${timestamp}:${messages.length}`),
              role,
              timestamp,
              textBlocks,
              toolUses: [],
            })
          }
          continue
        }
        if (payload.type === 'function_call' || payload.type === 'custom_tool_call') {
          const id = String(payload.call_id ?? payload.id ?? `${timestamp}:${messages.length}`)
          messages.push({
            uuid: id,
            role: 'assistant',
            timestamp,
            textBlocks: [],
            toolUses: [{
              id,
              name: String(payload.name ?? payload.type),
              input: parseCodexInput(payload.arguments ?? payload.input ?? {}),
            }],
          })
          continue
        }
      }

      if (obj.type !== 'event_msg') continue

      const payload = obj.payload ?? {}
      const rawRole = payload.role ?? payload.message?.role
      const role = rawRole === 'user' || rawRole === 'assistant' ? rawRole : null
      if (role) {
        const textBlocks = codexPayloadTextBlocks(payload)
          .filter((text) => role !== 'user' || !isSystemInjection(text))
        const content = payload.content ?? payload.message?.content
        const toolUses = role === 'assistant' ? codexToolUsesFromContent(content) : []
        if (textBlocks.length > 0 || toolUses.length > 0) {
          messages.push({
            uuid: String(payload.id ?? payload.message?.id ?? `${timestamp}:${messages.length}`),
            role,
            timestamp,
            textBlocks,
            toolUses,
          })
        }
        continue
      }

      if (payload.type === 'user_message') {
        const textBlocks = codexPayloadTextBlocks(payload).filter((text) => !isSystemInjection(text))
        if (textBlocks.length > 0) {
          messages.push({
            uuid: String(payload.id ?? `${timestamp}:${messages.length}`),
            role: 'user',
            timestamp,
            textBlocks,
            toolUses: [],
          })
        }
      }
    } catch {}
  }

  return messages
}

/**
 * Parses messages only — no tool_result strings. Results are loaded lazily
 * via {@link fetchToolResults}. Keeps the message payload small and the
 * cache memory-friendly.
 */
const parseMessagesUncached = async (filePath: string): Promise<ParsedMessage[]> => {
  if (isCodexSessionFile(filePath)) return parseCodexMessagesUncached(filePath)

  const raw = await fs.readText(filePath)
  const lines = raw.split('\n').filter(Boolean)

  const messages: ParsedMessage[] = []
  for (const line of lines) {
    try {
      const obj = JSON.parse(line)
      if (obj.type === 'user' && !obj.isSidechain && obj.message?.role === 'user') {
        const content: any[] = Array.isArray(obj.message?.content) ? obj.message.content : []
        const textBlocks = content
          .filter((c) => c.type === 'text')
          .map((c) => c.text as string)
          .filter((t) => !isSystemInjection(t))
        if (textBlocks.length > 0)
          messages.push({ uuid: obj.uuid, role: 'user', timestamp: obj.timestamp, textBlocks, toolUses: [] })
      } else if (obj.type === 'assistant' && !obj.isSidechain) {
        const content: any[] = Array.isArray(obj.message?.content) ? obj.message.content : []
        const textBlocks = content.filter((c) => c.type === 'text').map((c) => c.text as string)
        const toolUses: ToolUse[] = content
          .filter((c) => c.type === 'tool_use')
          .map((c) => ({
            id: c.id as string,
            name: c.name as string,
            input: c.input ?? {},
          }))
        if (textBlocks.length > 0 || toolUses.length > 0)
          messages.push({ uuid: obj.uuid, role: 'assistant', timestamp: obj.timestamp, textBlocks, toolUses })
      }
    } catch {}
  }

  return messages
}

/**
 * Cached, dedupe-in-flight parser. Consult the conversation cache first;
 * if multiple callers request the same path while parsing is in flight,
 * they all receive the same Promise.
 */
export const parseConversationMessages = (filePath: string): Promise<ParsedMessage[]> => {
  const cached = getCachedConversation(filePath)
  if (cached) return Promise.resolve(cached)
  const inflight = getPendingConversation(filePath)
  if (inflight) return inflight
  const p = parseMessagesUncached(filePath)
    .then((msgs) => {
      setCachedConversation(filePath, msgs)
      clearPendingConversation(filePath)
      return msgs
    })
    .catch((err) => {
      clearPendingConversation(filePath)
      throw err
    })
  setPendingConversation(filePath, p)
  return p
}

/**
 * Fire-and-forget: start parsing a conversation in the background so it's
 * cached by the time the user actually opens it. Called on list-item hover.
 */
export const prefetchConversation = (filePath: string): void => {
  void parseConversationMessages(filePath).catch(() => {})
}

const loadCodexToolResultsUncached = async (filePath: string): Promise<Map<string, string>> => {
  const raw = await fs.readText(filePath)
  const lines = raw.split('\n').filter(Boolean)
  const results = new Map<string, string>()

  for (const line of lines) {
    try {
      const obj = JSON.parse(line)
      if (obj.type === 'response_item') {
        const payload = obj.payload ?? {}
        if (
          (payload.type === 'function_call_output' ||
            payload.type === 'custom_tool_call_output') &&
          payload.call_id
        ) {
          results.set(String(payload.call_id), codexResultText(payload.output ?? payload.content))
        }
        continue
      }
      if (obj.type !== 'event_msg') continue
      const payload = obj.payload ?? {}
      if (payload.role === 'tool' && payload.tool_call_id) {
        results.set(String(payload.tool_call_id), codexResultText(payload.content))
      }
      const content = payload.content ?? payload.message?.content
      if (Array.isArray(content)) {
        for (const item of content) {
          const type = String(item?.type ?? '').toLowerCase()
          const id = item?.tool_use_id ?? item?.tool_call_id ?? item?.call_id
          if ((type.includes('tool_result') || type.includes('tool_output')) && id) {
            results.set(String(id), codexResultText(item.content ?? item.output ?? item))
          }
        }
      }
    } catch {}
  }

  return results
}

const loadToolResultsUncached = async (filePath: string): Promise<Map<string, string>> => {
  if (isCodexSessionFile(filePath)) return loadCodexToolResultsUncached(filePath)

  const raw = await fs.readText(filePath)
  const lines = raw.split('\n').filter(Boolean)
  const results = new Map<string, string>()
  for (const line of lines) {
    try {
      const obj = JSON.parse(line)
      if (obj.type === 'user' && obj.message?.role === 'user') {
        const content: any[] = Array.isArray(obj.message?.content) ? obj.message.content : []
        for (const c of content) {
          if (c.type === 'tool_result' && c.tool_use_id)
            results.set(c.tool_use_id, extractResultText(c))
        }
      }
    } catch {}
  }
  return results
}

/**
 * Lazy-loads all tool_result blocks for a conversation file. First call
 * for a path reads the file and scans for `tool_result` content; subsequent
 * calls return from cache. Concurrent callers share the same Promise.
 */
export const fetchToolResults = (filePath: string): Promise<Map<string, string>> => {
  const cached = getCachedToolResults(filePath)
  if (cached) return Promise.resolve(cached)
  const inflight = getPendingToolResults(filePath)
  if (inflight) return inflight
  const p = loadToolResultsUncached(filePath)
    .then((map) => {
      setCachedToolResults(filePath, map)
      clearPendingToolResults(filePath)
      return map
    })
    .catch((err) => {
      clearPendingToolResults(filePath)
      throw err
    })
  setPendingToolResults(filePath, p)
  return p
}

import { type Conversation, type Entity } from '@/ontology'
import { fs, join, type DirEntry } from './fs'
import type { Location } from './paths'

const sessionIdOf = (fileName: string): string =>
  fileName.endsWith('.jsonl') ? fileName.slice(0, -6) : fileName

const textFromContent = (content: any): string => {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((item) => item?.text ?? item?.content ?? '')
    .filter((text) => typeof text === 'string')
    .join('\n')
}

const textFromPayload = (payload: any): string => {
  if (!payload) return ''
  if (payload.content !== undefined) return textFromContent(payload.content)
  if (payload.message !== undefined) {
    if (typeof payload.message === 'string') return payload.message
    if (payload.message?.content !== undefined) return textFromContent(payload.message.content)
    if (typeof payload.message?.text === 'string') return payload.message.text
  }
  if (typeof payload.text === 'string') return payload.text
  return ''
}

const isNoisePrompt = (text: string): boolean => {
  const trimmed = text.trimStart()
  return trimmed.startsWith('<environment_context>') || trimmed.startsWith('<system')
}

const parseCodexSession = async (
  filePath: string,
  fallbackSessionId: string,
): Promise<Conversation | null> => {
  const raw = await fs.readText(filePath).catch(() => null)
  if (raw === null) return null

  let sessionId = fallbackSessionId
  let title = fallbackSessionId
  let projectDir = ''
  let startTime = ''
  let lastTime = ''
  let turnCount = 0
  let tokenCount = 0

  for (const line of raw.split('\n')) {
    if (!line.trim()) continue
    try {
      const obj = JSON.parse(line)
      if (obj.timestamp) {
        if (!startTime || obj.timestamp < startTime) startTime = obj.timestamp
        if (!lastTime || obj.timestamp > lastTime) lastTime = obj.timestamp
      }
      if (obj.type === 'session_meta') {
        sessionId = obj.payload?.id ?? sessionId
        projectDir = obj.payload?.cwd ?? projectDir
      }
      if (obj.type === 'turn_context') {
        projectDir = obj.payload?.cwd ?? projectDir
      }
      if (obj.type === 'event_msg') {
        const role = obj.payload?.role ?? obj.payload?.message?.role
        if (role === 'user' || obj.payload?.type === 'user_message') {
          turnCount++
          const text = textFromPayload(obj.payload)
          if (title === fallbackSessionId && text.trim() && !isNoisePrompt(text)) {
            title = text.trim().slice(0, 120)
          }
        }
      }
      if (obj.type === 'response_item' && obj.payload?.type === 'message') {
        const text = textFromContent(obj.payload.content)
        if (obj.payload.role === 'user') turnCount++
        if (
          obj.payload.role === 'user' &&
          title === fallbackSessionId &&
          text.trim() &&
          !isNoisePrompt(text)
        ) {
          title = text.trim().slice(0, 120)
        }
      }
      if (obj.type === 'event_msg' && obj.payload?.type === 'token_count') {
        const total = obj.payload.info?.total_token_usage?.total_tokens
        if (typeof total === 'number') tokenCount = Math.max(tokenCount, total)
      }
    } catch {}
  }

  return {
    sessionId,
    title,
    startTime,
    lastTime,
    turnCount,
    tokenCount: tokenCount > 0 ? tokenCount : undefined,
    projectDir,
    filePath,
  }
}

const toEntity = (
  loc: Location,
  value: Conversation,
): Entity<Conversation> => ({
  id: `conversation:codex:${value.sessionId}`,
  kind: 'conversation',
  scope: loc.scope,
  path: value.filePath,
  value,
  origin: value,
  raw: '',
})

export const readCodexConversations = async (
  loc: Location,
  home: string,
): Promise<{ entities: Entity<Conversation>[]; jobs: [] }> => {
  const sessionsDir = join(home, '.codex', 'sessions')
  if (!(await fs.pathExists(sessionsDir))) return { entities: [], jobs: [] }
  const entries = (await fs.listDirRecursive(sessionsDir, 8)).filter(
    (entry: DirEntry) => entry.is_file && entry.name.endsWith('.jsonl'),
  )
  const parsed = await Promise.all(
    entries.map((entry) => parseCodexSession(entry.path, sessionIdOf(entry.name))),
  )
  const entities = parsed
    .filter((value): value is Conversation => value !== null)
    .filter((value) =>
      loc.scope.type === 'project' ? value.projectDir === loc.root : true,
    )
    .map((value) => toEntity(loc, value))
    .sort((a, b) => b.value.lastTime.localeCompare(a.value.lastTime))

  return { entities, jobs: [] }
}

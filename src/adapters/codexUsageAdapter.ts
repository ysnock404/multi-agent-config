import { CodexUsage, type CodexUsageBreakdown, type CodexUsageTotals, type Entity } from '@/ontology'
import { fs, join, type DirEntry } from './fs'
import type { Location } from './paths'

type DailyMap = Map<string, CodexUsageTotals>
type BreakdownMap = Map<string, Map<string, CodexUsageTotals>>

const zeroTotals = (): CodexUsageTotals => ({
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  reasoningOutputTokens: 0,
  totalTokens: 0,
})

const addTotals = (target: CodexUsageTotals, delta: CodexUsageTotals): void => {
  target.inputTokens += delta.inputTokens
  target.cachedInputTokens += delta.cachedInputTokens
  target.outputTokens += delta.outputTokens
  target.reasoningOutputTokens += delta.reasoningOutputTokens
  target.totalTokens += delta.totalTokens
}

const clampDelta = (next: number, prev: number): number =>
  next >= prev ? next - prev : next

const totalsDelta = (
  prev: CodexUsageTotals | null,
  next: CodexUsageTotals,
  lastUsage: CodexUsageTotals | null,
): CodexUsageTotals => {
  if (lastUsage) return lastUsage
  if (!prev) return next
  return {
    inputTokens: clampDelta(next.inputTokens, prev.inputTokens),
    cachedInputTokens: clampDelta(next.cachedInputTokens, prev.cachedInputTokens),
    outputTokens: clampDelta(next.outputTokens, prev.outputTokens),
    reasoningOutputTokens: clampDelta(next.reasoningOutputTokens, prev.reasoningOutputTokens),
    totalTokens: clampDelta(next.totalTokens, prev.totalTokens),
  }
}

const numberField = (obj: any, key: string): number =>
  typeof obj?.[key] === 'number' ? obj[key] : 0

const parseTotals = (obj: any): CodexUsageTotals | null => {
  if (!obj || typeof obj !== 'object') return null
  const inputTokens = numberField(obj, 'input_tokens')
  const cachedInputTokens = numberField(obj, 'cached_input_tokens')
  const outputTokens = numberField(obj, 'output_tokens')
  const reasoningOutputTokens = numberField(obj, 'reasoning_output_tokens')
  const totalTokens =
    numberField(obj, 'total_tokens') ||
    inputTokens + cachedInputTokens + outputTokens + reasoningOutputTokens
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningOutputTokens,
    totalTokens,
  }
}

const dateKey = (value: Date): string => {
  const y = value.getFullYear()
  const m = String(value.getMonth() + 1).padStart(2, '0')
  const d = String(value.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const parseDateKey = (timestamp: unknown): string | null => {
  if (typeof timestamp !== 'string') return null
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return null
  return dateKey(date)
}

const daysAgo = (key: string, today: Date): number => {
  const day = new Date(`${key}T00:00:00`)
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.floor((base.getTime() - day.getTime()) / 86_400_000)
}

const sumRange = (daily: DailyMap, today: Date, days: number): CodexUsageTotals => {
  const out = zeroTotals()
  for (const [key, totals] of daily) {
    const age = daysAgo(key, today)
    if (age >= 0 && age < days) addTotals(out, totals)
  }
  return out
}

const addBreakdown = (
  breakdown: BreakdownMap,
  day: string,
  key: string,
  delta: CodexUsageTotals,
): void => {
  const daily = breakdown.get(day) ?? new Map<string, CodexUsageTotals>()
  const totals = daily.get(key) ?? zeroTotals()
  addTotals(totals, delta)
  daily.set(key, totals)
  breakdown.set(day, daily)
}

const buildBreakdown = (
  breakdown: BreakdownMap,
  today: Date,
  days: number,
  limit = 8,
): CodexUsageBreakdown[] => {
  const merged = new Map<string, CodexUsageTotals>()
  for (const [day, daily] of breakdown) {
    const age = daysAgo(day, today)
    if (age < 0 || age >= days) continue
    for (const [key, totals] of daily) {
      const current = merged.get(key) ?? zeroTotals()
      addTotals(current, totals)
      merged.set(key, current)
    }
  }
  return [...merged.entries()]
    .map(([key, totals]) => ({ key, totals }))
    .sort((a, b) => b.totals.totalTokens - a.totals.totalTokens)
    .slice(0, limit)
}

const shouldIncludeProject = (loc: Location, cwd: string | null): boolean =>
  loc.scope.type === 'user' || cwd === loc.root

export const readCodexUsage = async (
  loc: Location,
  home: string,
): Promise<Entity<CodexUsage>[]> => {
  const sessionsPath = join(home, '.codex', 'sessions')
  const sessionsDirExists = await fs.pathExists(sessionsPath)
  const today = new Date()

  let sessionsScanned = 0
  let tokenEventsScanned = 0
  let turnEventsScanned = 0
  const daily: DailyMap = new Map()
  const byModel: BreakdownMap = new Map()
  const byProject: BreakdownMap = new Map()

  if (sessionsDirExists) {
    const entries = (await fs.listDirRecursive(sessionsPath, 12)).filter(
      (entry: DirEntry) => entry.is_file && entry.name.endsWith('.jsonl'),
    )

    for (const entry of entries) {
      sessionsScanned++
      const raw = await fs.readText(entry.path).catch(() => '')
      let currentModel: string | null = null
      let currentCwd: string | null = null
      let previousTotal: CodexUsageTotals | null = null

      for (const line of raw.split('\n')) {
        if (!line.trim()) continue
        try {
          const obj = JSON.parse(line)
          if (obj.type === 'turn_context') {
            turnEventsScanned++
            currentModel =
              typeof obj.payload?.model === 'string' ? obj.payload.model : currentModel
            currentCwd =
              typeof obj.payload?.cwd === 'string' ? obj.payload.cwd : currentCwd
            continue
          }
          if (obj.type === 'session_meta') {
            currentCwd =
              typeof obj.payload?.cwd === 'string' ? obj.payload.cwd : currentCwd
            continue
          }
          if (obj.type !== 'event_msg' || obj.payload?.type !== 'token_count') continue

          tokenEventsScanned++
          const day = parseDateKey(obj.timestamp)
          const nextTotal = parseTotals(obj.payload?.info?.total_token_usage)
          if (!day || !nextTotal) continue

          const lastUsage = parseTotals(obj.payload?.info?.last_token_usage)
          const delta = totalsDelta(previousTotal, nextTotal, lastUsage)
          previousTotal = nextTotal

          if (!shouldIncludeProject(loc, currentCwd)) continue

          const total = daily.get(day) ?? zeroTotals()
          addTotals(total, delta)
          daily.set(day, total)

          if (currentModel) addBreakdown(byModel, day, currentModel, delta)
          if (currentCwd) addBreakdown(byProject, day, currentCwd, delta)
        } catch {}
      }
    }
  }

  const value = CodexUsage.parse({
    name: loc.scope.type === 'project' ? 'Project Usage' : 'Local Usage',
    sessionsPath,
    sessionsDirExists,
    sessionsScanned,
    tokenEventsScanned,
    turnEventsScanned,
    today: daily.get(dateKey(today)) ?? zeroTotals(),
    last7: sumRange(daily, today, 7),
    last30: sumRange(daily, today, 30),
    byModelLast30: buildBreakdown(byModel, today, 30),
    byProjectLast30: buildBreakdown(byProject, today, 30),
  })

  return [{
    id: `codexUsage:${loc.scope.type === 'user' ? 'user' : loc.scope.projectId}`,
    kind: 'codexUsage',
    scope: loc.scope,
    path: sessionsPath,
    value,
    origin: value,
    raw: JSON.stringify(value),
  }]
}

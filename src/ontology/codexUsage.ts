import { z } from 'zod'

export const CodexUsageTotals = z.object({
  inputTokens: z.number().default(0),
  cachedInputTokens: z.number().default(0),
  outputTokens: z.number().default(0),
  reasoningOutputTokens: z.number().default(0),
  totalTokens: z.number().default(0),
})
export type CodexUsageTotals = z.infer<typeof CodexUsageTotals>

export const CodexUsageBreakdown = z.object({
  key: z.string(),
  totals: CodexUsageTotals,
})
export type CodexUsageBreakdown = z.infer<typeof CodexUsageBreakdown>

export const CodexUsage = z.object({
  name: z.string(),
  sessionsPath: z.string(),
  sessionsDirExists: z.boolean(),
  sessionsScanned: z.number(),
  tokenEventsScanned: z.number(),
  turnEventsScanned: z.number(),
  today: CodexUsageTotals,
  last7: CodexUsageTotals,
  last30: CodexUsageTotals,
  byModelLast30: z.array(CodexUsageBreakdown).default([]),
  byProjectLast30: z.array(CodexUsageBreakdown).default([]),
})
export type CodexUsage = z.infer<typeof CodexUsage>

export const emptyCodexUsage = (): CodexUsage => ({
  name: 'Local Usage',
  sessionsPath: '',
  sessionsDirExists: false,
  sessionsScanned: 0,
  tokenEventsScanned: 0,
  turnEventsScanned: 0,
  today: {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
  },
  last7: {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
  },
  last30: {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
  },
  byModelLast30: [],
  byProjectLast30: [],
})

import { emptyCodexUsage, type CodexUsage, type CodexUsageBreakdown, type CodexUsageTotals } from '@/ontology'
import { Field, FilePath } from '@/ui-primitives'
import type { UiDescriptor } from './types'

const fmt = (n: number): string =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}m`
    : n >= 1_000
      ? `${(n / 1_000).toFixed(1)}k`
      : String(n)

const StatCard = ({ label, totals }: { label: string; totals: CodexUsageTotals }) => (
  <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-4">
    <div className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</div>
    <div className="mt-1 text-2xl font-semibold text-zinc-100">{fmt(totals.totalTokens)}</div>
    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-zinc-500">
      <span>Input {fmt(totals.inputTokens)}</span>
      <span>Cached {fmt(totals.cachedInputTokens)}</span>
      <span>Output {fmt(totals.outputTokens)}</span>
      <span>Reasoning {fmt(totals.reasoningOutputTokens)}</span>
    </div>
  </div>
)

const Breakdown = ({ title, rows }: { title: string; rows: CodexUsageBreakdown[] }) => (
  <Field label={title}>
    {rows.length === 0 ? (
      <div className="text-sm text-zinc-500">No token events in the last 30 days.</div>
    ) : (
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.key} className="rounded border border-zinc-800 bg-zinc-950/30 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="truncate text-sm text-zinc-300" title={row.key}>{row.key}</div>
              <div className="font-mono text-xs text-zinc-400">{fmt(row.totals.totalTokens)}</div>
            </div>
            <div className="mt-1 text-xs text-zinc-600">
              input {fmt(row.totals.inputTokens)} · cached {fmt(row.totals.cachedInputTokens)} · output {fmt(row.totals.outputTokens)}
            </div>
          </div>
        ))}
      </div>
    )}
  </Field>
)

export const codexUsageDescriptor: UiDescriptor<CodexUsage> = {
  kind: 'codexUsage',
  newLabel: 'Codex Usage',
  newPromptLabel: 'Usage',
  newDefault: () => emptyCodexUsage(),
  listLabel: (v) => v.name,
  listSublabel: (v) => `${v.sessionsScanned} sessions · ${v.tokenEventsScanned} token events`,
  headerTitle: (v) => v.name,
  headerSubtitle: (v) => v.sessionsPath,
  Editor: ({ value }) => (
    <div className="@container space-y-5">
      <Field label="Sessions Path">
        <FilePath path={value.sessionsPath} className="text-sm text-zinc-400 break-all" />
      </Field>

      <div className="grid grid-cols-1 gap-3 @[720px]:grid-cols-3">
        <StatCard label="Today" totals={value.today} />
        <StatCard label="Last 7 Days" totals={value.last7} />
        <StatCard label="Last 30 Days" totals={value.last30} />
      </div>

      <Field label="Scan">
        <div className="grid grid-cols-1 gap-2 text-sm text-zinc-400 @[520px]:grid-cols-3">
          <div>{value.sessionsDirExists ? 'Sessions directory found' : 'Sessions directory missing'}</div>
          <div>{value.sessionsScanned} sessions scanned</div>
          <div>{value.turnEventsScanned} turn contexts</div>
        </div>
      </Field>

      <Breakdown title="Models Last 30 Days" rows={value.byModelLast30} />
      <Breakdown title="Projects Last 30 Days" rows={value.byProjectLast30} />
    </div>
  ),
}

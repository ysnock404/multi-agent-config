import { z } from 'zod'

export const CodexConfig = z.object({
  name: z.string().min(1),
  body: z.string().default(''),
})
export type CodexConfig = z.infer<typeof CodexConfig>

export const emptyCodexConfig = (name = 'config.toml'): CodexConfig => ({
  name,
  body: '',
})

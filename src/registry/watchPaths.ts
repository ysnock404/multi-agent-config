import type { Project, ProviderId, Scope } from '@/ontology'
import { join } from '@/adapters'

export const watchTargetsFor = (
  scope: Scope,
  home: string,
  projects: Project[],
  provider: ProviderId = 'claude',
): string[] => {
  if (provider === 'codex') {
    if (scope.type === 'user') {
      return [join(home, '.codex')]
    }
    const project = projects.find((p) => p.id === scope.projectId)
    return project ? [join(project.path, '.codex'), join(home, '.codex', 'sessions')] : []
  }
  if (scope.type === 'user') {
    return [join(home, '.claude'), join(home, '.claude.json')]
  }
  const project = projects.find((p) => p.id === scope.projectId)
  if (!project) return []
  return [join(project.path, '.claude'), join(project.path, '.mcp.json')]
}

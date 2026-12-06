import type { Project, Workspace } from './workspace.ts'

export type BuildTarget = Project & { build: NonNullable<Project['build']> }

export function buildTarget(workspace: Workspace): BuildTarget | undefined {
  const candidates = /\.vbg$/i.test(workspace.path)
    ? workspace.projects.filter(p => p.startup) : workspace.projects
  const project = candidates[0]
  if (candidates.length !== 1 || !project.build) return
  return { ...project, build: project.build }
}

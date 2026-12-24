import type { DecisionTreeData } from '@/types/database.types'

export type GuideScope = 'general' | 'model-specific' | 'unknown'
export type JobOutcome = 'unconfirmed' | 'resolved' | 'needs-mechanic'
export interface DiagnosticJob {
  history: string[]
  observations: Record<string, string>
  outcome: JobOutcome
  outcomeNote: string
  startedAt: string
  updatedAt: string
  revision: string
  photo?: string
}

export function jobKey(guideId: string, bikeId?: string): string {
  return `crankdoc:job:v1:${guideId}:${bikeId ?? 'general'}`
}

/** Revision fingerprint prevents silently resuming a different version of a guide. */
export function guideRevision(data: DecisionTreeData): string {
  let hash = 2166136261
  for (const char of JSON.stringify(data)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return (hash >>> 0).toString(16)
}
export function newJob(data: DecisionTreeData): DiagnosticJob {
  const now = new Date().toISOString()
  return { history: ['start'], observations: {}, outcome: 'unconfirmed', outcomeNote: '', startedAt: now, updatedAt: now, revision: guideRevision(data) }
}
export function restoreJob(raw: string | null, data: DecisionTreeData): DiagnosticJob | null {
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as Partial<DiagnosticJob>
    const nodes = new Map(data.nodes.map(node => [node.id, node]))
    const path = stored.history
    if (stored.revision !== guideRevision(data) || !Array.isArray(path) || path[0] !== 'start' || path.length > 500) return null
    if (!path.every((id, index) => {
      const node = nodes.get(id)
      if (!node) return false
      if (!index) return true
      const prior = nodes.get(path[index - 1])
      return prior?.type === 'question' ? prior.options?.some(option => option.next === id) === true : prior?.type === 'check' && prior.next === id
    })) return null
    const observations: Record<string,string> = {}
    if (stored.observations && typeof stored.observations === 'object') {
      for (const id of path) {
        const value = stored.observations[id]
        if (typeof value === 'string') observations[id] = value.slice(0, 2000)
      }
    }
    const validDate = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value))
    const outcome = stored.outcome === 'resolved' || stored.outcome === 'needs-mechanic' ? stored.outcome : 'unconfirmed'
    const photo = typeof stored.photo === 'string' && stored.photo.length <= 450000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(stored.photo) ? stored.photo : undefined
    return { ...newJob(data), history: path, observations, outcome, photo, outcomeNote: typeof stored.outcomeNote === 'string' ? stored.outcomeNote.slice(0,2000) : '', startedAt: validDate(stored.startedAt) ? stored.startedAt! : new Date().toISOString(), updatedAt: validDate(stored.updatedAt) ? stored.updatedAt! : new Date().toISOString() }
  } catch { return null }
}
export function buildJobReport(job: DiagnosticJob, data: DecisionTreeData, title: string, guideScope: GuideScope, bikeName?: string): string {
  // The guide association determines scope, never the rider's selected bike.
  const scopeText = guideScope === 'general'
    ? 'General troubleshooting; the bike is context only, not an exact-model procedure.'
    : guideScope === 'model-specific'
      ? bikeName
        ? 'Model-specific guide for the listed bike; verify the exact variant and specifications.'
        : 'Model-specific guide; model name unavailable, verify applicability before use.'
      : 'Not established; verify applicability before use.'
  const lines = ['CrankDoc diagnostic job card', `Guide: ${title}`, `Guide scope: ${scopeText}`, `Bike: ${bikeName ?? 'Not specified'}`, `Started: ${job.startedAt}`, `Updated: ${job.updatedAt}`, '']
  const byId = new Map(data.nodes.map(node => [node.id, node]))
  job.history.forEach((id, index) => {
    const node = byId.get(id)
    if (!node) return
    lines.push(`${index+1}. ${node.text}`)
    const next = job.history[index+1]
    const answer = node.options?.find(option => option.next === next)?.text
    if (answer) lines.push(`   Answer: ${answer}`)
    if (job.observations[id]) lines.push(`   Observation: ${job.observations[id]}`)
    if (node.type === 'solution') {
      if (node.warning) lines.push(`   Warning: ${node.warning}`)
      if (node.action) lines.push(`   Suggested next action (not independently confirmed): ${node.action}`)
    }
  })
  lines.push('', `Rider-reported outcome: ${job.outcome === 'resolved' ? 'Rider reports issue resolved' : job.outcome === 'needs-mechanic' ? 'Needs professional assessment' : 'Not confirmed'}`, job.outcomeNote, job.photo ? 'A local photo is attached to this job; download it separately from CrankDoc.' : '', '', 'This is a user-recorded troubleshooting log, not a certified diagnosis or assessment of roadworthiness. Verify all readings, model-specific specifications and procedures with a qualified mechanic.')
  return lines.join('\n')
}

import { guideRevision, restoreJob, type DiagnosticJob, type GuideScope, type JobOutcome } from '@/lib/diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'

export type ResultCode = 'unauthorized' | 'invalid' | 'not_found' | 'conflict' | 'unavailable'
export type Failed = { ok: false; error: string; code: ResultCode }
export type Result<T> = { ok: true; data: T } | Failed
export type GarageBike = { id: string; catalogueBikeId: string | null; make: string; model: string; year: number | null; nickname: string; createdAt: string }
export type GarageBikeInput = { catalogueBikeId: string | null; make?: string; model?: string; year?: number | null; nickname?: string }
export type SyncedDiagnosticJob = { id: string; garageBikeId: string | null; catalogueBikeId: string | null; guideId: string; title: string; bikeName: string | null; guideScope: GuideScope; job: DiagnosticJob; revision: number; updatedAt: string; startedAt: string }
export type DiagnosticArchive = { schemaVersion: 1; exportedAt: string; record: SyncedDiagnosticJob; notice: string }
export type SyncedJobSummary = Omit<SyncedDiagnosticJob, 'job'> & { outcome: JobOutcome; steps: number }
export type WorkspaceResult = { ok: true; ownerId: string; bikes: GarageBike[]; jobs: SyncedJobSummary[] } | Failed
export type CreateSyncedJobInput = { garageBikeId: string | null; guideId: string; catalogueBikeId: string | null; job?: DiagnosticJob; requestId?: string }
export const fail = (code: ResultCode, error: string): Failed => ({ ok: false, code, error })
export const success = <T>(data: T): Result<T> => ({ ok: true, data })
export const isUuid = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
export const nullableId = (id: unknown): id is string | null => id === null || isUuid(id)

/** Validate data from a client or database against the current authoritative guide. Reject invalid content instead of silently truncating it. */
export function validateSyncedJob(value: unknown, tree: DecisionTreeData): Result<DiagnosticJob> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('invalid', 'Invalid diagnostic progress.')
  const raw = value as Partial<DiagnosticJob>
  if (raw.revision !== guideRevision(tree)) return fail('conflict', 'This guide has changed. Start a new diagnosis with the current guide; your saved record is not overwritten.')
  if (!Array.isArray(raw.history) || !raw.history.length || raw.history.length > 500 || !raw.history.every(id => typeof id === 'string')) return fail('invalid', 'Invalid diagnosis steps.')
  if (!raw.observations || typeof raw.observations !== 'object' || Array.isArray(raw.observations) || Object.entries(raw.observations).some(([id, note]) => !raw.history?.includes(id) || typeof note !== 'string' || note.length > 2000)) return fail('invalid', 'Invalid observations.')
  if (typeof raw.outcomeNote !== 'string' || raw.outcomeNote.length > 2000 || !(raw.outcome === 'unconfirmed' || raw.outcome === 'resolved' || raw.outcome === 'needs-mechanic')) return fail('invalid', 'Invalid diagnostic outcome.')
  if (raw.photo !== undefined && (typeof raw.photo !== 'string' || raw.photo.length > 450000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(raw.photo))) return fail('invalid', 'Use a supported JPEG photo up to the allowed size.')
  if (typeof raw.startedAt !== 'string' || !Number.isFinite(Date.parse(raw.startedAt)) || typeof raw.updatedAt !== 'string' || !Number.isFinite(Date.parse(raw.updatedAt))) return fail('invalid', 'Invalid diagnostic dates.')
  // restoreJob verifies every edge in the path against authoritative tree data.
  const clean = restoreJob(JSON.stringify(raw), tree)
  if (!clean) return fail('invalid', 'These steps do not form a valid path through this guide.')
  return success(clean)
}

/** Export an older record without consulting or pretending to validate a later guide edition. */
export function archiveProgress(value: unknown): Result<DiagnosticJob> {
  const invalid = () => fail('invalid','The saved diagnostic record is damaged and cannot be exported safely.')
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  const raw = value as Partial<DiagnosticJob>
  const path = raw.history
  if (!Array.isArray(path) || path.length<1 || path.length>500 || path[0]!=='start' || path.some(id=>typeof id!=='string' || id.length<1 || id.length>200 || /[\x00-\x1f\x7f]/.test(id))) return invalid()
  if (typeof raw.revision!=='string' || !/^[a-f0-9]{1,8}$/.test(raw.revision)) return invalid()
  if (!raw.observations || typeof raw.observations!=='object' || Array.isArray(raw.observations)) return invalid()
  const entries = Object.entries(raw.observations)
  if(entries.length>500 || entries.some(([id,note])=>!path.includes(id) || typeof note!=='string' || note.length>2000)) return invalid()
  if (typeof raw.outcomeNote!=='string' || raw.outcomeNote.length>2000 || !(raw.outcome==='unconfirmed' || raw.outcome==='resolved' || raw.outcome==='needs-mechanic')) return invalid()
  if (typeof raw.startedAt!=='string' || raw.startedAt.length>64 || !Number.isFinite(Date.parse(raw.startedAt)) || typeof raw.updatedAt!=='string' || raw.updatedAt.length>64 || !Number.isFinite(Date.parse(raw.updatedAt))) return invalid()
  if (raw.photo!==undefined && (typeof raw.photo!=='string' || raw.photo.length>450000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(raw.photo))) return invalid()
  return success({history:[...path],observations:Object.fromEntries(entries),outcome:raw.outcome,outcomeNote:raw.outcomeNote,revision:raw.revision,startedAt:raw.startedAt,updatedAt:raw.updatedAt,...(raw.photo===undefined?{}:{photo:raw.photo})})
}

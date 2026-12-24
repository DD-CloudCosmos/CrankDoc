'use server'

import { randomUUID } from 'node:crypto'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
import { nativeWorkspace,nativeSaveBike,nativeDeleteBike,nativeCreateJob,nativeLoadJob,nativeSaveJob,nativeDeleteJob,nativeArchiveJob } from '@/lib/gcp/workspace-repository'
import { accountsAvailable, ACCOUNT_UNAVAILABLE } from '@/lib/accountAvailability'
import { getAccount, type AccountContext } from '@/lib/account'
import { newJob, type DiagnosticJob } from '@/lib/diagnosticJob'
import { fail, success, isUuid, nullableId, validateSyncedJob, archiveProgress, type DiagnosticArchive, type Result, type GarageBike, type GarageBikeInput, type SyncedDiagnosticJob, type SyncedJobSummary, type WorkspaceResult, type CreateSyncedJobInput } from '@/lib/syncedGarage'
import type { Database, DecisionTreeData, Json } from '@/types/database.types'

type BikeRow = Database['public']['Tables']['garage_bikes']['Row']
type JobRow = Database['public']['Tables']['synced_diagnostic_jobs']['Row']
const bikeColumns = 'id,owner_id,motorcycle_id,make,model,year,nickname,created_at' as const
const summaryColumns = 'id,owner_id,garage_bike_id,catalogue_bike_id,guide_id,title,bike_name,guide_scope,revision,started_at,updated_at,outcome,steps' as const
const jobColumns = `${summaryColumns},progress` as const
const unavailable = () => fail('unavailable', 'Could not reach your garage. Please try again.')
const unauthorized = () => accountsAvailable() ? fail('unauthorized', 'Sign in again to access your own garage.') : fail('unavailable',ACCOUNT_UNAVAILABLE)
const notFound = () => fail('not_found', 'This item is unavailable in your garage.')
const conflict = () => fail('conflict', 'This diagnosis changed on another device. Reload it before saving again.')

async function owner(expectedOwner?: string): Promise<AccountContext | null> {
  if (!accountsAvailable()) return null
  const account = await getAccount()
  return account && (expectedOwner === undefined || account.userId === expectedOwner) ? account : null
}
async function requiredOwner(expectedOwner: string): Promise<AccountContext | null> {
  return typeof expectedOwner === 'string' && expectedOwner.length > 0 ? owner(expectedOwner) : null
}
function bikeView(row: BikeRow): GarageBike {
  return { id: row.id, catalogueBikeId: row.motorcycle_id, make: row.make, model: row.model, year: row.year, nickname: row.nickname, createdAt: row.created_at }
}
function summaryView(row: Omit<JobRow,'progress'>): SyncedJobSummary {
  return { id: row.id, garageBikeId: row.garage_bike_id, catalogueBikeId: row.catalogue_bike_id, guideId: row.guide_id, title: row.title, bikeName: row.bike_name, guideScope: row.guide_scope, revision: row.revision, startedAt: row.started_at, updatedAt: row.updated_at, outcome: row.outcome, steps: row.steps }
}
function jobView(row: JobRow, job: DiagnosticJob): SyncedDiagnosticJob {
  const { outcome: _outcome, steps: _steps, ...summary } = summaryView(row)
  // Outcome and steps are available within the validated job itself.
  void _outcome; void _steps
  return { ...summary, job }
}
function asJson(job: DiagnosticJob): Json { return JSON.parse(JSON.stringify(job)) as Json }
async function loadGuide(account: AccountContext, guideId: string) {
  const result = await account.client.from('diagnostic_trees').select('id,title,motorcycle_id,tree_data').eq('id',guideId).maybeSingle()
  if (result.error) return unavailable()
  if (!result.data) return fail('not_found','This diagnostic guide is unavailable.')
  const tree = result.data.tree_data as unknown as DecisionTreeData
  if (!tree || !Array.isArray(tree.nodes) || !tree.nodes.some(node => node.id === 'start')) return fail('invalid','This guide cannot be used right now.')
  return success({ ...result.data, tree })
}
async function loadBike(account: AccountContext, id: string): Promise<Result<BikeRow>> {
  const result = await account.client.from('garage_bikes').select(bikeColumns).eq('owner_id',account.userId).eq('id',id).maybeSingle()
  if (result.error) return unavailable()
  return result.data && result.data.owner_id === account.userId ? success(result.data) : notFound()
}
async function loadRow(account: AccountContext, id: string): Promise<Result<JobRow>> {
  const result = await account.client.from('synced_diagnostic_jobs').select(jobColumns).eq('owner_id',account.userId).eq('id',id).maybeSingle()
  if (result.error) return unavailable()
  return result.data && result.data.owner_id === account.userId ? success(result.data) : notFound()
}
function bikeName(bike: Pick<BikeRow,'make'|'model'|'year'|'nickname'>): string {
  const label = `${bike.make} ${bike.model}${bike.year ? ` · ${bike.year}` : ''}`
  return bike.nickname ? `${bike.nickname} · ${label}` : label
}
function cleanText(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.trim().length <= limit && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : null
}
async function bikeValues(account: AccountContext, input: GarageBikeInput) {
  if (!input || !nullableId(input.catalogueBikeId)) return fail('invalid','Choose a valid model or add your own bike.')
  const year = input.year ?? null
  if (year !== null && (!Number.isInteger(year) || year < 1885 || year > 2100)) return fail('invalid','Enter a valid model year.')
  const nickname = cleanText(input.nickname ?? '',80)
  if (nickname === null) return fail('invalid','Nickname must be 80 characters or fewer.')
  let make = cleanText(input.make ?? '',120), model = cleanText(input.model ?? '',120)
  if (input.catalogueBikeId) {
    const result = await account.client.from('motorcycles').select('id,make,model,year_start,year_end').eq('id',input.catalogueBikeId).maybeSingle()
    if (result.error) return unavailable()
    if (!result.data) return fail('not_found','That catalogue model is no longer available.')
    const catalog = result.data
    if (year !== null && (year < catalog.year_start || (catalog.year_end !== null && year > catalog.year_end))) return fail('invalid','That year is outside this catalogue model’s listed range. Choose the correct generation or add it manually.')
    make = cleanText(catalog.make,120); model = cleanText(catalog.model,120)
  }
  if (!make || !model) return fail('invalid','Enter a make and model.')
  return success({ motorcycle_id: input.catalogueBikeId, make, model, year, nickname })
}

export async function getSyncedWorkspace(expectedOwner?: string): Promise<WorkspaceResult> {
  if(nativeReferenceEnabled())return nativeWorkspace(expectedOwner)
  try {
    const account = await owner(expectedOwner)
    if (!account) return unauthorized()
    const [bikes,jobs] = await Promise.all([
      account.client.from('garage_bikes').select(bikeColumns).eq('owner_id',account.userId).order('created_at',{ascending:false}),
      account.client.from('synced_diagnostic_jobs').select(summaryColumns).eq('owner_id',account.userId).order('updated_at',{ascending:false}).limit(100),
    ])
    if (bikes.error || jobs.error) return unavailable()
    return { ok:true,ownerId:account.userId,bikes:(bikes.data ?? []).filter(row=>row.owner_id===account.userId).map(bikeView),jobs:(jobs.data ?? []).filter(row=>row.owner_id===account.userId).map(summaryView) }
  } catch { return unavailable() }
}
export async function addGarageBike(input: GarageBikeInput, expectedOwner: string): Promise<Result<GarageBike>> {
  if(nativeReferenceEnabled())return nativeSaveBike(null,input,expectedOwner)
  try {
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const values = await bikeValues(account,input); if (!values.ok) return values
    const result = await account.client.from('garage_bikes').insert({ ...values.data,id:randomUUID(),owner_id:account.userId }).select(bikeColumns).single()
    if (result.error || result.data?.owner_id !== account.userId) return unavailable()
    return success(bikeView(result.data))
  } catch { return unavailable() }
}
export async function updateGarageBike(id: string,input: GarageBikeInput,expectedOwner: string): Promise<Result<GarageBike>> {
  if(nativeReferenceEnabled())return nativeSaveBike(id,input,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const existing = await loadBike(account,id); if (!existing.ok) return existing
    const values = await bikeValues(account,input); if (!values.ok) return values
    // Historical diagnostic records keep their own model and name snapshot.
    const result = await account.client.from('garage_bikes').update(values.data).eq('id',id).eq('owner_id',account.userId).select(bikeColumns).maybeSingle()
    if (result.error) return unavailable()
    return result.data && result.data.owner_id===account.userId ? success(bikeView(result.data)) : notFound()
  } catch { return unavailable() }
}
export async function deleteGarageBike(id:string,expectedOwner:string): Promise<Result<{id:string}>> {
  if(nativeReferenceEnabled())return nativeDeleteBike(id,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const result = await account.client.from('garage_bikes').delete().eq('id',id).eq('owner_id',account.userId).select('id,owner_id').maybeSingle()
    if (result.error?.code==='23503') return fail('conflict','This bike has saved diagnostic jobs. Delete those jobs first to remove the bike.')
    if (result.error) return unavailable()
    return result.data && result.data.owner_id===account.userId ? success({id:result.data.id}) : notFound()
  } catch { return unavailable() }
}

export async function createSyncedDiagnosticJob(input:CreateSyncedJobInput,expectedOwner:string): Promise<Result<SyncedDiagnosticJob>> {
  if(nativeReferenceEnabled())return nativeCreateJob(input,expectedOwner)
  try {
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    if (!input || !isUuid(input.guideId) || !nullableId(input.garageBikeId) || !nullableId(input.catalogueBikeId) || (input.requestId !== undefined && !isUuid(input.requestId))) return fail('invalid','Choose a valid guide and bike context.')
    const id = input.requestId ?? randomUUID()
    // Stable client request id makes retries and deliberate local imports idempotent.
    if (input.requestId) {
      const existing = await loadRow(account,id)
      if (existing.ok) {
        if (existing.data.guide_id!==input.guideId || existing.data.garage_bike_id!==input.garageBikeId || (input.catalogueBikeId!==null && existing.data.catalogue_bike_id!==input.catalogueBikeId)) return fail('conflict','This request already created a different diagnosis.')
        return await loadSyncedDiagnosticJob(id,expectedOwner)
      }
      if (existing.code!=='not_found') return existing
    }
    const guide = await loadGuide(account,input.guideId); if (!guide.ok) return guide
    const guideScope = guide.data.motorcycle_id === null ? 'general' : 'model-specific'
    let catalogueBikeId = input.catalogueBikeId, name: string | null = null
    if (input.garageBikeId) {
      const physical = await loadBike(account,input.garageBikeId); if (!physical.ok) return physical
      if (catalogueBikeId !== null && catalogueBikeId !== physical.data.motorcycle_id) return fail('invalid','The selected catalogue model does not match your bike.')
      catalogueBikeId = physical.data.motorcycle_id; name = bikeName(physical.data)
    }
    if (guideScope==='model-specific' && guide.data.motorcycle_id!==catalogueBikeId) return fail('invalid','This model-specific guide does not match the selected bike. Choose a general guide instead.')
    if (catalogueBikeId && !name) {
      const catalog = await account.client.from('motorcycles').select('make,model').eq('id',catalogueBikeId).maybeSingle()
      if (catalog.error) return unavailable()
      if (!catalog.data) return fail('not_found','That catalogue model is unavailable.')
      name = `${catalog.data.make} ${catalog.data.model}`
    }
    const validated = validateSyncedJob(input.job ?? newJob(guide.data.tree),guide.data.tree); if (!validated.ok) return validated
    const now = new Date().toISOString()
    const progress = {...validated.data,updatedAt:now}
    const result = await account.client.from('synced_diagnostic_jobs').insert({ id,owner_id:account.userId,garage_bike_id:input.garageBikeId,catalogue_bike_id:catalogueBikeId,guide_id:input.guideId,title:guide.data.title,bike_name:name,guide_scope:guideScope,progress:asJson(progress),revision:1,started_at:progress.startedAt,updated_at:now }).select(jobColumns).single()
    if (result.error?.code==='23505' && input.requestId) {
      const existing = await loadRow(account,id)
      if (existing.ok && existing.data.guide_id===input.guideId && existing.data.garage_bike_id===input.garageBikeId && existing.data.catalogue_bike_id===catalogueBikeId) return await loadSyncedDiagnosticJob(id,expectedOwner)
      return fail('conflict','This request is already in use.')
    }
    if (result.error || result.data?.owner_id!==account.userId) return unavailable()
    return success(jobView(result.data,progress))
  } catch { return unavailable() }
}
export async function loadSyncedDiagnosticJob(id:string,expectedOwner:string): Promise<Result<SyncedDiagnosticJob>> {
  if(nativeReferenceEnabled())return nativeLoadJob(id,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const row = await loadRow(account,id); if (!row.ok) return row
    const guide = await loadGuide(account,row.data.guide_id); if (!guide.ok) return guide
    if (guide.data.motorcycle_id !== (row.data.guide_scope==='model-specific' ? row.data.catalogue_bike_id : null)) return fail('conflict','The guide’s model scope has changed. Your saved record is not overwritten.')
    const progress = validateSyncedJob(row.data.progress,guide.data.tree); if (!progress.ok) return progress
    return success(jobView(row.data,progress.data))
  } catch { return unavailable() }
}
export async function saveSyncedDiagnosticJob(id:string,expectedRevision:number,job:DiagnosticJob,expectedOwner:string): Promise<Result<SyncedDiagnosticJob>> {
  if(nativeReferenceEnabled())return nativeSaveJob(id,expectedRevision,job,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || expectedRevision >= 2147483647) return fail('invalid','Invalid saved revision.')
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const row = await loadRow(account,id); if (!row.ok) return row
    if (row.data.revision !== expectedRevision) return conflict()
    const guide = await loadGuide(account,row.data.guide_id); if (!guide.ok) return guide
    if (guide.data.motorcycle_id !== (row.data.guide_scope==='model-specific' ? row.data.catalogue_bike_id : null)) return fail('conflict','The guide’s model scope has changed. Your saved record is not overwritten.')
    const original = validateSyncedJob(row.data.progress,guide.data.tree); if (!original.ok) return original
    const validated = validateSyncedJob(job,guide.data.tree); if (!validated.ok) return validated
    const now = new Date().toISOString(), progress = {...validated.data,startedAt:original.data.startedAt,updatedAt:now}
    // Atomic compare-and-swap: both owner and prior revision must match at UPDATE time.
    const result = await account.client.from('synced_diagnostic_jobs').update({progress:asJson(progress),revision:expectedRevision+1,updated_at:now}).eq('id',id).eq('owner_id',account.userId).eq('revision',expectedRevision).select(jobColumns).maybeSingle()
    if (result.error) return unavailable()
    if (!result.data || result.data.owner_id!==account.userId) return conflict()
    return success(jobView(result.data,progress))
  } catch { return unavailable() }
}
export async function deleteSyncedDiagnosticJob(id:string,expectedOwner:string): Promise<Result<{id:string}>> {
  if(nativeReferenceEnabled())return nativeDeleteJob(id,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const result = await account.client.from('synced_diagnostic_jobs').delete().eq('id',id).eq('owner_id',account.userId).select('id,owner_id').maybeSingle()
    if (result.error) return unavailable()
    return result.data && result.data.owner_id===account.userId ? success({id:result.data.id}) : notFound()
  } catch { return unavailable() }
}

/** Owner-scoped archival export for a record whose authoritative guide may have changed. Never use as resumable progress. */
export async function exportPriorDiagnosticJob(id:string,expectedOwner:string): Promise<Result<DiagnosticArchive>> {
  if(nativeReferenceEnabled())return nativeArchiveJob(id,expectedOwner)
  try {
    if (!isUuid(id)) return notFound()
    const account = await requiredOwner(expectedOwner); if (!account) return unauthorized()
    const row = await loadRow(account,id); if (!row.ok) return row
    const archived = archiveProgress(row.data.progress); if (!archived.ok) return archived
    return success({schemaVersion:1,exportedAt:new Date().toISOString(),record:jobView(row.data,archived.data),notice:'Rider-recorded diagnostic history from the saved guide revision, not validated against the current guide. Not a certified diagnosis or evidence of roadworthiness. Verify all readings and procedures before use.'})
  } catch { return unavailable() }
}

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newJob } from '@/lib/diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'
import { addGarageBike, createSyncedDiagnosticJob, deleteGarageBike, exportPriorDiagnosticJob, getSyncedWorkspace, loadSyncedDiagnosticJob, saveSyncedDiagnosticJob } from './actions'

const OWNER='00000000-0000-0000-0000-000000000001', OTHER='00000000-0000-0000-0000-000000000002', MODEL='00000000-0000-0000-0000-000000000003', GUIDE='00000000-0000-0000-0000-000000000004', REQUEST='00000000-0000-0000-0000-000000000005'
const tree: DecisionTreeData = {nodes:[
  {id:'start',type:'question',text:'Battery?',safety:'green',options:[{text:'Yes',next:'check'},{text:'No',next:'end'}]},
  {id:'check',type:'check',text:'Check',safety:'yellow',next:'end'},
  {id:'end',type:'solution',text:'Inspect',safety:'red'}
]}
const {getAccount} = vi.hoisted(()=>({getAccount:vi.fn()}))
vi.mock('@/lib/account',()=>({getAccount}))

type Row = Record<string, unknown>
function fakeDatabase() {
  const tables: Record<string,Row[]> = {garage_bikes:[],synced_diagnostic_jobs:[],motorcycles:[{id:MODEL,make:'Honda',model:'CB1000R',year_start:2008,year_end:2017}],diagnostic_trees:[{id:GUIDE,title:'No start',motorcycle_id:MODEL,tree_data:tree}]}
  let race = false
  const from = vi.fn((name:string)=>{
    const filters: [string,unknown][] = []; let operation = 'read', values:Row = {}, columns = '', cap = Infinity
    const query = {
      select(c:string){columns=c;return query}, eq(key:string,value:unknown){filters.push([key,value]);return query},order(){return query},limit(n:number){cap=n;return query},
      insert(v:Row){operation='insert';values=v;return query}, update(v:Row){operation='update';values=v;return query},delete(){operation='delete';return query},
      maybeSingle(){return Promise.resolve(execute(true))},single(){return Promise.resolve(execute(true))},then(resolve:(value:unknown)=>void){resolve(execute(false))}
    }
    function execute(single:boolean) {
      const rows=tables[name]
      if(operation==='update'&&race){race=false;rows[0].revision=Number(rows[0].revision)+1}
      let matched=rows.filter(row=>filters.every(([k,v])=>row[k]===v))
      if(operation==='insert'){
        if(rows.some(row=>row.id===values.id)) return {data:null,error:{code:'23505'}}
        const row={created_at:'2026-12-24T00:00:00Z',...values};rows.push(row);matched=[row]
      } else if(operation==='delete') {
        if(name==='garage_bikes'&&tables.synced_diagnostic_jobs.some(row=>matched.some(bike=>bike.id===row.garage_bike_id))) return {data:null,error:{code:'23503'}}
        tables[name]=rows.filter(row=>!matched.includes(row))
      } else if(operation==='update') matched.forEach(row=>Object.assign(row,values))
      if(name==='synced_diagnostic_jobs') matched.forEach(row=>{const progress=row.progress as {history:string[],outcome:string};row.steps=progress.history.length;row.outcome=progress.outcome})
      // Deliberately fake RLS as absent. The action's explicit owner predicate must still protect foreign data.
      const data=matched.slice(0,cap).map(row=>Object.fromEntries(columns.split(',').filter(k=>k in row).map(k=>[k,row[k]])))
      return {data:single?(data[0]??null):data,error:null}
    }
    return query
  })
  return {tables,client:{from},race:()=>{race=true}}
}
let db:ReturnType<typeof fakeDatabase>
beforeEach(()=>{vi.stubEnv('CRANKDOC_ACCOUNTS_ENABLED','true');vi.stubEnv('CRANKDOC_ACCOUNT_BACKEND_URL','https://fake.supabase.test');vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://fake.supabase.test');vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY','fake-key');vi.stubEnv('NEXT_PUBLIC_SITE_URL','http://localhost:3000');vi.stubEnv('VERCEL_ENV','development');db=fakeDatabase();getAccount.mockReset();getAccount.mockImplementation(async()=>({client:db.client,userId:OWNER,email:'owner@example.test'}))})
const input={garageBikeId:null,guideId:GUIDE,catalogueBikeId:MODEL}

describe('owner-scoped synced diagnosis',()=>{
  it('rejects a stale caller owner or missing session before any DB access',async()=>{
    expect(await addGarageBike({catalogueBikeId:MODEL},OTHER)).toMatchObject({ok:false,code:'unauthorized'})
    expect(await createSyncedDiagnosticJob(input,'' )).toMatchObject({ok:false,code:'unauthorized'})
    getAccount.mockResolvedValueOnce(null)
    expect(await getSyncedWorkspace()).toMatchObject({ok:false,code:'unauthorized'})
    expect(db.client.from).not.toHaveBeenCalled()
  })
  it('allows two physical bikes of the same model without merging them',async()=>{
    const a=await addGarageBike({catalogueBikeId:MODEL,nickname:'Blue'},OWNER),b=await addGarageBike({catalogueBikeId:MODEL,nickname:'Red'},OWNER)
    if(!a.ok||!b.ok) throw Error('bike creation failed')
    expect(a.data.id).not.toBe(b.data.id)
    const job=await createSyncedDiagnosticJob({...input,garageBikeId:a.data.id},OWNER)
    expect(job).toMatchObject({ok:true,data:{garageBikeId:a.data.id,bikeName:'Blue · Honda CB1000R'}})
    expect(await deleteGarageBike(a.data.id,OWNER)).toMatchObject({ok:false,code:'conflict'})
    expect(await deleteGarageBike(b.data.id,OWNER)).toMatchObject({ok:true})
  })
  it('enforces explicit owner scope for foreign physical bikes and jobs',async()=>{
    const bike=await addGarageBike({catalogueBikeId:MODEL},OWNER);if(!bike.ok) throw Error('bike creation failed')
    const created=await createSyncedDiagnosticJob({...input,garageBikeId:bike.data.id},OWNER);if(!created.ok) throw Error('job creation failed')
    getAccount.mockResolvedValue({client:db.client,userId:OTHER,email:'other@example.test'})
    expect(await createSyncedDiagnosticJob({...input,garageBikeId:bike.data.id},OTHER)).toMatchObject({ok:false,code:'not_found'})
    expect(await loadSyncedDiagnosticJob(created.data.id,OTHER)).toMatchObject({ok:false,code:'not_found'})
    expect(await saveSyncedDiagnosticJob(created.data.id,1,created.data.job,OTHER)).toMatchObject({ok:false,code:'not_found'})
    expect(await getSyncedWorkspace()).toEqual({ok:true,ownerId:OTHER,bikes:[],jobs:[]})
  })
  it('rejects false model association and invalid history before creating a job',async()=>{
    expect(await createSyncedDiagnosticJob({...input,catalogueBikeId:null},OWNER)).toMatchObject({ok:false,code:'invalid'})
    const invalid={...newJob(tree),history:['start','not-a-node']}
    expect(await createSyncedDiagnosticJob({...input,job:invalid},OWNER)).toMatchObject({ok:false,code:'invalid'})
    expect(db.tables.synced_diagnostic_jobs).toHaveLength(0)
  })
  it('deduplicates explicit import/retry ids and keeps authoritative title/scope',async()=>{
    const one=await createSyncedDiagnosticJob({...input,requestId:REQUEST,job:{...newJob(tree),history:['start','check'],observations:{check:'12.4V'}}},OWNER)
    expect(one).toMatchObject({ok:true,data:{id:REQUEST,title:'No start',guideScope:'model-specific',revision:1,job:{history:['start','check'],observations:{check:'12.4V'}}}})
    expect(await createSyncedDiagnosticJob({...input,requestId:REQUEST},OWNER)).toEqual(one)
    expect(db.tables.synced_diagnostic_jobs).toHaveLength(1)
    const workspace=await getSyncedWorkspace(OWNER)
    expect(workspace).toMatchObject({ok:true,jobs:[{id:REQUEST,steps:2}]})
    if(workspace.ok) expect(workspace.jobs[0]).not.toHaveProperty('job')
  })
  it('increments the revision once and detects stale writes',async()=>{
    const created=await createSyncedDiagnosticJob(input,OWNER);if(!created.ok) throw Error('job creation failed')
    const job={...created.data.job,history:['start','check']}
    expect(await saveSyncedDiagnosticJob(created.data.id,1,job,OWNER)).toMatchObject({ok:true,data:{revision:2,job:{history:job.history}}})
    expect(await saveSyncedDiagnosticJob(created.data.id,1,job,OWNER)).toMatchObject({ok:false,code:'conflict'})
    expect(await loadSyncedDiagnosticJob(created.data.id,OWNER)).toMatchObject({ok:true,data:{revision:2}})
  })
  it('uses atomic CAS even if another device writes after reading',async()=>{
    const created=await createSyncedDiagnosticJob(input,OWNER);if(!created.ok) throw Error('job creation failed')
    db.race()
    expect(await saveSyncedDiagnosticJob(created.data.id,1,{...created.data.job,history:['start','end']},OWNER)).toMatchObject({ok:false,code:'conflict'})
    expect(db.tables.synced_diagnostic_jobs[0].progress).toMatchObject({history:['start']})
  })
  it('does not silently resume nor update a changed guide',async()=>{
    const created=await createSyncedDiagnosticJob(input,OWNER);if(!created.ok) throw Error('job creation failed')
    db.tables.diagnostic_trees[0].tree_data={nodes:[...tree.nodes,{id:'extra',type:'solution',text:'New',safety:'red'}]}
    expect(await loadSyncedDiagnosticJob(created.data.id,OWNER)).toMatchObject({ok:false,code:'conflict'})
    expect(await saveSyncedDiagnosticJob(created.data.id,1,created.data.job,OWNER)).toMatchObject({ok:false,code:'conflict'})
    expect(db.tables.synced_diagnostic_jobs[0].revision).toBe(1)
  })
})
it('blocks garage APIs without explicitly enabling accounts',async()=>{
  vi.stubEnv('CRANKDOC_ACCOUNTS_ENABLED','false')
  expect(await getSyncedWorkspace()).toMatchObject({ok:false,code:'unavailable'})
  expect(await createSyncedDiagnosticJob(input,OWNER)).toMatchObject({ok:false,code:'unavailable'})
  expect(getAccount).not.toHaveBeenCalled();expect(db.client.from).not.toHaveBeenCalled()
})

it('exports prior owner-recorded progress even if its guide changed or disappeared, without consulting the guide',async()=>{
  const job={...newJob(tree),history:['start','check'],observations:{check:'12.4V'},photo:'data:image/jpeg;base64,abcd'}
  const created=await createSyncedDiagnosticJob({...input,job},OWNER);if(!created.ok) throw Error('job creation failed')
  db.tables.diagnostic_trees=[];db.client.from.mockClear()
  const archive=await exportPriorDiagnosticJob(created.data.id,OWNER)
  expect(archive).toMatchObject({ok:true,data:{schemaVersion:1,record:{id:created.data.id,title:'No start',job:{history:job.history,observations:job.observations,photo:job.photo}}}})
  expect(db.client.from.mock.calls.map(call=>call[0])).toEqual(['synced_diagnostic_jobs'])
  if(archive.ok) expect(archive.data.notice).toContain('not validated against the current guide')
  db.client.from.mockClear()
  getAccount.mockResolvedValue({client:db.client,userId:OTHER,email:'other@example.test'})
  expect(await exportPriorDiagnosticJob(created.data.id,OTHER)).toMatchObject({ok:false,code:'not_found'})
  expect(await exportPriorDiagnosticJob(created.data.id,OWNER)).toMatchObject({ok:false,code:'unauthorized'})
})
it('exports only bounded canonical prior-record fields, not unknown raw payload',async()=>{
  const created=await createSyncedDiagnosticJob(input,OWNER);if(!created.ok) throw Error('job creation failed')
  const row=db.tables.synced_diagnostic_jobs[0]
  row.progress={...created.data.job,unexpected:'private provider data'}
  const archive=await exportPriorDiagnosticJob(created.data.id,OWNER)
  expect(archive.ok).toBe(true)
  if(archive.ok) expect(archive.data.record.job).not.toHaveProperty('unexpected')
  row.progress={...created.data.job,photo:'https://external.test/photo.jpg'}
  expect(await exportPriorDiagnosticJob(created.data.id,OWNER)).toMatchObject({ok:false,code:'invalid'})
})

import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useSyncedDiagnosticJob } from './useSyncedDiagnosticJob'
import { saveSyncedDiagnosticJob } from '@/app/garage/actions'
import type { SyncedDiagnosticJob, Result } from '@/lib/syncedGarage'

vi.mock('@/app/garage/actions',()=>({saveSyncedDiagnosticJob:vi.fn()}))
const job={history:['start'],observations:{},outcome:'unconfirmed' as const,outcomeNote:'',startedAt:'2026-12-24T09:00:00Z',updatedAt:'2026-12-24T09:00:00Z',revision:'guide'}
const remote:SyncedDiagnosticJob={id:'case',garageBikeId:null,catalogueBikeId:null,guideId:'guide',title:'Test',bikeName:null,guideScope:'general',job,revision:1,startedAt:job.startedAt,updatedAt:job.updatedAt}
describe('Synced case autosave',()=>{
  beforeEach(()=>vi.resetAllMocks())
  it('queues later edits behind the prior revision and never saves to localStorage',async()=>{
    let first!: (result:Result<SyncedDiagnosticJob>)=>void
    vi.mocked(saveSyncedDiagnosticJob).mockImplementationOnce(()=>new Promise(resolve=>{first=resolve}))
      .mockImplementationOnce(async (_id,rev,submitted)=>({ok:true,data:{...remote,revision:rev+1,job:submitted}}))
    const local=vi.spyOn(Storage.prototype,'setItem')
    const {result,rerender}=renderHook(({current})=>useSyncedDiagnosticJob(remote,'owner',current),{initialProps:{current:job}})
    expect(result.current.status).toBe('synced')
    const firstEdit={...job,observations:{start:'first'}}
    rerender({current:firstEdit})
    await waitFor(()=>expect(saveSyncedDiagnosticJob).toHaveBeenCalledTimes(1))
    const latest={...job,observations:{start:'latest'}}
    rerender({current:latest})
    await act(async()=>first({ok:true,data:{...remote,revision:2,job:firstEdit}}))
    await waitFor(()=>expect(result.current.status).toBe('synced'))
    expect(saveSyncedDiagnosticJob).toHaveBeenLastCalledWith('case',2,latest,'owner')
    expect(local).not.toHaveBeenCalled()
    local.mockRestore()
  })
  it('stops conflict overwrites until a new case load',async()=>{
    vi.mocked(saveSyncedDiagnosticJob).mockResolvedValue({ok:false,code:'conflict',error:'Changed'})
    const {result,rerender}=renderHook(({current})=>useSyncedDiagnosticJob(remote,'owner',current),{initialProps:{current:job}})
    rerender({current:{...job,observations:{start:'first'}}})
    await waitFor(()=>expect(result.current.status).toBe('conflict'))
    rerender({current:{...job,observations:{start:'later'}}})
    act(()=>result.current.retry())
    expect(saveSyncedDiagnosticJob).toHaveBeenCalledTimes(1)
  })
})

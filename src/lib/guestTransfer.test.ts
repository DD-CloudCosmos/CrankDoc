import { beforeEach, describe, expect, it } from 'vitest'
import { exportGuestBackup, parseGuestBackup, planGuestRestore, applyGuestRestore } from './guestTransfer'
import { GARAGE_STORAGE_KEY } from './garage'
import { jobKey, newJob, restoreJob } from './diagnosticJob'
import type { DecisionTreeData } from '@/types/database.types'
const tree:DecisionTreeData={nodes:[{id:'start',type:'question',text:'Question?',safety:'green',options:[{text:'Yes',next:'solution_end'}]},{id:'solution_end',type:'solution',text:'Potential issue',safety:'red',action:'Seek assistance'}]}
const key=jobKey('fixture-guide','fixture-bike')
const raw=JSON.stringify({...newJob(tree),title:'Fictional diagnosis',bikeName:'Fixture',history:['start','solution_end'],observations:{start:'12.4 V'},photo:'data:image/jpeg;base64,AAAA'})
beforeEach(()=>localStorage.clear())
describe('guest migration continuity',()=>{
 it('round-trips an existing guest job and garage onto a different empty origin without any session keys',()=>{
  localStorage.setItem(key,raw)
  localStorage.setItem(GARAGE_STORAGE_KEY,JSON.stringify({bikeIds:['fixture-bike'],skill:'home',onboarded:true}))
  localStorage.setItem('auth-token','private')
  const result=exportGuestBackup(localStorage)
  expect(result.skipped).toBe(0)
  expect(result.backup.entries.map(x=>x.key)).toEqual(expect.arrayContaining([key,GARAGE_STORAGE_KEY]))
  expect(JSON.stringify(result.backup)).not.toContain('auth-token')
  localStorage.clear()
  const plan=planGuestRestore(localStorage,parseGuestBackup(JSON.stringify(result.backup)))
  expect(plan.additions.length).toBe(2)
  expect(applyGuestRestore(localStorage,plan)).toBe(2)
  expect(restoreJob(localStorage.getItem(key),tree)?.observations.start).toBe('12.4 V')
  expect(restoreJob(localStorage.getItem(key),tree)?.photo).toBe('data:image/jpeg;base64,AAAA')
 })
 it('does not replace existing work or change its safety preferences',()=>{
  localStorage.setItem(key,raw)
  const backup=exportGuestBackup(localStorage).backup
  localStorage.setItem(key,JSON.stringify({...newJob(tree),title:'Existing newer record'}))
  const before=localStorage.getItem(key)
  const plan=planGuestRestore(localStorage,backup)
  expect(plan.conflicts).toBe(1)
  expect(applyGuestRestore(localStorage,plan)).toBe(0)
  expect(localStorage.getItem(key)).toBe(before)
 })
 it('rejects unknown keys, duplicate keys and structurally corrupt jobs',()=>{
  const entry={key,raw}
  const bad=(entries:unknown[])=>JSON.stringify({format:'crankdoc-guest-backup',version:1,entries})
  expect(()=>parseGuestBackup(bad([{key:'auth-token',raw:'x'}]))).toThrow()
  expect(()=>parseGuestBackup(bad([entry,entry]))).toThrow()
  expect(()=>parseGuestBackup(bad([{key,raw:'{}'}]))).toThrow()
 })
 it('refuses to proceed if a new record appeared between preview and restore',()=>{
  const backup={format:'crankdoc-guest-backup' as const,version:1 as const,entries:[{key,raw}]}
  const plan=planGuestRestore(localStorage,backup)
  localStorage.setItem(key,'newer')
  expect(()=>applyGuestRestore(localStorage,plan)).toThrow()
  expect(localStorage.getItem(key)).toBe('newer')
 })
 it('keeps stale guide revision safely archived for the existing resume guard',()=>{
  const backup={format:'crankdoc-guest-backup' as const,version:1 as const,entries:[{key,raw}]}
  applyGuestRestore(localStorage,planGuestRestore(localStorage,backup))
  expect(restoreJob(localStorage.getItem(key),{nodes:[...tree.nodes,{id:'changed',type:'solution',text:'New',safety:'green'}]})).toBeNull()
  expect(localStorage.getItem(key)).toBe(raw)
 })
})

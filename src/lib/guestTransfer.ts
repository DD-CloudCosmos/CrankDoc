import { GARAGE_STORAGE_KEY } from './garage'

const FORMAT='crankdoc-guest-backup' as const
const JOB_KEY=/^crankdoc:job:v1:[a-zA-Z0-9-]{1,128}:[a-zA-Z0-9-]{1,128}$/
const ID=/^[a-zA-Z0-9-]{1,128}$/
const NODE_ID=/^[a-zA-Z0-9_-]{1,128}$/
const MAX_ENTRY=2_000_000
export const MAX_BACKUP_BYTES=12_000_000
const MAX_ENTRIES=500
type Entry={key:string;raw:string}
export type GuestBackup={format:typeof FORMAT;version:1;entries:Entry[]}
export type GuestRestorePlan={additions:Entry[];conflicts:number;identical:number}
type GuestStorage=Pick<Storage,'length'|'key'|'getItem'|'setItem'|'removeItem'>
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const keyAllowed=(key:string)=>key===GARAGE_STORAGE_KEY||JOB_KEY.test(key)
const date=(x:unknown)=>typeof x==='string'&&x.length<=40&&Number.isFinite(Date.parse(x))
const safeText=(x:unknown,limit:number)=>typeof x==='string'&&x.length<=limit
function validEntry(entry:unknown):entry is Entry{
 if(!object(entry)||typeof entry.key!=='string'||!keyAllowed(entry.key)||typeof entry.raw!=='string'||entry.raw.length>MAX_ENTRY)return false
 try{
  const v:unknown=JSON.parse(entry.raw)
  if(!object(v))return false
  if(entry.key===GARAGE_STORAGE_KEY)return Array.isArray(v.bikeIds)&&v.bikeIds.length<=500&&v.bikeIds.every(x=>typeof x==='string'&&ID.test(x))&&(v.skill===null||['beginner','home','pro'].includes(String(v.skill)))&&typeof v.onboarded==='boolean'
  if(!Array.isArray(v.history)||v.history.length<1||v.history.length>500||v.history[0]!=='start'||!v.history.every(x=>typeof x==='string'&&NODE_ID.test(x)))return false
  const path=new Set(v.history)
  return typeof v.revision==='string'&&/^[a-f0-9]{1,8}$/.test(v.revision)&&object(v.observations)&&Object.entries(v.observations).every(([k,x])=>path.has(k)&&safeText(x,2000))
   &&typeof v.outcome==='string'&&['unconfirmed','resolved','needs-mechanic'].includes(v.outcome)&&safeText(v.outcomeNote,2000)&&date(v.startedAt)&&date(v.updatedAt)
   &&(v.title===undefined||safeText(v.title,300))&&(v.bikeName===undefined||safeText(v.bikeName,300))&&(v.photo===undefined||typeof v.photo==='string'&&v.photo.length<=450000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v.photo))
 }catch{return false}
}
export function exportGuestBackup(storage:GuestStorage){
 const entries:Entry[]=[];let skipped=0
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i)
  if(!key||!keyAllowed(key))continue
  const entry={key,raw:storage.getItem(key)}
  if(entries.length>=MAX_ENTRIES||!validEntry(entry)){skipped++;continue}
  entries.push(entry)
 }
 const backup:GuestBackup={format:FORMAT,version:1,entries}
 if(new TextEncoder().encode(JSON.stringify(backup)).length>MAX_BACKUP_BYTES)throw Error('Backup exceeds the supported size; original browser records are unchanged.')
 return {backup,skipped}
}
export function parseGuestBackup(raw:string):GuestBackup{
 if(typeof raw!=='string'||raw.length>MAX_BACKUP_BYTES||new TextEncoder().encode(raw).length>MAX_BACKUP_BYTES)throw Error('Invalid or oversized CrankDoc backup')
 const data:unknown=JSON.parse(raw)
 if(!object(data)||data.format!==FORMAT||data.version!==1||!Array.isArray(data.entries)||data.entries.length>MAX_ENTRIES)throw Error('Invalid CrankDoc backup')
 const keys=new Set<string>(),entries:Entry[]=[]
 for(const x of data.entries){if(!validEntry(x)||keys.has(x.key))throw Error('Invalid or duplicated guest record');keys.add(x.key);entries.push({key:x.key,raw:x.raw})}
 return {format:FORMAT,version:1,entries}
}
export function planGuestRestore(storage:GuestStorage,backup:GuestBackup):GuestRestorePlan{
 const vetted=parseGuestBackup(JSON.stringify(backup))
 const plan:GuestRestorePlan={additions:[],conflicts:0,identical:0}
 for(const entry of vetted.entries){
  const existing=storage.getItem(entry.key)
  if(existing===null)plan.additions.push(entry)
  else if(existing===entry.raw)plan.identical++
  else plan.conflicts++
 }
 return plan
}
export function applyGuestRestore(storage:GuestStorage,plan:GuestRestorePlan){
 const entries=parseGuestBackup(JSON.stringify({format:FORMAT,version:1,entries:plan.additions})).entries
 const inserted:Entry[]=[]
 try{
  // Recheck the approved plan, including every absent key, immediately before
  // writing. Never replace a different existing record or alter safety skills.
  if(entries.some(entry=>storage.getItem(entry.key)!==null))throw Error('Guest workspace changed since preview; select the backup again.')
  for(const entry of entries){
   if(storage.getItem(entry.key)!==null)throw Error('Guest workspace changed since preview')
   storage.setItem(entry.key,entry.raw);inserted.push(entry)
  }
  return inserted.length
 }catch(e){
  for(const entry of inserted.reverse())try{if(storage.getItem(entry.key)===entry.raw)storage.removeItem(entry.key)}catch{/* file and preexisting records remain available */}
  throw e
 }
}

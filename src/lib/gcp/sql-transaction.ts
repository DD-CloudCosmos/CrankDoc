import type { PoolClient } from 'pg'
/** Server-only, scoped transaction. Role is a static application choice, never
 * user input; verified UID is a parameter and transaction-local. A rollback
 * failure discards the connection rather than returning contaminated state. */
export type NativeRole='catalogue'|'workspace'|'adminRead'
const roleNames:Record<NativeRole,string>={catalogue:'crankdoc_catalogue',workspace:'crankdoc_workspace',adminRead:'crankdoc_admin_read'}
export type NativeConnection={connect():Promise<Pick<PoolClient,'query'|'release'>>}
export async function inNativeTransaction<T>(pool:NativeConnection,role:NativeRole,uid:string|null,work:(connection:Pick<PoolClient,'query'>)=>Promise<T>):Promise<T> {
  if(!Object.hasOwn(roleNames,role))throw new Error('Invalid database role')
  if(role==='workspace'&&(typeof uid!=='string'||!uid||uid.length>128||uid.includes('\0')))throw new Error('Workspace identity missing')
  const client=await pool.connect()
  let started=false,discard=false
  try {
    await client.query(role==='workspace'?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    started=true
    await client.query('SET LOCAL ROLE '+roleNames[role])
    await client.query("SET LOCAL statement_timeout = '10s'")
    if(role==='workspace')await client.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[uid])
    const result=await work(client)
    await client.query('COMMIT')
    started=false
    return result
  } catch(error) {
    if(started) {
      try {await client.query('ROLLBACK')} catch {discard=true}
    } else discard=true
    throw error
  } finally {client.release(discard)}
}

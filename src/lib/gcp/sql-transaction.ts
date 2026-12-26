import type { PoolClient } from 'pg'
/** Server-only, scoped transaction. Role is a static application choice, never
 * user input; verified UID is a parameter and transaction-local. A rollback
 * failure discards the connection rather than returning contaminated state. */
export type NativeRole='catalogue'|'workspace'|'adminRead'|'erasureRequest'|'erasureStatus'
const roleNames:Record<NativeRole,string>={catalogue:'crankdoc_catalogue',workspace:'crankdoc_workspace',adminRead:'crankdoc_admin_read',erasureRequest:'crankdoc_erasure_request',erasureStatus:'crankdoc_erasure_status'}
export type NativeConnection={connect():Promise<Pick<PoolClient,'query'|'release'>>}
export async function inNativeTransaction<T>(pool:NativeConnection,role:NativeRole,uid:string|null,work:(connection:Pick<PoolClient,'query'>)=>Promise<T>):Promise<T> {
  if(!Object.hasOwn(roleNames,role))throw new Error('Invalid database role')
  const scoped=role==='workspace'||role==='erasureRequest'||role==='erasureStatus'
  if(scoped&&(typeof uid!=='string'||!uid||uid.length>128||uid.includes('\0')))throw new Error('Workspace identity missing')
  const client=await pool.connect()
  let started=false,discard=false
  try {
    await client.query(role==='erasureStatus'?'BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY':scoped?'BEGIN ISOLATION LEVEL READ COMMITTED':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    started=true
    await client.query('SET LOCAL ROLE '+roleNames[role])
    await client.query("SET LOCAL statement_timeout = '10s'")
    if(scoped){
      await client.query("SET LOCAL lock_timeout = '3s'")
      await client.query("SET LOCAL idle_in_transaction_session_timeout = '15s'")
      await client.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[uid])
      // Same namespace/key as migration 06's erasure INSERT trigger. Every
      // owner action and session admission serializes before suppression check.
      // READ COMMITTED ensures the check sees a marker committed while waiting.
      await client.query('SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))',[uid])
    }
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

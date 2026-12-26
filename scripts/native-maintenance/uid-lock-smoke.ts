import {randomUUID} from 'node:crypto'
import type {PoolClient} from 'pg'
type Client=Pick<PoolClient,'query'>
const lockSql='SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))'
const trySql='SELECT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint)) AS locked'
const cleanSql="SELECT nullif(current_setting('crankdoc.identity_uid',true),'') IS NULL AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_locks WHERE pid=pg_backend_pid() AND locktype='advisory') AS clean"
async function begin(client:Client,uid:string){
 await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
 await client.query('SET LOCAL ROLE crankdoc_workspace');
 await client.query("SET LOCAL lock_timeout='500ms'; SET LOCAL statement_timeout='5s'; SET LOCAL idle_in_transaction_session_timeout='15s'");
 await client.query("SELECT set_config('crankdoc.identity_uid',$1,true)",[uid]);
}
async function tryLock(client:Client,uid:string){return (await client.query<{locked:boolean}>(trySql,[uid])).rows[0]?.locked}
/** Called only after the staging workspace identity/target guard passes. Uses
 * two actual sessions and random synthetic UIDs, never queries/inserts owner
 * content or creates a persistent fixture. This checks lock behavior, NOT
 * committed-marker visibility or provider/worker coordination. */
export async function verifyUidLocks(a:Client,b:Client){
 if(a===b)throw Error('Two separate workspace connections required')
 const uid='erasure-lock-test-'+randomUUID(),other='erasure-lock-test-'+randomUUID();
 try{
  await begin(a,uid);await a.query(lockSql,[uid]);
  await begin(b,uid);if(await tryLock(b,uid)!==false)throw Error('Same UID unexpectedly acquired lock');await b.query('ROLLBACK');
  await begin(b,other);if(await tryLock(b,other)!==true)throw Error('Different UID unable to acquire lock');await b.query('ROLLBACK');
  await begin(b,uid);let timedOut=false;
  try{await b.query(lockSql,[uid]);}catch(e){if(e&&typeof e==='object'&&'code' in e&&e.code==='55P03')timedOut=true;else throw e;}
  if(!timedOut)throw Error('Same UID did not encounter lock timeout');await b.query('ROLLBACK');
  await a.query('ROLLBACK');await begin(b,uid);
  if(await tryLock(b,uid)!==true)throw Error('Rollback did not release UID lock');await b.query('ROLLBACK');
  for(const client of [a,b])if((await client.query<{clean:boolean}>(cleanSql)).rows[0]?.clean!==true)throw Error('Workspace transaction state leaked');
  return {sameUidBlocked:true,differentUidIndependent:true,lockTimeout:true,rollbackReleases:true,identityClean:true,persistentFixtures:0};
 }catch(error){
  await Promise.allSettled([a.query('ROLLBACK'),b.query('ROLLBACK')]);throw error;
 }
}

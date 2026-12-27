// Database-only integrity manifest. Source/target credentials must be provided
// by the approved operator, outside the repo; uses a read-only transaction.
// Requires pg (already in devDependencies). No row content leaves the process.
import pg from 'pg'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const tableNames=['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs']
export async function readDatabaseManifest(client, mode) {
  if (mode!=='source' && mode!=='target') throw new Error('Invalid manifest mode')
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    await client.query("SET LOCAL TIME ZONE 'UTC'")
    await client.query("SET LOCAL DateStyle TO 'ISO, YMD'")
    await client.query("SET LOCAL extra_float_digits TO 3")
    const version=(await client.query("SELECT current_setting('server_version_num') AS version")).rows[0].version
    if (!String(version).startsWith('17')) throw new Error('Expected PostgreSQL 17 on both sides')
    const authTable=mode==='source'?'auth.users':'public.app_users'
    // Counts only; no identities or passwords are read.
    const authUsers=Number((await client.query('SELECT count(*) FROM '+authTable)).rows[0].count)
    const tables=[]
    for (const name of tableNames) {
      // The names are static allowlist literals, not user input. PostgreSQL's
      // JSONB textual output preserves numeric precision and canonical ordering.
      const {rows}=await client.query('SELECT to_jsonb(t)::text AS canonical FROM public."'+name+'" t ORDER BY t.id')
      const hash=createHash('sha256')
      // Length-prefix each value to prevent ambiguous concatenation.
      for (const row of rows) {
        const bytes=Buffer.from(row.canonical,'utf8')
        hash.update(String(bytes.length)+':');hash.update(bytes)
      }
      tables.push({name,rows:rows.length,sha256:hash.digest('hex')})
    }
    await client.query('COMMIT')
    return {version:1,authUsers,tables}
  } catch(error) {
    await client.query('ROLLBACK').catch(()=>{})
    throw error
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [mode,out]=process.argv.slice(2)
  if(!['source','target'].includes(mode)||!out||!process.env.MIGRATION_DATABASE_URL) {
    console.error('Usage: provide approved MIGRATION_DATABASE_URL securely and run snapshot-db.mjs source|target OUTPUT.json')
    process.exitCode=2
  } else {
    let client;
    try {
      // Cloud SQL Auth Proxy socket/localhost connection or direct TLS with verified
      // certificate can be supplied by operator. Never permit unverified remote TLS.
      const parsed=new URL(process.env.MIGRATION_DATABASE_URL)
      const local=['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)
      if(!local && !['verify-full'].includes(parsed.searchParams.get('sslmode'))) throw new Error('Remote connection requires sslmode=verify-full')
      client=new pg.Client({connectionString:process.env.MIGRATION_DATABASE_URL,statement_timeout:120000,application_name:'crankdoc-migration-inventory'})
      await client.connect()
      const manifest=await readDatabaseManifest(client,mode)
      await writeFile(out,JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'})
      console.log('Database manifest written for '+manifest.tables.length+' tables; '+manifest.authUsers+' registered identities.')
    } catch { console.error('Database inventory failed. Inspect secure database logs; credentials and rows are intentionally not logged.');process.exitCode=1 }
    finally {if(client)await client.end().catch(()=>{})}
  }
}

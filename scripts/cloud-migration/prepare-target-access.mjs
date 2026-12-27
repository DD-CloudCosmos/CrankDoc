// Build a TARGET-ONLY transaction from independently verified database and object
// manifests. No private contents/credentials are included or printed. The SQL
// checks raw parity again, rewrites only verified public references, installs RLS,
// and grants narrowly scoped SET ROLE to existing IAM DB service accounts.
import {readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {compareManifests} from './verify-manifest.mjs'
import {referenceUrl} from './rewrite-reference-urls.mjs'
const allowedColumns=[['motorcycles','image_url'],['motorcycle_images','image_url'],['technical_documents','file_url'],['glossary_terms','illustration_url']]
const str=s=>"'"+s.replaceAll("'","''")+"'"
const ident=s=>'"'+s.replaceAll('"','""')+'"'
const removeTransaction=s=>{const out=s.replace(/^BEGIN;\s*$/m,'').replace(/\s*COMMIT;\s*$/,'');if(out===s||/^BEGIN;\s*$/m.test(out)||/^COMMIT;\s*$/m.test(out))throw Error('SQL migration transaction boundary changed');return out}
export function prepareTargetAccess({source,destination,sourceOrigin,projectId,environment,expectedReferences,accessSql,workspaceSql}){
 const parity=compareManifests(source,destination)
 if(!parity.ok)throw Error('Raw DB and object parity required')
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(sourceOrigin)||!(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/).test(projectId)||!['gcp-staging','gcp-production-approved'].includes(environment)||!Number.isSafeInteger(expectedReferences)||expectedReferences<0)throw Error('Explicit source, project, scope and expected count required')
 if(environment==='gcp-staging'&&!projectId.includes('staging'))throw Error('Refusing non-staging project')
 const web='crankdoc-web@'+projectId+'.iam',admin='crankdoc-admin@'+projectId+'.iam'
 const rawGuards=source.tables.map(({name,rows,sha256})=>`SELECT count(*),encode(extensions.digest(coalesce(string_agg(octet_length(canonical)::text || ':' || canonical,'' ORDER BY id),''),'sha256'),'hex') INTO n,h FROM (SELECT id,to_jsonb(t)::text AS canonical FROM public.${ident(name)} t) q; IF n <> ${rows} OR h <> ${str(sha256)} THEN RAISE EXCEPTION 'Raw parity failed for ${name}'; END IF;`).join('\n')
 const mappings=source.objects.filter(o=>o.access==='reference').map(o=>{const old=sourceOrigin+'/storage/v1/object/public/'+o.namespace+'/'+o.key;const canonical=sourceOrigin+'/storage/v1/object/public/'+o.namespace+'/'+o.key.split('/').map(encodeURIComponent).join('/');return '('+str(old)+','+str(referenceUrl(canonical,sourceOrigin,destination.objects))+')'})
 if(!mappings.length&&expectedReferences>0)throw Error('No verified reference assets')
 const update=allowedColumns.map(([t,c])=>`IF EXISTS (SELECT 1 FROM public.${ident(t)} WHERE ${ident(c)} LIKE ${str(sourceOrigin+'/storage/v1/object/%')} AND NOT EXISTS(SELECT 1 FROM migration_reference_map m WHERE m.old_url=${ident(c)})) THEN RAISE EXCEPTION 'Unresolved storage URL in ${t}'; END IF;
 UPDATE public.${ident(t)} AS target SET ${ident(c)}=m.new_url FROM migration_reference_map m WHERE target.${ident(c)}=m.old_url; GET DIAGNOSTICS n=ROW_COUNT; changes:=changes+n;`).join('\n')
 return `BEGIN;
SET LOCAL search_path=public,extensions,pg_catalog;
SET LOCAL TIME ZONE 'UTC'; SET LOCAL DateStyle TO 'ISO, YMD'; SET LOCAL extra_float_digits TO 3;
SET LOCAL crankdoc.migration_target = ${str(environment)};
DO $guard$ DECLARE n bigint; h text; BEGIN
 IF current_database() <> 'crankdoc' OR to_regnamespace('auth') IS NOT NULL OR to_regnamespace('storage') IS NOT NULL OR to_regclass('public.app_users') IS NOT NULL THEN RAISE EXCEPTION 'Not a clean, restored native target'; END IF;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN (${str(web)},${str(admin)}) AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) <> 2 THEN RAISE EXCEPTION 'Expected restricted IAM roles missing or overprivileged'; END IF;
 ${rawGuards}
END $guard$;
CREATE TEMP TABLE migration_reference_map(old_url text primary key,new_url text not null) ON COMMIT DROP;
${mappings.length?'INSERT INTO migration_reference_map VALUES '+mappings.join(',\n')+';':''}
DO $rewrite$ DECLARE n bigint; changes bigint:=0; BEGIN
${update}
IF changes <> ${expectedReferences} THEN RAISE EXCEPTION 'Unexpected reference rewrite count'; END IF;
END $rewrite$;
${removeTransaction(accessSql)}
${removeTransaction(workspaceSql)}
GRANT crankdoc_catalogue, crankdoc_workspace TO ${ident(web)} WITH INHERIT FALSE, SET TRUE;
GRANT crankdoc_admin_read TO ${ident(admin)} WITH INHERIT FALSE, SET TRUE;
DO $verify$ BEGIN
 IF NOT pg_has_role(${str(web)}, 'crankdoc_catalogue','SET') OR NOT pg_has_role(${str(web)}, 'crankdoc_workspace','SET') OR pg_has_role(${str(web)},'crankdoc_admin_read','MEMBER') OR NOT pg_has_role(${str(admin)},'crankdoc_admin_read','SET') OR pg_has_role(${str(admin)},'crankdoc_workspace','MEMBER') OR pg_has_role(${str(admin)},'crankdoc_catalogue','MEMBER') THEN RAISE EXCEPTION 'Incorrect role membership'; END IF;
 IF has_table_privilege('crankdoc_catalogue','public.document_chunks','SELECT') OR has_table_privilege('crankdoc_workspace','public.document_sources','SELECT') OR has_table_privilege('crankdoc_admin_read','public.app_users','SELECT') OR has_table_privilege('crankdoc_catalogue','public.motorcycles','INSERT') THEN RAISE EXCEPTION 'Unexpected application role privileges'; END IF;
 IF NOT has_table_privilege('crankdoc_catalogue','public.motorcycles','SELECT') OR NOT has_table_privilege('crankdoc_admin_read','public.document_chunks','SELECT') OR NOT has_table_privilege('crankdoc_workspace','public.app_users','SELECT') THEN RAISE EXCEPTION 'Required application privilege missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs','app_users','garage_bikes','synced_diagnostic_jobs') AND NOT (c.relrowsecurity AND c.relforcerowsecurity)) THEN RAISE EXCEPTION 'RLS missing or unforced'; END IF;
END $verify$;
COMMIT;\n`
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [sourcePath,targetPath,out]=process.argv.slice(2)
 try {if(!sourcePath||!targetPath||!out)throw Error('Usage: prepare-target-access.mjs SOURCE.json TARGET.json OUTPUT.sql')
  const [source,destination]=await Promise.all([sourcePath,targetPath].map(async p=>JSON.parse(await readFile(p,'utf8'))))
  const [accessSql,workspaceSql]=await Promise.all(['01-native-access.sql','02-native-workspace.sql'].map(p=>readFile(new URL('./sql/'+p,import.meta.url),'utf8')))
  const sql=prepareTargetAccess({source,destination,sourceOrigin:process.env.MIGRATION_SOURCE_URL,projectId:process.env.MIGRATION_GCP_PROJECT_ID,environment:process.env.MIGRATION_TARGET_CLASS,expectedReferences:Number(process.env.MIGRATION_EXPECTED_REFERENCE_COUNT),accessSql,workspaceSql})
  await writeFile(out,sql,{mode:0o600,flag:'wx'});console.log('Target-only guarded RLS/access transaction prepared; manifests matched.')
 } catch {console.error('Target preparation failed; inspect verified manifests and scope. No database changes.');process.exitCode=1}
}

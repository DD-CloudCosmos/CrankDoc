import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
type Db=Pick<PoolClient,'query'>
export const columns={
 motorcycles:['make','model','year_start','year_end','engine_type','displacement_cc','category','image_url','generation','fuel_system','dry_weight_kg','horsepower','torque_nm','fuel_capacity_liters','oil_capacity_liters','coolant_capacity_liters','valve_clearance_intake','valve_clearance_exhaust','spark_plug','tire_front','tire_rear'],
 diagnostic_trees:['motorcycle_id','title','description','category','difficulty','tree_data'],
 dtc_codes:['code','description','category','common_causes','severity','subcategory','applies_to_makes','manufacturer','system','diagnostic_method','fix_reference'],
 service_intervals:['motorcycle_id','service_name','interval_miles','interval_km','interval_months','description','torque_spec','fluid_spec'],
 technical_documents:['motorcycle_id','title','doc_type','description','file_url','file_type','source_attribution'],
 motorcycle_images:['motorcycle_id','image_url','alt_text','is_primary','source_attribution'],
 recalls:['nhtsa_campaign_number','data_source','manufacturer','make','model','model_year','component','summary','consequence','remedy','notes','report_received_date','park_it','park_outside'],
 glossary_terms:['term','slug','definition','category','subcategory','aliases','related_terms','illustration_url','applies_to','difficulty'],
} as const
export type RefTable=keyof typeof columns
export const tables=Object.keys(columns) as RefTable[]
export type Patch={table:RefTable,id:string,expectedBeforeSha256:string|null,values:Record<string,unknown>}
const record=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x))
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x)
export const digest=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex')
export function refAssetKey(x:unknown){
 if(typeof x!=='string'||!/^\/media\/(?:motorcycle-images|technical-docs)\/[A-Za-z0-9][A-Za-z0-9_.\/-]{0,250}$/.test(x))throw Error('Only native reference URLs are writable')
 const key=x.slice(7);if(key.split('/').some(v=>!v||v==='.'||v==='..'))throw Error('Unsafe reference path');return key
}
export function validateTree(value:unknown){
 if(!record(value)||!Array.isArray(value.nodes)||value.nodes.length<1||value.nodes.length>500)throw Error('Invalid diagnostic tree nodes')
 const nodes=new Map<string,Record<string,unknown>>()
 for(const n of value.nodes){if(!record(n)||typeof n.id!=='string'||!n.id||nodes.has(n.id)||typeof n.text!=='string'||!n.text.trim()||!['green','yellow','red'].includes(String(n.safety))||!['question','check','solution'].includes(String(n.type)))throw Error('Invalid diagnostic tree node');nodes.set(n.id,n)}
 if(!nodes.has('start'))throw Error('Diagnostic start missing')
 const done=new Set<string>(),visiting=new Set<string>()
 function walk(id:string){if(done.has(id))return;if(visiting.has(id))throw Error('Diagnostic graph cycle');const n=nodes.get(id);if(!n)throw Error('Diagnostic edge references unknown node');visiting.add(id)
  if(n.type==='question'){if(!Array.isArray(n.options)||!n.options.length||n.options.length>30)throw Error('Question has no options');for(const opt of n.options){if(!record(opt)||typeof opt.next!=='string'||typeof opt.text!=='string'||!opt.text.trim())throw Error('Invalid diagnostic option');walk(opt.next)}}
  else if(n.type==='check'){if(typeof n.next!=='string')throw Error('Check has no next step');walk(n.next)}
  else if(typeof n.action!=='string'||!n.action.trim())throw Error('Solution has no action')
  visiting.delete(id);done.add(id)
 }
 walk('start');if(done.size!==nodes.size)throw Error('Unreachable diagnostic steps')
}
export function validatePatchManifest(value:unknown):Patch[]{
 if(!record(value)||value.schemaVersion!==1||!Array.isArray(value.patches)||value.patches.length<1||value.patches.length>100)throw Error('Require a reviewed version-1 patch manifest (1-100 items)')
 const seen=new Set<string>();const ps:Patch[]=[]
 for(const item of value.patches){
  if(!record(item)||typeof item.table!=='string'||!Object.hasOwn(columns,item.table)||!uuid(item.id)||(item.expectedBeforeSha256!==null&&(typeof item.expectedBeforeSha256!=='string'||!/^[a-f0-9]{64}$/.test(item.expectedBeforeSha256)))||!record(item.values))throw Error('Invalid patch table, ID, fingerprint or values')
  const table=item.table as RefTable, id=item.id, values=item.values, keys=Object.keys(values), allowed=columns[table] as readonly string[]
  if(!keys.length||keys.some(k=>!allowed.includes(k))||seen.has(table+':'+id))throw Error('Unapproved columns or duplicate patch entry')
  for(const key of keys)if(['image_url','file_url','illustration_url'].includes(key)&&values[key]!==null){const path=refAssetKey(values[key]);if(!path.startsWith(key==='file_url'?'technical-docs/':'motorcycle-images/'))throw Error('Incorrect reference asset namespace')}
  if(table==='diagnostic_trees'&&(item.expectedBeforeSha256===null||Object.hasOwn(values,'tree_data')))validateTree(values.tree_data)
  seen.add(table+':'+id);ps.push({table,id,expectedBeforeSha256:item.expectedBeforeSha256,values})
 }
 return ps
}
export function assetKeys(patches:Patch[]){return [...new Set(patches.flatMap(p=>Object.entries(p.values).flatMap(([k,v])=>['image_url','file_url','illustration_url'].includes(k)&&v!==null?[refAssetKey(v)]:[])))]}
export async function inspectRow(db:Db,table:RefTable,id:string,lock=false){
 if(!Object.hasOwn(columns,table)||!uuid(id))throw Error('Not a catalogue row')
 const {rows}=await db.query<{canonical:string}>('SELECT to_jsonb(t)::text AS canonical FROM public."'+table+'" t WHERE id=$1'+(lock?' FOR UPDATE':''),[id])
 return rows.length?digest(rows[0].canonical):null
}
export async function checkAndApply(db:Db,patches:Patch[],apply:boolean){
 const vetted=validatePatchManifest({schemaVersion:1,patches})
 let inserts=0,updates=0
 for(const patch of vetted){
  const before=await inspectRow(db,patch.table,patch.id,apply)
  if(before!==patch.expectedBeforeSha256)throw Error('Stale or unexpected catalogue row; refresh reviewed fingerprint before retrying')
  if(before===null)inserts++;else updates++
 }
 if(!apply)return {inserts,updates,applied:false}
 for(const p of vetted){
  const cols=Object.keys(p.values).map(x=>'"'+x+'"'),table='public."'+p.table+'"'
  const source='jsonb_populate_record(NULL::'+table+',$2::jsonb) q'
  const sql=p.expectedBeforeSha256===null?
   'INSERT INTO '+table+' ("id",'+cols.join(',')+') SELECT $1::uuid,'+cols.map(x=>'q.'+x).join(',')+' FROM '+source:
   'UPDATE '+table+' SET ('+cols.join(',')+')=(SELECT '+cols.map(x=>'q.'+x).join(',')+' FROM '+source+') WHERE id=$1'
  const result=await db.query(sql,[p.id,JSON.stringify(p.values)])
  if(result.rowCount!==1)throw Error('Catalogue patch did not modify exactly one row')
 }
 return {inserts,updates,applied:true}
}

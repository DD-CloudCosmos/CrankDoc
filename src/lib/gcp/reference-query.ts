/** Server-only structured, parameterized read queries for the eight public
 * reference tables. No private tables, arbitrary SQL, or client-provided
 * identifier strings; all runtime identifiers must match the per-table list. */
import type { Database } from '@/types/database.types'
export const publicColumns = {
  motorcycles:['id','make','model','year_start','year_end','category','generation','displacement_cc','horsepower','dry_weight_kg'],
  diagnostic_trees:['id','motorcycle_id','title','description','category','difficulty'],
  dtc_codes:['id','code','description','manufacturer','system','severity','category'],
  service_intervals:['id','motorcycle_id','interval_miles'],
  technical_documents:['id','motorcycle_id','doc_type'],
  motorcycle_images:['id','motorcycle_id','is_primary'],
  recalls:['id','make','model','model_year','report_received_date','component','summary','consequence','nhtsa_campaign_number'],
  glossary_terms:['id','term','definition','category','slug'],
} as const
export type PublicTable=keyof typeof publicColumns
export type ReferenceRow<T extends PublicTable>=Database['public']['Tables'][T]['Row']
type Filter={column:string;op:'eq'|'gte'|'lte'|'ilike-eq'|'contains'|'prefix';value:string|number|boolean}|{column:string;op:'in';value:readonly string[]}|{column:string;op:'is-null'}
export type ReferenceOptions={
 filters?:Filter[];search?:{terms:string[];columns:string[]}
 order?:{column:string;ascending?:boolean;nullsFirst?:boolean}[]
 limit?:number;offset?:number;count?:boolean;
}
function literal(text:string){return text.replace(/[!%_]/g,'!$&')}
export function buildReferenceQuery(table:PublicTable,opts:ReferenceOptions={}){
  if(!Object.hasOwn(publicColumns,table))throw new Error('Public table required')
  const allow:readonly string[]=publicColumns[table]
  const column=(name:string)=>{if(!allow.includes(name))throw new Error('Unknown reference column');return '"'+name+'"'}
  const values:unknown[]=[]
  const bind=(value:unknown)=>{values.push(value);return '$'+values.length}
  const clauses:string[]=[]
  const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  for(const filter of opts.filters??[]){
    const name=column(filter.column)
    if(filter.op==='is-null'){clauses.push(name+' IS NULL');continue}
    if(filter.op==='in'){
      if(!Array.isArray(filter.value)||filter.value.length>1000||filter.value.some(value=>typeof value!=='string'))throw new Error('Invalid list filter')
      const list=(filter.column==='id'||filter.column==='motorcycle_id')?filter.value.filter(uuid):filter.value
      clauses.push(list.length?name+' IN ('+list.map(bind).join(',')+')':'FALSE');continue
    }
    if(typeof filter.value==='number'&&!Number.isFinite(filter.value))throw new Error('Invalid numeric filter')
    if(filter.op==='eq'&&(filter.column==='id'||filter.column==='motorcycle_id')&&!uuid(filter.value)){clauses.push('FALSE');continue}
    if(filter.op==='eq'||filter.op==='gte'||filter.op==='lte'){clauses.push(name+({eq:' = ',gte:' >= ',lte:' <= '}[filter.op])+bind(filter.value));continue}
    if(typeof filter.value!=='string'||filter.value.length>500)throw new Error('Invalid text filter')
    const value=literal(filter.value)
    const pattern=filter.op==='contains'?'%'+value+'%':filter.op==='prefix'?value+'%':value
    clauses.push(name+' ILIKE '+bind(pattern)+" ESCAPE '!'")
  }
  if(opts.search){
    const {terms,columns}=opts.search
    if(!terms.length||terms.length>8||!columns.length||columns.length>8||terms.some(term=>!term||term.length>120))throw new Error('Invalid reference search')
    const names=columns.map(column)
    for(const term of terms){
      const p=bind('%'+literal(term)+'%')
      clauses.push('('+names.map(col=>col+' ILIKE '+p+" ESCAPE '!'").join(' OR ')+')')
    }
  }
  const where=clauses.length?' WHERE '+clauses.join(' AND '):''
  const sort=(opts.order??[]).map(s=>column(s.column)+(s.ascending===false?' DESC':' ASC')+(s.nullsFirst===true?' NULLS FIRST':' NULLS LAST'))
  if(!(opts.order??[]).some(s=>s.column==='id'))sort.push('"id" ASC')
  const limit=opts.limit??1000,offset=opts.offset??0
  if(!Number.isSafeInteger(limit)||limit<1||limit>1000||!Number.isSafeInteger(offset)||offset<0||offset>10000000)throw new Error('Invalid reference page')
  const from=' FROM public."'+table+'"'+where
  const countValues=[...values]
  const countSql='SELECT count(*)::int AS total'+from
  // Return JSONB, preserving Supabase-compatible dates and numeric fields.
  const sql='SELECT to_jsonb(t) AS row FROM (SELECT *'+from+' ORDER BY '+sort.join(', ')+' LIMIT '+bind(limit)+' OFFSET '+bind(offset)+') t'
  return {sql,values,countSql,countValues}
}

import { withCatalogue } from './cloud-sql'
import { buildReferenceQuery,type PublicTable,type ReferenceOptions,type ReferenceRow } from './reference-query'

export function nativeReferenceEnabled() {return process.env.NEXT_PUBLIC_CRANKDOC_HOSTING==='google'||process.env.CRANKDOC_GCP_DATABASE_ENABLED==='true'}
export async function readReference<T extends PublicTable>(table:T,opts:ReferenceOptions={}):Promise<{rows:ReferenceRow<T>[];count:number|null}>{
  const {sql,values,countSql,countValues}=buildReferenceQuery(table,opts)
  return withCatalogue(async db=>{
    const rows=(await db.query<{row:ReferenceRow<T>}>(sql,values)).rows.map(x=>x.row)
    const count=opts.count?(await db.query<{total:number}>(countSql,countValues)).rows[0].total:null
    return {rows,count}
  })
}
export async function readReferenceOne<T extends PublicTable>(table:T,opts:ReferenceOptions):Promise<ReferenceRow<T>|null>{
  const {rows}=await readReference(table,{...opts,limit:2})
  return rows.length===1?rows[0]:null
}

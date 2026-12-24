import { nativeReferenceEnabled, readReference } from '@/lib/gcp/reference-repository'
import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { sortRecallRows } from '@/lib/recalls/recallOrder'
import { searchTokens, searchFilter } from '@/lib/searchTerms'
import { createServerClient } from '@/lib/supabase/server'
import { fetchNhtsaRecalls, mapNhtsaToRecall } from '@/lib/recalls/nhtsaClient'
import type { Recall, Database } from '@/types/database.types'

type RecallInsert = Database['public']['Tables']['recalls']['Insert']

interface RecallsApiResponse {
  recalls: Recall[]
  total: number
  page: number
  totalPages: number
}

export async function GET(request: Request): Promise<NextResponse<RecallsApiResponse | { error: string }>> {
  const { searchParams } = new URL(request.url)
  const make = searchParams.get('make') || ''
  const model = searchParams.get('model') || ''
  const year = searchParams.get('year') || ''
  const q = searchParams.get('q') || ''
  const page = Math.max(1, (parseInt(searchParams.get('page') || '1', 10) || 1))
  const limit = Math.min(100, Math.max(1, (parseInt(searchParams.get('limit') || '20', 10) || 20)))

  const offset = (page - 1) * limit

  try {
    if(nativeReferenceEnabled()){
      const terms=q?searchTokens(q):[]
      if(q&&!terms.length)return NextResponse.json({recalls:[],total:0,page,totalPages:0})
      const options={
        filters:[
          ...(make?[{column:'make',op:'ilike-eq' as const,value:make}]:[]),
          ...(model?[{column:'model',op:'contains' as const,value:model}]:[]),
          ...(year?[{column:'model_year',op:'eq' as const,value:parseInt(year,10)}]:[])
        ],
        search:terms.length?{terms,columns:['component','summary','consequence','nhtsa_campaign_number']}:undefined,
        order:[{column:'id'}],count:true,
      }
      const first=await readReference('recalls',options)
      let rows=first.rows
      const total=first.count??rows.length
      // Rows must be chronologically sorted across pages; legacy textual dates
      // are retained until an explicit reviewed data normalization migration.
      for(let start=1000;start<total;start+=1000)rows=rows.concat((await readReference('recalls',{...options,offset:start,count:false})).rows)
      if(!total&&make&&model&&year&&!q){
        // Public catalogue readers never acquire database writes. Live NHTSA
        // results remain explicitly sourced and ephemeral until a dedicated
        // validated cache writer is introduced.
        const live=await fetchNhtsaRecalls(make,model,parseInt(year,10)).catch(()=>[])
        rows=live.map(raw=>{
          const row=mapNhtsaToRecall(raw)
          const identity=createHash('sha256').update(row.nhtsa_campaign_number+'|'+row.model_year+'|'+(row.data_source??'NHTSA')).digest('hex')
          return {
            id:'live-'+identity, nhtsa_campaign_number:row.nhtsa_campaign_number,data_source:row.data_source??'NHTSA',
            manufacturer:row.manufacturer,make:row.make,model:row.model,model_year:row.model_year,
            component:row.component??null,summary:row.summary??null,consequence:row.consequence??null,remedy:row.remedy??null,
            notes:row.notes??null,report_received_date:row.report_received_date??null,park_it:row.park_it??false,park_outside:row.park_outside??false,created_at:new Date().toISOString()
          }
        })
      }
      const count=rows.length
      return NextResponse.json({recalls:sortRecallRows(rows).slice(offset,offset+limit),total:count,page,totalPages:Math.ceil(count/limit)})
    }
    const supabase = createServerClient()

    const executeQuery = async (start = 0, batchSize = 1000) => {
      let query = supabase
        .from('recalls')
        .select('*', { count: 'exact' })

      if (make) {
        query = query.ilike('make', make)
      }

      if (model) {
        query = query.ilike('model', `%${model}%`)
      }

      if (year) {
        query = query.eq('model_year', parseInt(year, 10))
      }

      if (q) {
        const terms = searchTokens(q)
        if (!terms.length) return { data: [], count: 0, error: null }
        query = query.or(searchFilter(terms, ['component', 'summary', 'consequence', 'nhtsa_campaign_number']))
      }

      return query
        .order('id', { ascending: true })
        .range(start, start + batchSize - 1)
    }

    // Current schema stores mixed ISO and legacy DD/MM/YYYY strings. Sort all
    // filtered rows chronologically before slicing; query in stable batches.
    async function readSorted() {
      const first = await executeQuery()
      if (first.error) return first
      const rows = [...(first.data ?? [])] as Recall[]
      const total = first.count ?? rows.length
      for (let start=1000; start < total; start+=1000) {
        const next = await executeQuery(start)
        if (next.error) return next
        rows.push(...(next.data ?? []))
      }
      return { data: sortRecallRows(rows).slice(offset, offset + limit), count: total, error: null }
    }
    const { data, error, count } = await readSorted()

    if (error) {
      console.error('Error fetching recalls:', error)
      return NextResponse.json({ error: 'Failed to fetch recalls' }, { status: 500 })
    }

    // Cache-through: if no results and make+model+year are all provided, try live NHTSA fetch
    if ((count === 0) && make && model && year) {
      try {
        const nhtsaResults = await fetchNhtsaRecalls(make, model, parseInt(year, 10))

        if (nhtsaResults.length > 0) {
          const rows: RecallInsert[] = nhtsaResults.map(mapNhtsaToRecall)
          await supabase.from('recalls').upsert(rows as never, {
            onConflict: 'nhtsa_campaign_number,model_year,data_source',
          })

          // Re-query to get stored data with IDs
          const { data: freshData, error: freshError, count: freshCount } = await readSorted()

          if (freshError) {
            console.error('Error fetching recalls after NHTSA upsert:', freshError)
            return NextResponse.json({ error: 'Failed to fetch recalls' }, { status: 500 })
          }

          const freshTotal = freshCount ?? 0
          const freshTotalPages = Math.ceil(freshTotal / limit)

          return NextResponse.json({
            recalls: freshData ?? [],
            total: freshTotal,
            page,
            totalPages: freshTotalPages,
          })
        }
      } catch {
        // NHTSA fetch failed — fall through and return empty results
      }
    }

    const total = count ?? 0
    const totalPages = Math.ceil(total / limit)

    return NextResponse.json({
      recalls: data ?? [],
      total,
      page,
      totalPages,
    })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

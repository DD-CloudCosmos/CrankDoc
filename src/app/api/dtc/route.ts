import { nativeReferenceEnabled, readReference } from '@/lib/gcp/reference-repository'
import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import type { DtcCode } from '@/types/database.types'

interface DtcApiResponse {
  codes: DtcCode[]
  total: number
  page: number
  totalPages: number
}

export async function GET(request: Request): Promise<NextResponse<DtcApiResponse | { error: string }>> {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q') || ''
  const category = searchParams.get('category') || ''
  const manufacturer = searchParams.get('manufacturer') || ''
  const system = searchParams.get('system') || ''
  const severity = searchParams.get('severity') || ''
  const page = Math.max(1, (parseInt(searchParams.get('page') || '1', 10)||1))
  const limit = Math.min(100, Math.max(1, (parseInt(searchParams.get('limit') || '20', 10)||20)))

  const offset = (page - 1) * limit

  try {
    if(nativeReferenceEnabled()){
      const {rows,count}=await readReference('dtc_codes',{
        filters:[
          ...(category?[{column:'category',op:'eq' as const,value:category}]:[]),
          ...(manufacturer?[{column:'manufacturer',op:'eq' as const,value:manufacturer}]:[]),
          ...(system?[{column:'system',op:'eq' as const,value:system}]:[]),
          ...(severity?[{column:'severity',op:'eq' as const,value:severity}]:[]),
        ],
        search:q.trim()?{terms:[q.trim().slice(0,120)],columns:['code','description','manufacturer','system']}:undefined,
        order:[{column:'code'}],limit,offset,count:true
      })
      const total=count??0
      return NextResponse.json({codes:rows,total,page,totalPages:Math.ceil(total/limit)})
    }
    const supabase = createServerClient()

    let query = supabase
      .from('dtc_codes')
      .select('*', { count: 'exact' })

    if (q) {
      query = query.or(`code.ilike.%${q}%,description.ilike.%${q}%,manufacturer.ilike.%${q}%,system.ilike.%${q}%`)
    }

    if (category) {
      query = query.eq('category', category)
    }

    if (manufacturer) {
      query = query.eq('manufacturer', manufacturer)
    }

    if (system) {
      query = query.eq('system', system)
    }

    if (severity) {
      query = query.eq('severity', severity as 'low' | 'medium' | 'high' | 'critical')
    }

    const { data, error, count } = await query
      .order('code')
      .range(offset, offset + limit - 1)

    if (error) {
      console.error('Error fetching DTC codes:', error)
      return NextResponse.json({ error: 'Failed to fetch DTC codes' }, { status: 500 })
    }

    const total = count ?? 0
    const totalPages = Math.ceil(total / limit)

    return NextResponse.json({
      codes: data ?? [],
      total,
      page,
      totalPages,
    })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

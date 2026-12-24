import { NextResponse } from 'next/server'
import { withCatalogue } from '@/lib/gcp/cloud-sql'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(request:Request) {
  const headers={'Cache-Control':'no-store'}
  if(new URL(request.url).searchParams.get('ready')!=='1')return NextResponse.json({status:'live'},{headers})
  if(!nativeReferenceEnabled())return NextResponse.json({status:'legacy'},{headers})
  try{
    if(process.env.CRANKDOC_GCP_WORKLOAD!=='public')return NextResponse.json({status:'not-public-workload'},{status:503,headers})
    await withCatalogue(db=>db.query('SELECT 1 FROM public.motorcycles LIMIT 1'))
    return NextResponse.json({status:'ready'},{headers})
  }catch{return NextResponse.json({status:'not-ready'},{status:503,headers})}
}

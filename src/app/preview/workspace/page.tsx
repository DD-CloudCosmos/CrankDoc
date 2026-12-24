import { notFound } from 'next/navigation'
import { WorkspaceView } from '@/components/workspace/WorkspaceView'

export const dynamic = 'force-dynamic'
export default function SampleWorkspace() {
  if (process.env.VERCEL_ENV !== 'preview' && !(process.env.NODE_ENV === 'development' && process.env.CRANKDOC_DESIGN_PREVIEW === 'true')) notFound()
  return <WorkspaceView demo bikes={[
    {id:'sample1',catalogueBikeId:null,make:'Honda',model:'CB1000R',year:2008,nickname:'Weekend bike',createdAt:'2026-12-01T10:00:00Z'},
    {id:'sample2',catalogueBikeId:null,make:'BMW',model:'R 1250 GS',year:2021,nickname:'',createdAt:'2026-12-01T10:00:00Z'},
  ]} jobs={[
    {id:'samplejob',garageBikeId:'sample1',catalogueBikeId:null,guideId:'sample-guide',title:"Engine won't start",bikeName:'Honda CB1000R',guideScope:'general',revision:3,updatedAt:'2026-12-24T09:00:00Z',startedAt:'2026-12-23T09:00:00Z',outcome:'unconfirmed',steps:3},
    {id:'samplejob2',garageBikeId:'sample2',catalogueBikeId:null,guideId:'sample-guide2',title:'Battery draining',bikeName:'BMW R 1250 GS',guideScope:'general',revision:2,updatedAt:'2026-12-22T09:00:00Z',startedAt:'2026-12-21T09:00:00Z',outcome:'needs-mechanic',steps:4},
  ]}/>
}

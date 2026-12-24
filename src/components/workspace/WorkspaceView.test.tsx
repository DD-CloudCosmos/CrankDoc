import { render, screen } from '@testing-library/react'
import { describe,it,expect } from 'vitest'
import { WorkspaceView } from './WorkspaceView'
import type { SyncedJobSummary } from '@/lib/syncedGarage'
const job:SyncedJobSummary={id:'case1',garageBikeId:null,catalogueBikeId:null,guideId:'guide',title:'Battery drains',bikeName:'BMW',guideScope:'general',revision:2,updatedAt:'2026-12-24T09:00:00Z',startedAt:'2026-12-23T09:00:00Z',outcome:'unconfirmed',steps:3}
describe('Private workspace visual hierarchy',()=>{
  it('prioritizes resuming the unfinished case',()=>{
    render(<WorkspaceView bikes={[]} jobs={[job]}/>)
    expect(screen.getByRole('link',{name:'Resume diagnosis'})).toHaveAttribute('href','/garage/diagnose/case1')
    expect(screen.getByRole('link',{name:'Start a new diagnosis'})).toHaveAttribute('href','/garage/diagnose')
    expect(screen.getAllByText('Battery drains')).toHaveLength(1)
  })
  it('shows a single primary new diagnosis button when no case is in progress',()=>{
    render(<WorkspaceView bikes={[]} jobs={[]}/>)
    expect(screen.getByRole('link',{name:'Start a diagnosis'})).toBeInTheDocument()
    expect(screen.queryByRole('link',{name:'Resume diagnosis'})).not.toBeInTheDocument()
  })
  it('makes a fixture preview explicit',()=>{
    render(<WorkspaceView demo bikes={[]} jobs={[job]}/>)
    expect(screen.getByRole('note')).toHaveTextContent('Fictional bikes and case')
    expect(screen.getByRole('link',{name:'Resume diagnosis'})).toHaveAttribute('href','/diagnose')
  })
})

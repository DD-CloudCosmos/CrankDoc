import { beforeEach, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { RecentDiagnosticJobs } from './RecentDiagnosticJobs'
beforeEach(()=>localStorage.clear())
it('shows a resume link with original bike context and user-reported status',()=>{
  localStorage.setItem('crankdoc:job:v1:guide-1:bike-2',JSON.stringify({title:'No start',bikeName:'My bike',history:['start','step2'],updatedAt:'2026-12-22T00:00:00Z',outcome:'resolved'}))
  render(<RecentDiagnosticJobs />)
  expect(screen.getByRole('link',{name:/No start/})).toHaveAttribute('href','/diagnose/guide-1?bike=bike-2')
  expect(screen.getByText(/rider reported resolved/i)).toBeInTheDocument()
})
it('ignores malformed and untouched jobs',()=>{
  localStorage.setItem('crankdoc:job:v1:guide-1:bike-2','{')
  localStorage.setItem('crankdoc:job:v1:guide-2:general',JSON.stringify({title:'New',history:['start'],updatedAt:'2026-12-22T00:00:00Z'}))
  render(<RecentDiagnosticJobs />)
  expect(screen.queryByRole('region')).not.toBeInTheDocument()
})

it('discloses saved jobs on demand in the compact picker',()=>{
  localStorage.setItem('crankdoc:job:v1:guide-1:bike-2',JSON.stringify({title:'No start',history:['start','step2'],updatedAt:'2026-12-22T00:00:00Z'}))
  render(<RecentDiagnosticJobs compact />)
  const summary=screen.getByText('Recent diagnostic jobs (1)')
  expect(summary.closest('details')).not.toHaveAttribute('open')
  fireEvent.click(summary)
  expect(summary.closest('details')).toHaveAttribute('open')
  expect(screen.getByRole('link',{name:/No start/})).toHaveAttribute('href','/diagnose/guide-1?bike=bike-2')
})

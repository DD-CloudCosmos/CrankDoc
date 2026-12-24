import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import LandingPage from './page'

describe('Public landing', () => {
  it('prioritizes one diagnosis action and the existing workspace, without setup', () => {
    render(<LandingPage/>)
    expect(screen.getByRole('heading', { level: 1, name: /Find the fault.*One check at a time/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link',{name:'Start a diagnosis'})).toHaveLength(1)
    expect(screen.getByRole('link',{name:'Start a diagnosis'})).toHaveAttribute('href','/diagnose')
    expect(screen.getByRole('link',{name:'Open workspace'})).toHaveAttribute('href','/workspace')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

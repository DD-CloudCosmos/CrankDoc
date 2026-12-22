import { render, screen, fireEvent } from '@testing-library/react'
import { vi, it, expect } from 'vitest'
import { PrintCardButton } from './PrintCardButton'

it('opens the browser print dialog', () => {
  const print=vi.spyOn(window,'print').mockImplementation(()=>{})
  render(<PrintCardButton />)
  fireEvent.click(screen.getByRole('button',{name:'Print / save PDF'}))
  expect(print).toHaveBeenCalledOnce()
  print.mockRestore()
})

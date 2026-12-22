import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import RoadsidePage from './page'

it('provides a conservative, accessible roadside check with sources', () => {
  render(<RoadsidePage />)
  expect(screen.getByRole('heading',{name:'Roadside check'})).toBeInTheDocument()
  expect(screen.getByText(/cannot confirm that any motorcycle is safe to ride/)).toBeInTheDocument()
  expect(screen.getByRole('link',{name:/UK Highway Code/})).toHaveAttribute('href','https://www.gov.uk/guidance/the-highway-code/breakdowns-and-incidents-274-to-287')
})

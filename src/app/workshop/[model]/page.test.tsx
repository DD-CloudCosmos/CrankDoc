import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import Page, { generateStaticParams } from './page'

it('renders a distinct model-specific, printable reference with conditions and source', async () => {
  render(await Page({params:Promise.resolve({model:'honda-cb650ra-2023'})}))
  expect(screen.getByRole('heading',{name:'Honda CB650RA'})).toBeInTheDocument()
  expect(screen.getByText(/2023 European ABS manual-clutch model/)).toBeInTheDocument()
  expect(screen.getByText(/2.6 L with filter/)).toBeInTheDocument()
  expect(screen.getByText(/32MKYH100/)).toBeInTheDocument()
  expect(screen.getByRole('link',{name:'Manufacturer reference'})).toHaveAttribute('href','https://www.hondamotopub.com/om/HMEE/CB650R/2023')
  expect(screen.getByRole('button',{name:'Print / save PDF'})).toBeInTheDocument()
  expect(generateStaticParams()).toHaveLength(2)
})

import {render,screen} from '@testing-library/react'
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import TermsPage from './page'
vi.mock('next/navigation',()=>({notFound:()=>{throw Error('not found')}}))
beforeEach(()=>{vi.unstubAllEnvs();vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_LEGAL_NOTICE_ENABLED','true');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','QA Address 1, 1000 Test City, Belgium')})
afterEach(()=>vi.unstubAllEnvs())
describe('review-gated service terms',()=>{
 it('not published before controller review and an actual effective date',()=>{
  expect(()=>TermsPage()).toThrow('not found');vi.stubEnv('CRANKDOC_TERMS_ENABLED','true');vi.stubEnv('CRANKDOC_TERMS_REVIEWED','true');vi.stubEnv('CRANKDOC_TERMS_EFFECTIVE_DATE','2999-01-01');expect(()=>TermsPage()).toThrow('not found')
 })
 it('explains free scope, safety guidance, mandatory rights and discreet operator link',()=>{
  vi.stubEnv('CRANKDOC_TERMS_ENABLED','true');vi.stubEnv('CRANKDOC_TERMS_REVIEWED','true');vi.stubEnv('CRANKDOC_TERMS_EFFECTIVE_DATE','2026-01-01')
  render(<TermsPage/>)
  expect(screen.getByRole('heading',{name:'Terms of use'})).toBeVisible()
  expect(screen.getByText(/Do not use the app while riding/)).toBeVisible()
  expect(screen.getByText(/without a purchase/)).toBeVisible()
  expect(screen.getByText(/Nothing in these terms limits mandatory consumer rights/)).toBeVisible()
  expect(screen.getAllByRole('link',{name:/Legal & privacy/})[0]).toHaveAttribute('href','/privacy')
  expect(screen.queryByText(/QA Address/)).toBeNull()
 })
})

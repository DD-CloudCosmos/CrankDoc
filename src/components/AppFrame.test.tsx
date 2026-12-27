import {render,screen} from '@testing-library/react'
import {afterEach,describe,expect,it,vi} from 'vitest'
import {AppFrame} from './AppFrame'
vi.mock('next/navigation',()=>({usePathname:()=>'/'}))
vi.mock('@/components/Navigation',()=>({Navigation:()=> <nav aria-label="Primary"/>}))
afterEach(()=>vi.unstubAllEnvs())
describe('app frame legal link',()=>{
 it('shows a single quiet footer link in native hosting, never the address',()=>{
  vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','QA Address 1, 1000 Test City, Belgium');render(<AppFrame legalNoticeEnabled={true}><p>Workshop</p></AppFrame>);expect(screen.getByRole('contentinfo')).toContainElement(screen.getByRole('link',{name:'Legal & privacy'}));expect(screen.getByRole('link',{name:'Legal & privacy'})).toHaveAttribute('href','/privacy');expect(screen.queryByText(/QA Address/)).not.toBeInTheDocument();
 });
 it('does not alter legacy guest navigation',()=>{vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','vercel');render(<AppFrame><p>Workshop</p></AppFrame>);expect(screen.queryByRole('link',{name:'Legal & privacy'})).not.toBeInTheDocument()});
});

it('does not present a legal link to a disabled native page',()=>{
 vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google')
 render(<AppFrame legalNoticeEnabled={false}><p>Workshop</p></AppFrame>)
 expect(screen.queryByRole('link',{name:'Legal & privacy'})).not.toBeInTheDocument()
})

it('links reviewed terms discretely only with the native legal footer',()=>{
 vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google')
 render(<AppFrame legalNoticeEnabled={true} termsEnabled={true}><p>Workshop</p></AppFrame>)
 expect(screen.getByRole('contentinfo')).toContainElement(screen.getByRole('link',{name:'Terms of use'}))
 expect(screen.getByRole('link',{name:'Terms of use'})).toHaveAttribute('href','/terms')
})

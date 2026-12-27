import {render,screen} from '@testing-library/react'
import {afterEach,describe,expect,it,vi} from 'vitest'
import PrivacyPage,{metadata} from './page'
const {notFound}=vi.hoisted(()=>({notFound:vi.fn(()=>{throw Error('not-found')})}))
vi.mock('next/navigation',()=>({notFound}))
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()})
describe('native legal/privacy page',()=>{
 it('fails closed until enabled with a valid operator address',async()=>{
  vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_LEGAL_NOTICE_ENABLED','false');
  await expect(PrivacyPage()).rejects.toThrow('not-found');
  vi.stubEnv('CRANKDOC_LEGAL_NOTICE_ENABLED','true');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','');
  await expect(PrivacyPage()).rejects.toThrow('not-found');
 });
 it('shows only runtime-configured legal contact details on the dedicated page',async()=>{
  vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_LEGAL_NOTICE_ENABLED','true');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','QA Address 1, 1000 Test City, Belgium');
  render(await PrivacyPage());expect(screen.getByRole('heading',{name:'Legal & privacy'})).toBeInTheDocument();expect(screen.getByText('QA Address 1, 1000 Test City, Belgium')).toBeInTheDocument();expect(screen.getByText('CloudCosmos BV')).toBeInTheDocument();expect(screen.getByText(/Google sign-in and session protection/)).toBeInTheDocument();expect(screen.queryByText(/password recovery and session protection/)).toBeNull();expect(screen.getByRole('link',{name:'support@crankdoc.com'})).toHaveAttribute('href','mailto:support@crankdoc.com');expect(screen.getByRole('link',{name:'NHTSA VIN decoder'})).toBeInTheDocument();expect(metadata.robots).toMatchObject({index:false,follow:true});
 });
 it('never exposes the page on the legacy site or permits a fake short postal address',async()=>{
  vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','vercel');vi.stubEnv('CRANKDOC_LEGAL_NOTICE_ENABLED','true');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','QA Address 1, 1000 Test City, Belgium');await expect(PrivacyPage()).rejects.toThrow('not-found');
  vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_LEGAL_REGISTERED_OFFICE','PO Box');await expect(PrivacyPage()).rejects.toThrow('not-found');
 });
});

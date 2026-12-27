import {render,screen,waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach,describe,expect,it,vi} from 'vitest'
import {RecoveryForm} from './RecoveryForm'
const {recoverErasureWithEmail,beginNativeOAuth,finishErasureOAuth}=vi.hoisted(()=>({recoverErasureWithEmail:vi.fn(),beginNativeOAuth:vi.fn(),finishErasureOAuth:vi.fn()}))
vi.mock('@/lib/gcp/firebase-browser',()=>({recoverErasureWithEmail,beginNativeOAuth,finishErasureOAuth}))
const id='11111111-1111-4111-8111-111111111111'
beforeEach(()=>{vi.clearAllMocks();finishErasureOAuth.mockResolvedValue(null);recoverErasureWithEmail.mockResolvedValue({status:'durable',requestId:id})})
describe('receipt-only recovery UI',()=>{
 it('explains that it never reopens the workspace and displays the existing verified receipt via Google',async()=>{finishErasureOAuth.mockResolvedValue({status:'durable',requestId:id});render(<RecoveryForm providers={['google','apple']} supportEmail="support@example.test"/>);expect(screen.getByText(/does not reopen your workspace/i)).toBeInTheDocument();await waitFor(()=>expect(screen.getByText(id)).toBeInTheDocument());expect(screen.queryByLabelText('Email')).toBeNull();expect(screen.queryByLabelText('Password')).toBeNull();expect(screen.queryByRole('button',{name:/verify with Apple|delete account/i})).toBeNull()});
 it('offers the completion-only page without Google and a private code after verified receipt',async()=>{
  const code='cd1.'+id+'.1798300000.'+'A'.repeat(43)
  finishErasureOAuth.mockResolvedValue({status:'durable',requestId:id,completionCode:code})
  render(<RecoveryForm providers={['google']} supportEmail="support@example.test" completionEnabled/>)
  await waitFor(()=>expect(screen.getByText(code)).toBeVisible())
  expect(screen.getByRole('link',{name:'Check deletion completion'})).toHaveAttribute('href','/account/erasure/completion')
 })
 it('offers support rather than passwords when Google is unavailable',()=>{render(<RecoveryForm providers={[]} supportEmail="support@example.test"/>);expect(screen.getByRole('link',{name:'support@example.test'})).toBeInTheDocument();expect(screen.queryByLabelText('Password')).toBeNull()})
 it('shows pending instead of confirmation for a recovered receipt outage',async()=>{finishErasureOAuth.mockResolvedValue({status:'pending',requestId:id});render(<RecoveryForm providers={['google']} supportEmail="support@example.test"/>);await waitFor(()=>expect(screen.getByText(/not yet durably confirmed/i)).toBeInTheDocument());expect(screen.getByText(id)).toBeInTheDocument();expect(screen.getByRole('link',{name:'support@example.test'})).toHaveAttribute('href','mailto:support@example.test')});
 it('offers the approved provider and stays in the recovery flow',async()=>{const u=userEvent.setup();render(<RecoveryForm providers={['google']} supportEmail="support@example.test"/>);await waitFor(()=>expect(screen.getByRole('button',{name:'Verify with Google'})).toBeEnabled());await u.click(screen.getByRole('button',{name:'Verify with Google'}));expect(beginNativeOAuth).toHaveBeenCalledWith('google')});
})

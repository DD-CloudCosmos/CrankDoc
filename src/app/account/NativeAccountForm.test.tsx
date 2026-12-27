import {render,screen,fireEvent,waitFor} from '@testing-library/react'
import {describe,it,expect,vi} from 'vitest'
import {NativeAccountForm} from './NativeAccountForm'
const {beginNativeOAuth,finishNativeOAuth}=vi.hoisted(()=>({beginNativeOAuth:vi.fn(),finishNativeOAuth:vi.fn(async()=>false)}))
vi.mock('@/lib/gcp/firebase-browser',()=>({beginNativeOAuth,finishNativeOAuth,nativeEmailSignIn:vi.fn(),nativeEmailRegistration:vi.fn(),nativePasswordRecovery:vi.fn(),nativeLogout:vi.fn()}))
describe('native Google-only entry',()=>{
 it('offers Google without any email, password, recovery or alternate provider controls',async()=>{
  render(<NativeAccountForm signedIn={false} next="/garage" providers={['google','apple']} registrationEnabled={false}/>)
  expect(screen.queryByLabelText('Email')).toBeNull();expect(screen.queryByLabelText('Password')).toBeNull();expect(screen.queryByRole('button',{name:/forgot password|continue with apple|create an account/i})).toBeNull()
  await waitFor(()=>expect(screen.getByRole('button',{name:'Continue with Google'})).toBeEnabled());fireEvent.click(screen.getByRole('button',{name:'Continue with Google'}));expect(beginNativeOAuth).toHaveBeenCalledWith('google')
 })
 it('keeps new-account registration closed without implying password signup',()=>{render(<NativeAccountForm signedIn={false} next="/garage" providers={['google']}/>);expect(screen.getByText(/account creation is not open yet/i)).toBeInTheDocument()})
 it('fails closed when the Google provider is not configured',()=>{render(<NativeAccountForm signedIn={false} next="/garage" providers={[]}/>);expect(screen.getByText(/sign-in is unavailable/i)).toBeInTheDocument();expect(screen.queryByRole('button',{name:/sign in|continue with google/i})).toBeNull();expect(screen.queryByLabelText('Password')).toBeNull()})
 it('does not reintroduce a password form when account creation is later enabled',()=>{render(<NativeAccountForm signedIn={false} next="/garage" providers={['google']} registrationEnabled/>);expect(screen.getByRole('button',{name:'Continue with Google'})).toBeInTheDocument();expect(screen.queryByLabelText('Password')).toBeNull();expect(screen.queryByRole('button',{name:'Create an account'})).toBeNull()})
})

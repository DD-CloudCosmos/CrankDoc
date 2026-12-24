import { render,screen,fireEvent } from '@testing-library/react'
import { describe,it,expect,vi } from 'vitest'
import { NativeAccountForm } from './NativeAccountForm'
vi.mock('@/lib/gcp/firebase-browser',()=>({beginNativeOAuth:vi.fn(),finishNativeOAuth:vi.fn(async()=>false),nativeEmailSignIn:vi.fn(),nativeEmailRegistration:vi.fn(),nativePasswordRecovery:vi.fn(),nativeLogout:vi.fn()}))
describe('native account registration gate',()=>{
  it('does not advertise disabled registration but allows password recovery',()=>{
    render(<NativeAccountForm signedIn={false} next="/garage" providers={[]}/>)
    expect(screen.queryByRole('button',{name:'Create an account'})).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'Forgot password?'}))
    expect(screen.getByRole('heading',{name:'Reset your password'})).toBeTruthy()
    expect(screen.getByRole('button',{name:'Back to sign in'})).toBeTruthy()
  })
  it('shows registration only when explicitly enabled',()=>{
    render(<NativeAccountForm signedIn={false} next="/garage" providers={[]} registrationEnabled/>)
    fireEvent.click(screen.getByRole('button',{name:'Create an account'}))
    expect(screen.getByRole('heading',{name:'Create your account'})).toBeTruthy()
  })
})

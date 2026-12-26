import { render,screen } from '@testing-library/react'
import { beforeEach,describe,it,expect,vi } from 'vitest'
import AccountPage from './page'
const { getAppAccount,applicationAccountsAvailable,redirect }=vi.hoisted(()=>({getAppAccount:vi.fn(),applicationAccountsAvailable:vi.fn(),redirect:vi.fn((path:string)=>{throw new Error('redirect:'+path)})}))
vi.mock('@/lib/app-account',()=>({getAppAccount,applicationAccountsAvailable}))
vi.mock('@/lib/gcp/reference-repository',()=>({nativeReferenceEnabled:()=>true}))
vi.mock('next/navigation',()=>({redirect}))
vi.mock('./NativeAccountForm',()=>({NativeAccountForm:({signedIn,next}:{signedIn:boolean;next:string})=><p>{signedIn?'Account settings':'Sign in'} {next}</p>}))
vi.mock('./AccountForm',()=>({AccountForm:()=>null}))
describe('account entry routing',()=>{
  beforeEach(()=>{vi.clearAllMocks();applicationAccountsAvailable.mockReturnValue(true);getAppAccount.mockResolvedValue({userId:'owner',email:'qa@example.test',native:true})})
  it('takes an already signed-in rider straight into the workshop',async()=>{
    await expect(AccountPage({searchParams:Promise.resolve({})})).rejects.toThrow('redirect:/garage')
    await expect(AccountPage({searchParams:Promise.resolve({error:'unavailable'})})).rejects.toThrow('redirect:/garage')
  })
  it('honors an exact local destination after sign-in',async()=>{
    await expect(AccountPage({searchParams:Promise.resolve({next:'/garage/bikes?make=Honda'})})).rejects.toThrow('redirect:/garage/bikes?make=Honda')
  })
  it('refuses to loop back into login, auth or API routes',async()=>{
    for(const next of ['/account','/%61ccount?manage=1','/auth/callback','/api/gcp/session','https://outside.test/'])await expect(AccountPage({searchParams:Promise.resolve({next})})).rejects.toThrow('redirect:/garage')
  })
  it('preserves explicit account settings and sign-out access',async()=>{
    render(await AccountPage({searchParams:Promise.resolve({manage:'1'})}))
    expect(screen.getByText('Account settings /garage')).toBeInTheDocument()
    expect(redirect).not.toHaveBeenCalled()
  })
  it('still displays the login form for signed-out riders',async()=>{
    getAppAccount.mockResolvedValue(null)
    render(await AccountPage({searchParams:Promise.resolve({next:'/garage/bikes'})}))
    expect(screen.getByText('Sign in /garage/bikes')).toBeInTheDocument()
  })
})

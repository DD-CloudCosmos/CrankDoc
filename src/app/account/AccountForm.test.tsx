import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe,it,expect,vi,beforeEach } from 'vitest'
import { AccountForm } from './AccountForm'
import { signIn } from './actions'
import { replaceDocument } from '@/lib/documentNavigation'
vi.mock('./actions',()=>({signIn:vi.fn(),signUp:vi.fn(),sendRecovery:vi.fn(),setPassword:vi.fn(),signOut:vi.fn()}))
vi.mock('@/lib/documentNavigation',()=>({replaceDocument:vi.fn()}))
describe('Account form',()=>{
  beforeEach(()=>vi.resetAllMocks())
  it('only moves to the private workspace after successful sign-in', async()=>{
    vi.mocked(signIn).mockResolvedValue({ok:true})
    render(<AccountForm/>)
    fireEvent.change(screen.getByLabelText('Email'),{target:{value:'example@example.com'}})
    fireEvent.change(screen.getByLabelText('Password',{selector:'input'}),{target:{value:'example-password'}})
    fireEvent.click(screen.getByRole('button',{name:'Sign in'}))
    await waitFor(()=>expect(replaceDocument).toHaveBeenCalledWith('/garage'))
  })
  it('shows errors and does not navigate for a failed sign-in',async()=>{
    vi.mocked(signIn).mockResolvedValue({ok:false,message:'Check credentials'})
    render(<AccountForm/>)
    fireEvent.change(screen.getByLabelText('Email'),{target:{value:'example@example.com'}})
    fireEvent.change(screen.getByLabelText('Password',{selector:'input'}),{target:{value:'example-password'}})
    fireEvent.click(screen.getByRole('button',{name:'Sign in'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Check credentials')
    expect(replaceDocument).not.toHaveBeenCalled()
  })
})

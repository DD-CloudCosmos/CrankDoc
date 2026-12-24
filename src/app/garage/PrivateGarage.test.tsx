import { act,render,screen,waitFor } from '@testing-library/react'
import { describe,it,expect,vi,beforeEach } from 'vitest'
import { PrivateGarage } from './PrivateGarage'
import { createAuthBrowserClient } from '@/lib/supabase/auth-browser'
import { announceGarageSignOut } from '@/lib/garageSession'
vi.mock('@/lib/supabase/auth-browser',()=>({createAuthBrowserClient:vi.fn()}))
const getUser=vi.fn()
const unsubscribe=vi.fn()
const onAuthStateChange=vi.fn(()=>({data:{subscription:{unsubscribe}}}))
describe('Private garage view boundary',()=>{
  beforeEach(()=>{vi.clearAllMocks();vi.mocked(createAuthBrowserClient).mockReturnValue({auth:{getUser,onAuthStateChange}} as unknown as ReturnType<typeof createAuthBrowserClient>)})
  it('only shows a private workspace after verifying the same owner',async()=>{
    getUser.mockResolvedValue({data:{user:{id:'owner'}},error:null})
    render(<PrivateGarage ownerId="owner"><p>Private motorcycle</p></PrivateGarage>)
    await waitFor(()=>expect(screen.getByText('Private motorcycle')).toBeVisible())
    act(()=>announceGarageSignOut())
    expect(screen.queryByText('Private motorcycle')).not.toBeInTheDocument()
  })
  it('does not render a different owner’s records',async()=>{
    getUser.mockResolvedValue({data:{user:{id:'another-owner'}},error:null})
    render(<PrivateGarage ownerId="owner"><p>Private motorcycle</p></PrivateGarage>)
    await waitFor(()=>expect(screen.queryByText('Private motorcycle')).not.toBeInTheDocument())
    expect(screen.getByRole('link',{name:'Sign in'})).toBeInTheDocument()
  })
})

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Home from './page'
import { getGarageBikeData } from '@/lib/garageBikes.server'
import { applicationAccountsAvailable } from '@/lib/app-account'
import { GARAGE_STORAGE_KEY } from '@/lib/garage'

vi.mock('@/lib/account', () => ({ getAccount: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/app-account',()=>({getAppAccount:vi.fn().mockResolvedValue(null),applicationAccountsAvailable:vi.fn().mockReturnValue(true)}))
vi.mock('@/lib/garageBikes.server', () => ({
  getGarageBikeData: vi.fn(),
}))

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

const bikes = [
  { id: 'bmw-id', make: 'BMW', model: 'R 1250 GS', imageUrl: 'https://x/gs.jpg', imageAlt: 'BMW R 1250 GS', treeCount: 8 },
  { id: 'mt07-id', make: 'Yamaha', model: 'MT-07', imageUrl: 'https://x/mt07.jpg', imageAlt: 'Yamaha MT-07', treeCount: 7 },
  { id: 'nophoto-id', make: 'KYMCO', model: 'Like 125i', imageUrl: null, imageAlt: null, treeCount: 8 },
]

async function renderHome() {
  render(await Home())
}

describe('Guest workspace', () => {
  beforeEach(() => {
    vi.mocked(applicationAccountsAvailable).mockReturnValue(true)
    window.localStorage.clear()
    vi.mocked(getGarageBikeData).mockResolvedValue({ bikes, universalTreeCount: 18 })
  })

  it('offers one primary diagnosis entry, plus secondary tools', async () => {
    await renderHome()
    expect(screen.getByRole('heading', { level: 1, name: 'What are you working on?' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /start diagnosing/i })).toHaveLength(1)
    expect(screen.getByRole('link', { name: /start diagnosing/i })).toHaveAttribute('href', '/diagnose')
    expect(screen.getByRole('link', { name: /look up a fault code/i })).toHaveAttribute('href', '/dtc')
    expect(screen.getByRole('link', { name: 'Roadside check' })).toHaveAttribute('href', '/roadside')
    expect(screen.getByRole('link', { name: 'Electrical Fault Lab' })).toHaveAttribute('href', '/bikes/honda-cb1000r-sc60/brake-light?mode=explore')
    expect(screen.queryByRole('figure')).not.toBeInTheDocument()
  })

  it('does not open onboarding or block diagnosis on a first visit', async () => {
    await renderHome()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start diagnosing' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a bike' })).toBeInTheDocument()
  })

  it('starts optional garage setup at the bike picker; closing returns to Home', async () => {
    const user = userEvent.setup()
    await renderHome()
    await user.click(screen.getByRole('button', { name: 'Add a bike' }))
    expect(screen.getByRole('dialog', { name: 'Your Garage' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start diagnosing' })).toBeInTheDocument()
  })

  it('retains the primary action even when bike data is unavailable', async () => {
    vi.mocked(getGarageBikeData).mockResolvedValue({ bikes: [], universalTreeCount: 0 })
    await renderHome()
    expect(screen.getByRole('link', { name: 'Start diagnosing' })).toHaveAttribute('href', '/diagnose')
  })

  it("shows the user's garage once onboarded", async () => {
    window.localStorage.setItem(
      GARAGE_STORAGE_KEY,
      JSON.stringify({ bikeIds: ['mt07-id'], skill: 'home', onboarded: true })
    )
    await renderHome()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const garage = screen.getByRole('heading', { name: 'Your Garage' }).closest('section')!
    expect(within(garage).getByRole('link', { name: 'Diagnose Yamaha MT-07' })).toHaveAttribute('href', '/diagnose?bike=mt07-id')
  })

  it('shows the safety disclaimer', async () => {
    window.localStorage.setItem(GARAGE_STORAGE_KEY, JSON.stringify({ onboarded: true }))
    await renderHome()
    expect(screen.getByText(/diagnostic guidance for educational reference only/i)).toBeInTheDocument()
  })
})

it('shows saved diagnostic cases without forcing the user into a prior session', async () => {
  window.localStorage.clear()
  vi.mocked(getGarageBikeData).mockResolvedValue({ bikes, universalTreeCount: 18 })
  window.localStorage.setItem('crankdoc:job:v1:test-tree:general',JSON.stringify({title:'No start',history:['start','step2'],updatedAt:'2026-12-24T00:00:00Z'}))
  await renderHome()
  expect(screen.getByRole('link', { name: /continue diagnosis: no start/i })).toHaveAttribute('href', '/diagnose/test-tree')
  expect(screen.getByRole('link', { name: 'Start diagnosing' })).toBeInTheDocument()
})

it('guest-only workspace offers local garage and backup without a non-working account CTA',async()=>{
 vi.mocked(applicationAccountsAvailable).mockReturnValue(false)
 await renderHome()
 expect(screen.queryByRole('link',{name:'Sign in'})).not.toBeInTheDocument()
 expect(screen.getByRole('link',{name:/back up or move guest records/i})).toHaveAttribute('href','/guest-transfer')
 expect(document.getElementById('guest-garage')).toContainElement(screen.getByRole('heading',{name:'Your Garage'}))
})

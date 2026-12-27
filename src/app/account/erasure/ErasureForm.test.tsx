import { render,screen,fireEvent,waitFor } from '@testing-library/react'
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {ErasureForm} from './ErasureForm'
const {fetchMock,nativeLogout,announceGarageSignOut,replaceDocument}=vi.hoisted(()=>({fetchMock:vi.fn(),nativeLogout:vi.fn(),announceGarageSignOut:vi.fn(),replaceDocument:vi.fn()}))
vi.mock('@/lib/gcp/firebase-browser',()=>({nativeLogout}))
vi.mock('@/lib/garageSession',()=>({announceGarageSignOut}))
vi.mock('@/lib/documentNavigation',()=>({replaceDocument}))
const id='11111111-1111-4111-8111-111111111111',binding='B'.repeat(43),csrf='A'.repeat(43)
const props={emailAddress:'rider@example.test',recent:true,pending:false,binding,supportEmail:'privacy@example.test'}
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('fetch',fetchMock);nativeLogout.mockResolvedValue(undefined)})
afterEach(()=>vi.unstubAllGlobals())
describe('owner deletion confirmation and pending recovery UI',()=>{
 it('requires explicit exact phrase and sends session binding; outage is pending, retry is read-only and no logout',async()=>{
  render(<ErasureForm {...props}/>);const submit=screen.getByRole('button',{name:'Request irreversible account deletion'});expect(submit).toBeDisabled()
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'DELETE MY ACCOUNT'}});expect(submit).toBeEnabled()
  fetchMock.mockResolvedValueOnce(reply({csrf})).mockResolvedValueOnce(reply({ok:false,status:'pending-durable-confirmation',requestId:id},503))
  fireEvent.click(submit);await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('durable receipt is not confirmed'))
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({csrf,confirm:'DELETE MY ACCOUNT',binding});expect(screen.queryByRole('button',{name:'Sign out after saving your reference'})).toBeNull();expect(nativeLogout).not.toHaveBeenCalled()
  fetchMock.mockResolvedValueOnce(reply({csrf})).mockResolvedValueOnce(reply({ok:true,status:'durably-received',requestId:id},202))
  fireEvent.click(screen.getByRole('button',{name:'Check or retry existing request'}));await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('durably received'))
  expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({csrf,action:'retry'});expect(nativeLogout).not.toHaveBeenCalled();expect(screen.getByRole('button',{name:'Sign out after saving your reference'})).toBeVisible()
 })
 it('shows a private completion code only after durable receipt and never adds it to a URL',async()=>{
  const code='cd1.'+id+'.1798300000.'+'A'.repeat(43)
  render(<ErasureForm {...props} completionEnabled/>)
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'DELETE MY ACCOUNT'}})
  fetchMock.mockResolvedValueOnce(reply({csrf})).mockResolvedValueOnce(reply({ok:true,status:'durably-received',requestId:id,completionCode:code},202))
  fireEvent.click(screen.getByRole('button',{name:'Request irreversible account deletion'}))
  await waitFor(()=>expect(screen.getByText(code)).toBeVisible())
  expect(screen.getByRole('link',{name:'Check deletion completion'})).toHaveAttribute('href','/account/erasure/completion')
  expect(screen.getByRole('button',{name:'Sign out after saving your reference'})).toBeEnabled()
 })
 it('keeps durable receipt and sign-out available even if completion code delivery failed',async()=>{
  render(<ErasureForm {...props} completionEnabled/>)
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'DELETE MY ACCOUNT'}})
  fetchMock.mockResolvedValueOnce(reply({csrf})).mockResolvedValueOnce(reply({ok:true,status:'durably-received',requestId:id},202))
  fireEvent.click(screen.getByRole('button',{name:'Request irreversible account deletion'}))
  await waitFor(()=>expect(screen.getByText(/private completion code is unavailable/i)).toBeVisible())
  expect(screen.getByRole('button',{name:'Check or retry existing request'})).toBeVisible()
  expect(screen.getByRole('button',{name:'Sign out after saving your reference'})).toBeEnabled()
 })
 it('stale session cannot submit new request; checks for a pending marker before reauth signout',async()=>{
  render(<ErasureForm {...props} recent={false} binding={null}/>);expect(screen.queryByRole('button',{name:'Request irreversible account deletion'})).toBeNull()
  fetchMock.mockResolvedValueOnce(reply({csrf})).mockResolvedValueOnce(reply({ok:false,status:'pending-durable-confirmation',requestId:id},503))
  fireEvent.click(screen.getByRole('button',{name:'Check pending status and sign in again'}));await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('not confirmed'));expect(nativeLogout).not.toHaveBeenCalled()
 })
})

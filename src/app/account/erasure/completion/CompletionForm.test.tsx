import {render,screen,fireEvent,waitFor} from '@testing-library/react'
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {CompletionForm,completionFetchCredentials} from './CompletionForm'
const fetchMock=vi.fn(),code='cd1.11111111-1111-4111-8111-111111111111.1798300000.'+'A'.repeat(43)
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('fetch',fetchMock)})
afterEach(()=>vi.unstubAllGlobals())
describe('status only without account session',()=>{
 it('allows the exact private staging IAP transport only; all other origins and production omit credentials',()=>{
  const stage='https://crankdoc-web-422326180444.europe-west1.run.app'
  expect(completionFetchCredentials('staging',stage)).toBe('same-origin')
  expect(completionFetchCredentials('production',stage)).toBe('omit')
  expect(completionFetchCredentials('staging','https://crankdoc.com')).toBe('omit')
  expect(completionFetchCredentials('production','https://crankdoc.com')).toBe('omit')
  expect(completionFetchCredentials(undefined,stage)).toBe('omit')
 })
 it('rejects an opaque UUID alone; accepts private code in POST only without credentials or URL',async()=>{
  render(<CompletionForm supportEmail="support@example.test"/>)
  const input=screen.getByLabelText('Private completion code'),submit=screen.getByRole('button',{name:'Check completion'})
  fireEvent.change(input,{target:{value:'11111111-1111-4111-8111-111111111111'}});fireEvent.click(submit)
  expect(fetchMock).not.toHaveBeenCalled()
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ok:true,status:'complete'}),{status:200}))
  fireEvent.change(input,{target:{value:code}});fireEvent.click(submit)
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('verified as complete'))
  expect(fetchMock).toHaveBeenCalledWith('/api/gcp/erasure/completion',expect.objectContaining({method:'POST',credentials:'omit',cache:'no-store',body:JSON.stringify({code})}))
  expect(input).toHaveValue('')
 })
 it('does not claim completion for pending or unavailable',async()=>{
  render(<CompletionForm supportEmail="support@example.test"/>)
  const input=screen.getByLabelText('Private completion code')
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ok:true,status:'pending'}),{status:200}))
  fireEvent.change(input,{target:{value:code}});fireEvent.click(screen.getByRole('button',{name:'Check completion'}))
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('still being processed'))
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ok:false,code:'unavailable'}),{status:404}))
  fireEvent.change(input,{target:{value:code}});fireEvent.click(screen.getByRole('button',{name:'Check completion'}))
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('unavailable'))
 })
})

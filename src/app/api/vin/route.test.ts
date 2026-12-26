import { describe, it, expect, vi, beforeEach,afterEach } from 'vitest'

// Mock global fetch
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

const request = (body: unknown, origin='http://localhost') => new Request('http://localhost/api/vin', {
  method:'POST', headers:{'content-type':'application/json',origin},body:JSON.stringify(body)
})
afterEach(()=>vi.unstubAllEnvs())
describe('POST /api/vin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not send a VIN overseas when native external lookup is not explicitly enabled', async()=>{
    vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google');vi.stubEnv('CRANKDOC_NHTSA_LOOKUP_ENABLED','false');
    const {POST}=await import('./route');const response=await POST(request({vin:'12345678901234567'}));
    expect(response.status).toBe(503);expect(mockFetch).not.toHaveBeenCalled();
  });

  it('returns 400 when VIN parameter is missing', async () => {
    const { POST } = await import('./route')
    const response = await POST(request({}))
    expect(response.status).toBe(400)
  })

  it('returns 400 when VIN is not 17 characters', async () => {
    const { POST } = await import('./route')
    const response = await POST(request({vin:'TOOSMALL'}))
    expect(response.status).toBe(400)
  })

  it('rejects unreliable upstream decode even with HTTP 200', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ Results: [{ Make: 'SHERMAN + REILLY', ErrorCode: '1,11,14,400' }] }) })
    const { POST } = await import('./route')
    const response = await POST(request({vin:'12345678901234567'}))
    expect(response.status).toBe(422)
    expect((await response.json()).error).toMatch(/could not reliably decode/)
  })

  it('returns decoded VIN data on success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        Results: [
          {
            Make: 'Honda',
            Model: 'CBR600RR',
            ModelYear: '2020',
            VehicleType: 'MOTORCYCLE',
            DisplacementL: '0.599',
            EngineCylinders: '4',
            FuelTypePrimary: 'Gasoline',
            TransmissionStyle: 'Manual',
            ErrorCode: '0',
            ErrorText: '',
          },
        ],
      }),
    })

    const { POST } = await import('./route')
    const response = await POST(request({vin:'12345678901234567'}))
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.make).toBe('Honda')
    expect(data.model).toBe('CBR600RR')
    expect(data.year).toBe(2020)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('https://vpic.nhtsa.dot.gov/'),expect.objectContaining({cache:'no-store',signal:expect.any(AbortSignal)}))
  })
  it('does not process a VIN embedded in a GET URL', async () => {
    const { GET } = await import('./route')
    const response = await GET()
    expect(response.status).toBe(405)
    expect(mockFetch).not.toHaveBeenCalled()
  })
  it('rejects an oversized body before any upstream call', async () => {
    const { POST } = await import('./route')
    const response = await POST(request({vin:'x'.repeat(1000)}))
    expect(response.status).toBe(413)
    expect(mockFetch).not.toHaveBeenCalled()
  })
  it('rejects a foreign origin before any upstream call', async () => {
    const { POST } = await import('./route')
    const response = await POST(request({vin:'12345678901234567'},'https://other.example'))
    expect(response.status).toBe(403)
    expect(mockFetch).not.toHaveBeenCalled()
  })
  it('rejects malformed or extra account information and invalid VIN characters', async () => {
    const { POST } = await import('./route')
    expect((await POST(request({vin:'12345678901234567',email:'synthetic@example.test'}))).status).toBe(400)
    expect((await POST(request({vin:'I1234567890123456'}))).status).toBe(400)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

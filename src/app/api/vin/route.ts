import { NextResponse } from 'next/server'
import { readBoundedBody } from '@/lib/gcp/request-body'
import { vinLookupEnabled } from '@/lib/gcp/vin-lookup'
import { trustedOrigin } from '@/lib/gcp/session-security'
import type { VinDecodedResult } from '@/types/database.types'

const NHTSA_API_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues'

function valueOrNull(val: unknown): string | null {
  if (typeof val === 'string' && val.trim() !== '') return val.trim()
  return null
}

function json(body: unknown, status=200, headers: Record<string,string>={}) {
  return NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',...headers}})
}

// Do not accept VINs in request URLs, which commonly enter access logs.
export function GET(): NextResponse {
  return json({error:'Use the VIN decoder form to submit a VIN.'},405,{Allow:'POST'})
}

export async function POST(request: Request): Promise<NextResponse> {
  if(!vinLookupEnabled())return json({error:'VIN lookup is temporarily unavailable. Choose your bike manually.'},503)
  let origin: string
  try { origin=new URL(process.env.CRANKDOC_GCP_SITE_URL || request.url).origin } catch { return json({error:'Invalid request.'},403) }
  if (!trustedOrigin(request,origin)) return json({error:'Invalid request.'},403)
  let vin: string
  try {
    const raw=await readBoundedBody(request,128)
    if(raw===null)return json({error:'Invalid request.'},413)
    const body: unknown=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
    if(typeof body!=='object'||body===null||Array.isArray(body)||Object.keys(body).length!==1||!('vin' in body)||typeof body.vin!=='string')return json({error:'VIN parameter is required'},400)
    vin=body.vin
  } catch {return json({error:'Invalid request.'},400)}

  if (!vin) {
    return json({ error: 'VIN parameter is required' },400)
  }

  if (vin.length !== 17) {
    return json({ error: 'VIN must be exactly 17 characters' },400)
  }

  if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) return json({ error: 'VIN has invalid characters. Check the frame label.' },400)

  try {
    const response = await fetch(`${NHTSA_API_URL}/${vin.toUpperCase()}?format=json`,{cache:'no-store',signal:AbortSignal.timeout(8000),redirect:'error'})

    if (!response.ok) {
      return json({ error: 'Failed to decode VIN' },502)
    }

    const data = await response.json()
    const result = data.Results?.[0] as Record<string, string> | undefined

    if (!result) {
      return json({ error: 'No results from NHTSA' },502)
    }

    const yearStr = valueOrNull(result.ModelYear)
    const errorCode = valueOrNull(result.ErrorCode)
    if (errorCode && errorCode.split(',').some(code => code.trim() !== '0')) {
      return json({ error: 'The US NHTSA database could not reliably decode this VIN. Check the VIN or choose your bike manually.' },422)
    }
    if (result.VehicleType?.toUpperCase() !== 'MOTORCYCLE' || !result.Make || !result.Model || !yearStr || !/^\d{4}$/.test(yearStr)) {
      return json({ error: 'No reliable motorcycle match. Choose the exact make, model and year manually.' },422)
    }

    const decoded: VinDecodedResult = {
      make: valueOrNull(result.Make),
      model: valueOrNull(result.Model),
      year: yearStr ? parseInt(yearStr, 10) : null,
      vehicleType: valueOrNull(result.VehicleType),
      engineSize: valueOrNull(result.DisplacementL),
      fuelType: valueOrNull(result.FuelTypePrimary),
      displacement: valueOrNull(result.DisplacementL),
      cylinders: valueOrNull(result.EngineCylinders),
      transmissionType: valueOrNull(result.TransmissionStyle),
      errorCode: valueOrNull(result.ErrorCode),
      errorText: valueOrNull(result.ErrorText),
    }

    return json(decoded)
  } catch {
    return json({ error: 'Failed to connect to NHTSA API' },502)
  }
}

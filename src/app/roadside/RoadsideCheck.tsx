'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { assessRoadside, roadsideSymptoms, type RoadsideLocation, type RoadsideSymptom } from '@/lib/roadsideTriage'

const LOCATIONS: { value: RoadsideLocation; label: string }[] = [
  { value: 'parked', label: 'Yes, I am safely parked away from moving traffic' },
  { value: 'unsafe', label: 'No, I am on or close to a traffic lane' },
  { value: 'unsure', label: 'I am not sure' },
]

export function RoadsideCheck() {
  const [location, setLocation] = useState<RoadsideLocation | null>(null)
  const [symptoms, setSymptoms] = useState<RoadsideSymptom[]>([])
  const [none, setNone] = useState(false)
  const assessment = assessRoadside(location, symptoms, none)
  const danger = assessment === 'emergency' || assessment === 'location' || assessment === 'recovery'
  function toggle(id: RoadsideSymptom) {
    setNone(false)
    setSymptoms(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])
  }
  function reset() { setSymptoms([]); setLocation(null); setNone(false) }
  return <div className="space-y-5">
    <div className="flex gap-3 rounded-[20px] border border-separator bg-card p-4">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-caution-foreground" aria-hidden="true" />
      <div><p className="font-semibold">Do not use this while riding.</p><p className="mt-1 text-sm text-muted-foreground">If you are in danger, focus on reaching safety, not on this questionnaire. Contact local emergency services if someone is injured or there is immediate danger.</p></div>
    </div>
    <fieldset className="space-y-3 rounded-[20px] bg-card p-4 shadow-card sm:p-6">
      <legend className="sr-only">Are you safely parked?</legend>
      <h2 className="text-xl font-semibold">1. Are you safely parked?</h2>
      {LOCATIONS.map(item => <label key={item.value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-separator p-3 text-sm focus-within:ring-2 focus-within:ring-ring"><input type="radio" name="roadside-location" value={item.value} checked={location === item.value} onChange={() => setLocation(item.value)} className="h-5 w-5 shrink-0 accent-primary" />{item.label}</label>)}
    </fieldset>
    {location === 'parked' && <fieldset className="space-y-3 rounded-[20px] bg-card p-4 shadow-card sm:p-6">
      <legend className="sr-only">What have you noticed?</legend>
      <h2 className="text-xl font-semibold">2. What have you noticed?</h2>
      <p className="text-sm text-muted-foreground">Select all that apply based on what you already know. Do not start the engine or test-ride to find out.</p>
      {roadsideSymptoms.map(item => <label key={item.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-separator p-3 text-sm focus-within:ring-2 focus-within:ring-ring"><input type="checkbox" checked={symptoms.includes(item.id)} onChange={() => toggle(item.id)} className="h-5 w-5 shrink-0 accent-primary" />{item.label}</label>)}
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-separator p-3 text-sm focus-within:ring-2 focus-within:ring-ring"><input type="checkbox" checked={none} disabled={symptoms.length > 0} onChange={event => setNone(event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" />None of these symptoms observed</label>
    </fieldset>}
    <section aria-label="Next step" aria-live="polite" className={`rounded-[20px] border border-separator p-4 shadow-card sm:p-6 ${danger ? 'bg-danger-background text-danger-foreground' : 'bg-card'}`}>
      {assessment === 'emergency' ? <><h2 className="text-xl font-semibold">Emergency: seek help now</h2><p className="mt-2">Contact local emergency services immediately from a place of safety. Keep away from traffic, fire and leaking fuel. Do not attempt repairs.</p></> : assessment === 'location' ? <><h2 className="text-xl font-semibold">Get to a place of safety first</h2><p className="mt-2">Do not diagnose or work beside moving traffic. If you cannot reach safety, or there is a hazard or injury, contact local emergency services. Follow their directions.</p></> : assessment === 'recovery' ? <><h2 className="text-xl font-semibold">Do not ride. Arrange recovery or inspection.</h2><p className="mt-2">Once safely stopped, switch off the engine when safe. Do not restart, touch hot parts, open a hot cooling system or attempt roadside repairs. Contact roadside assistance or a qualified mechanic.</p></> : assessment === 'parked-only' ? <><h2 className="text-xl font-semibold">Troubleshoot only while safely parked</h2><p className="mt-2 text-sm text-muted-foreground">You have not reported a listed red flag. That does not establish roadworthiness. If the cause is unknown, the fault persists or you have any doubt, arrange recovery or professional inspection before riding.</p><Button asChild className="mt-4"><Link href="/diagnose">Browse parked diagnostic guides</Link></Button></> : <><h2 className="text-xl font-semibold">Answer the questions above</h2><p className="mt-2 text-sm text-muted-foreground">If you are uncertain about any fault, stop and seek advice or recovery.</p></>}
      <p className="mt-3 text-sm">CrankDoc cannot confirm that any motorcycle is safe to ride.</p>
    </section>
    {(location || symptoms.length || none) ? <Button type="button" variant="outline" onClick={reset}>Start over</Button> : null}
  </div>
}

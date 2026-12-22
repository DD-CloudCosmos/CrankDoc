export const roadsideSymptoms = [
  { id: 'danger', label: 'Someone is injured, there is a fire, or the bike is creating an immediate traffic danger', severity: 'emergency' },
  { id: 'fuel', label: 'Fuel leak, strong fuel smell, smoke or burning smell', severity: 'recovery' },
  { id: 'control', label: 'Braking, tyre, wheel, steering or suspension problem', severity: 'recovery' },
  { id: 'warning', label: 'Oil-pressure, overheating or serious warning light; warning meaning unknown', severity: 'recovery' },
  { id: 'running', label: 'Engine cuts out, loses power unexpectedly, or makes a severe unusual noise', severity: 'recovery' },
  { id: 'electrical', label: 'Essential lights, signals or electrical controls are not working', severity: 'recovery' },
  { id: 'damage', label: 'Crash damage, loose parts or an unexplained fluid leak', severity: 'recovery' },
  { id: 'unknown', label: 'I am unsure whether something safety-critical is affected', severity: 'recovery' },
] as const

export type RoadsideSymptom = typeof roadsideSymptoms[number]['id']
export type RoadsideLocation = 'parked' | 'unsafe' | 'unsure'
export type RoadsideAssessment = 'incomplete' | 'emergency' | 'location' | 'recovery' | 'parked-only'

/** An absence of selected symptoms never establishes roadworthiness. */
export function assessRoadside(location: RoadsideLocation | null, symptoms: readonly RoadsideSymptom[], noListedSymptoms: boolean): RoadsideAssessment {
  if (symptoms.includes('danger')) return 'emergency'
  if (location === 'unsafe' || location === 'unsure') return 'location'
  if (symptoms.length) return 'recovery'
  if (location !== 'parked' || !noListedSymptoms) return 'incomplete'
  return 'parked-only'
}

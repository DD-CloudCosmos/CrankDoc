import { describe, expect, it } from 'vitest'
import { generalGuidesForBike, matchesSymptom } from './diagnosticScope'
import type { DiagnosticTree } from '@/types/database.types'
const guide = (title: string, description = '') => ({ title, description, motorcycle_id: null }) as DiagnosticTree

describe('general diagnostic scope', () => {
  const guides = [guide("Engine Won't Start"), guide('Scooter CVT Belt Diagnosis'), guide('Chain and Sprocket Issues'), guide('Scooter Battery and Charging System')]
  it('only offers conservative general tasks for a motorcycle, not scooter or unknown drivetrain-specific jobs', () => {
    expect(generalGuidesForBike(guides, 'naked').map(g => g.title)).toEqual(["Engine Won't Start"])
  })
  it('offers scooter-specific guides only for a scooter', () => {
    expect(generalGuidesForBike(guides, 'scooter').map(g => g.title)).toEqual(['Scooter CVT Belt Diagnosis', 'Scooter Battery and Charging System'])
  })
  it('matches natural symptom text and contractions', () => {
    expect(matchesSymptom(guide("Engine Won't Start", 'Battery and starter'), 'wont start')).toBe(true)
    expect(matchesSymptom(guide('Rough Idle / Stalling', 'Stalls at idle'), 'stall idle')).toBe(true)
    expect(matchesSymptom(guide('Brake Problems'), 'battery')).toBe(false)
  })
})

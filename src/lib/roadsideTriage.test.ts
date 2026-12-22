import { describe, expect, it } from 'vitest'
import { assessRoadside, roadsideSymptoms } from './roadsideTriage'

describe('roadside triage', () => {
  it('requires an explicit parked and symptom confirmation', () => {
    expect(assessRoadside(null, [], true)).toBe('incomplete')
    expect(assessRoadside('parked', [], false)).toBe('incomplete')
    expect(assessRoadside('parked', [], true)).toBe('parked-only')
  })
  it.each(roadsideSymptoms)('does not clear safety-critical issue $id', ({id,severity}) => {
    expect(assessRoadside('parked', [id], true)).toBe(severity)
  })
  it('prioritizes actual emergency and the safety of the location', () => {
    expect(assessRoadside('unsafe', ['control', 'danger'], true)).toBe('emergency')
    expect(assessRoadside('unsafe', ['warning'], false)).toBe('location')
    expect(assessRoadside('unsure', [], true)).toBe('location')
    expect(assessRoadside(null, ['fuel'], false)).toBe('recovery')
  })
})

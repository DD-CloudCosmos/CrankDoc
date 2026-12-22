import { describe, expect, it } from 'vitest'
import { findWorkshopCard, workshopCardForBike, workshopCards } from './workshopCards'
import { cb1000r } from './cb1000r'
import { cb650r } from './cb650r'

describe('source-backed workshop cards', () => {
  it('only serves exact known model years', () => {
    expect(workshopCardForBike(cb1000r)?.slug).toBe('honda-cb1000r-2008')
    expect(workshopCardForBike(cb650r)?.slug).toBe('honda-cb650ra-2023')
    expect(workshopCardForBike({...cb650r,year_start:2024,year_end:2024})).toBeUndefined()
    expect(workshopCardForBike({...cb1000r,year_end:null})).toBeUndefined()
    expect(findWorkshopCard('unknown')).toBeUndefined()
  })
  it('retains the complete model-specific oil capacity and chain conditions', () => {
    const first = workshopCards[0].sections.flatMap(s=>s.rows)
    const second = workshopCards[1].sections.flatMap(s=>s.rows)
    expect(first.find(row=> row.label==='Engine Oil capacity')?.value).toContain('3.0 L with filter')
    expect(second.find(row=> row.label==='Engine Oil capacity')?.value).toContain('2.6 L with filter')
    expect(second.find(row=> row.label==='Chain slack')?.value).toContain('do not ride if slack exceeds 50 mm')
    expect(second.some(row=>row.label==='Clutch Fluid')).toBe(false)
    expect(second.some(row=>/torque/i.test(row.label))).toBe(false)
  })
})

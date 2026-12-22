import { cb1000r, cb1000rFluids, cb1000rSpecSections, supportsBrakeLesson } from './cb1000r'
import { cb650r, cb650rFluids, cb650rSpecSections, cb650rManualUrl, supportsCB650RReference } from './cb650r'
import type { Motorcycle } from '@/types/database.types'

interface Row { label: string; value: string }
interface Section { title: string; rows: Row[] }
interface Fluid { label: string; capacity: string | null; spec: string | null }
export interface WorkshopCard {
  slug: string
  model: string
  scope: string
  referencePath: string
  bikeId: string
  source: string
  sourceUrl?: string
  sections: Section[]
}

const LABELS = ['Front pressure, cold', 'Rear pressure, cold', 'Front tyre', 'Rear tyre', 'Chain slack', 'Clutch lever free play', 'Throttle grip free play', 'Spark plugs', 'Spark plug gap']
const FLUIDS = ['Engine Oil', 'Coolant', 'Brake Fluid', 'Clutch Fluid', 'Drive Chain Lubricant']

/** Retain the full source strings, including conditions; never synthesize missing figures. */
function selectSections(sections: Section[], fluids: Fluid[]): Section[] {
  const rows = sections.flatMap(section => section.rows)
  const pick = (labels: string[]) => labels.flatMap(label => rows.filter(row => row.label === label))
  return [
    {title:'Tyres and cold pressure', rows:pick(LABELS.slice(0,4))},
    {title:'Controls and maintenance', rows:pick(LABELS.slice(4))},
    {title:'Fluids', rows:FLUIDS.flatMap(label => fluids.filter(fluid => fluid.label === label).flatMap(fluid => [
      ...(fluid.spec ? [{label:fluid.label, value:fluid.spec}] : []),
      ...(fluid.capacity ? [{label:`${fluid.label} capacity`, value:fluid.capacity}] : []),
    ]))},
  ].filter(section => section.rows.length > 0)
}

export const workshopCards: WorkshopCard[] = [
  { slug:'honda-cb1000r-2008', model:'Honda CB1000R / CB1000RA', scope:'2008 SC60 service-manual reference. ABS and non-ABS differ; check the correct variant and market.', referencePath:'/bikes/honda-cb1000r-sc60', bikeId:cb1000r.id, source:'Honda CB1000R/RA service manual, April 2008, pages 1-5 to 1-12 and maintenance section 3. Obtain the correct manual from Honda.', sourceUrl:'https://www.techinfo.honda-eu.com/en/motorcycle', sections:selectSections(cb1000rSpecSections, cb1000rFluids) },
  { slug:'honda-cb650ra-2023', model:'Honda CB650RA', scope:'2023 European ABS manual-clutch model. Not the 2024 redesign or E-Clutch.', referencePath:'/bikes/honda-cb650ra-2023', bikeId:cb650r.id, source:'Honda European owner’s manual 32MKYH100, pages 69–70, 94–95, 98 and 131–133.', sourceUrl:cb650rManualUrl, sections:selectSections(cb650rSpecSections,cb650rFluids) },
]

export function findWorkshopCard(slug: string): WorkshopCard | undefined { return workshopCards.find(card => card.slug === slug) }
export function workshopCardForBike(bike: Pick<Motorcycle,'make'|'model'|'year_start'|'year_end'>): WorkshopCard | undefined {
  if (supportsBrakeLesson(bike)) return workshopCards[0]
  if (supportsCB650RReference(bike)) return workshopCards[1]
  return undefined
}

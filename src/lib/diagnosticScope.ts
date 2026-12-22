import type { DiagnosticTree } from '@/types/database.types'

/** No model-specific compatibility is implied. Deliberately omit drivetrain-specific
 * guides unless the rider explicitly chooses a general catalogue item. */
const GENERAL_MOTORCYCLE_TITLES = new Set([
  "Engine Won't Start", "Battery Draining / Won't Hold Charge", 'Electrical Faults',
  'Engine Overheating', 'Brake Problems', 'Oil Leak Diagnosis', 'Unusual Engine Noises',
  'Rough Idle / Stalling', 'Suspension Problems',
])
export function generalGuidesForBike(trees: DiagnosticTree[], category: string | null): DiagnosticTree[] {
  if (!category) return []
  return trees.filter(tree => tree.motorcycle_id === null && (
    category.toLowerCase() === 'scooter'
      ? tree.title.startsWith('Scooter ')
      : GENERAL_MOTORCYCLE_TITLES.has(tree.title)
  ))
}

const normalized = (text: string) => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')
export function matchesSymptom(tree: Pick<DiagnosticTree, 'title' | 'description'>, search: string): boolean {
  const words = normalized(search).trim().split(/\s+/).filter(Boolean)
  const haystack = normalized(`${tree.title} ${tree.description ?? ''}`)
  return words.every(word => haystack.includes(word))
}

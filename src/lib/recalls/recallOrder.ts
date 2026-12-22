import type { Recall } from '@/types/database.types'
export function normalizedRecallDate(input: string | null): string {
  if (!input) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input)
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : ''
}
export function sortRecallRows<T extends Pick<Recall, 'report_received_date' | 'id'>>(rows: T[]): T[] {
  return [...rows].sort((a,b) => normalizedRecallDate(b.report_received_date).localeCompare(normalizedRecallDate(a.report_received_date)) || a.id.localeCompare(b.id))
}

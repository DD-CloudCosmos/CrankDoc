/** Construct only PostgREST expressions from bounded alphanumeric tokens and
 * trusted, static field names. Every token must match at least one field. */
export function searchTokens(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length >= 2))].slice(0, 8)
}
export function searchFilter(terms: string[], fields: readonly string[]): string {
  const groups = terms.map(term => fields.map(field => `${field}.ilike.%${term}%`).join(','))
  return groups.length === 1 ? groups[0] : `and(${groups.map(group => `or(${group})`).join(',')})`
}

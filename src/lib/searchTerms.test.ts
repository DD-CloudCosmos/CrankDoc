import { expect, it } from 'vitest'
import { searchFilter, searchTokens } from './searchTerms'
it('requires each token across different model and make fields', () => {
  expect(searchFilter(searchTokens('Honda CB1000R'), ['make', 'model'])).toBe('and(or(make.ilike.%honda%,model.ilike.%honda%),or(make.ilike.%cb1000r%,model.ilike.%cb1000r%))')
})
it('does not inject PostgREST syntax or wildcards', () => {
  expect(searchTokens(' BMW,_%()! R1250GS ')).toEqual(['bmw', 'r1250gs'])
  expect(searchTokens('%()')).toEqual([])
})

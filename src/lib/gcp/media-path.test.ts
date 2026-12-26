import {describe,it,expect} from 'vitest'
import {referenceKey,publicMediaType} from './media-path'
describe('native reference media routing',()=>{
 it('permits only approved reference namespaces',()=>{
  expect(referenceKey('motorcycle-images',['honda','bike.jpg'])).toBe('motorcycle-images/honda/bike.jpg')
  expect(referenceKey('technical-docs',['wiring.svg'])).toBe('technical-docs/wiring.svg')
  expect(referenceKey('service-manuals',['private.pdf'])).toBeNull()
 })
 it('rejects encoded, slash, traversal and control segments',()=>{
  for(const key of [['..','private.pdf'],['%2e%2e','private.pdf'],['a/b.pdf'],['a\\b.pdf'],['a\u0000b'],['']])expect(referenceKey('technical-docs',key)).toBeNull()
 })
 it('serves no executable HTML or JS',()=>{
  expect(publicMediaType('application/pdf')).toBe('application/pdf')
  expect(publicMediaType('image/svg+xml')).toBe('image/svg+xml')
  expect(publicMediaType('text/html')).toBeNull()
  expect(publicMediaType('application/javascript')).toBeNull()
 })
})

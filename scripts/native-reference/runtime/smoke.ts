/** Offline runtime check: load exact reference modules without contacting GCP. */
import assert from 'node:assert/strict'
import { Connector } from '@google-cloud/cloud-sql-connector'
import { Pool } from 'pg'
import { digest } from '../patch'
import { verifyReferenceAsset } from '../storage'

assert.equal(typeof Connector, 'function')
assert.equal(typeof Pool, 'function')
assert.equal(digest(Buffer.from('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
assert.equal(verifyReferenceAsset(Buffer.from('%PDF-synthetic'), 'application/pdf', 'technical-docs/test.pdf'), 'technical-docs/test.pdf')
console.log('PASS isolated reference imports and synthetic reference checks')

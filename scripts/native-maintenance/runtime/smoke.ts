/** Offline runtime check: real PDF parsing plus the exact operator modules.
 * No service client is created and no external processing is invoked. */
import assert from 'node:assert/strict'
import { parsePdf } from '../../../src/lib/rag/documentParser'
import { assertNativeConfig } from '../database'
import { hash } from '../pipeline'
import { prepareExtraction } from '../extraction'
import { verifyStorage } from '../audit'
import { runWorkspaceSmoke } from '../workspace-smoke'

function syntheticPdf(): Buffer {
  const stream = 'BT /F1 14 Tf 50 700 Td (Synthetic CrankDoc document) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((value, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${value}\nendobj\n` })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf)
}
async function main() {
  assert.throws(() => assertNativeConfig({}))
  assert.equal(hash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(typeof prepareExtraction, 'function')
  assert.equal(typeof verifyStorage, 'function')
  assert.equal(typeof runWorkspaceSmoke, 'function')
  const result = await parsePdf(syntheticPdf())
  assert.equal(result.totalPages, 1)
  assert.ok(result.pages.some(page => page.text.includes('Synthetic CrankDoc document')))
  console.log('PASS isolated maintenance imports and synthetic PDF parsing')
}
main().catch(error => { console.error(error); process.exitCode = 1 })

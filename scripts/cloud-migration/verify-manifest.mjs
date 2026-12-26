// Compares independently generated source and destination manifests. No network
// requests, no data writes. Never logs row contents or object names.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const digestPattern = /^[a-f0-9]{64}$/
const requiredTables = [
  'motorcycles','diagnostic_trees','dtc_codes','service_intervals',
  'technical_documents','motorcycle_images','recalls','glossary_terms',
  'document_sources','document_chunks','extraction_jobs',
]
const namespaces = new Map([
  ['motorcycle-images','reference'],
  ['technical-docs','reference'],
  ['service-manuals','private'],
])

function normalize(manifest) {
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.tables) || !Array.isArray(manifest.objects))
    throw new Error('Invalid manifest format')
  if (!Number.isSafeInteger(manifest.authUsers) || manifest.authUsers < 0)
    throw new Error('Missing authenticated source user count')
  const tables = new Map()
  for (const row of manifest.tables) {
    if (!requiredTables.includes(row.name) || tables.has(row.name) ||
        !Number.isSafeInteger(row.rows) || row.rows < 0 || !digestPattern.test(row.sha256))
      throw new Error('Invalid or duplicate table manifest entry')
    tables.set(row.name, row)
  }
  if (tables.size !== requiredTables.length) throw new Error('Missing required database table')
  const objects = new Map()
  for (const object of manifest.objects) {
    if (!namespaces.has(object.namespace) || typeof object.key !== 'string' ||
      !object.key || object.key.includes('\0') || /(^|\/)\.\.?(\/|$)/.test(object.key) ||
      !Number.isSafeInteger(object.bytes) || object.bytes < 0 ||
      !digestPattern.test(object.sha256) || typeof object.mime !== 'string' ||
      object.access !== namespaces.get(object.namespace)) throw new Error('Invalid or misclassified object manifest entry')
    const key = object.namespace + '\0' + object.key
    if (objects.has(key)) throw new Error('Duplicate object manifest entry')
    objects.set(key, object)
  }
  return {tables, objects, authUsers:manifest.authUsers}
}

export function compareManifests(source, destination) {
  const a = normalize(source), b = normalize(destination)
  const issues = []
  if (a.authUsers !== 0 || b.authUsers !== 0)
    issues.push('Account migration requires a separate verified plan; expected zero users before signup.')
  for (const [table,row] of a.tables) {
    const other = b.tables.get(table)
    if (!other || other.rows !== row.rows || other.sha256 !== row.sha256)
      issues.push('Database parity mismatch: ' + table)
  }
  let missing=0, extra=0, changed=0
  for (const [key,object] of a.objects) {
    const other=b.objects.get(key)
    if (!other) {missing++;continue}
    if (other.bytes !== object.bytes || other.sha256 !== object.sha256 ||
        other.mime !== object.mime || other.access !== object.access) changed++
  }
  for (const key of b.objects.keys()) if (!a.objects.has(key)) extra++
  if (missing||extra||changed) issues.push('Object parity: '+missing+' missing; '+extra+' extra; '+changed+' changed.')
  return {ok:issues.length===0,issues,tableCount:a.tables.size,objectCount:a.objects.size}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sourcePath,destinationPath] = process.argv.slice(2)
  if (!sourcePath||!destinationPath) { console.error('Usage: node verify-manifest.mjs SOURCE.json DESTINATION.json'); process.exitCode=2 }
  else {
    try {
      const result=compareManifests(JSON.parse(await readFile(sourcePath,'utf8')),JSON.parse(await readFile(destinationPath,'utf8')))
      console.log(JSON.stringify(result))
      process.exitCode=result.ok?0:1
    } catch { console.error('Manifest validation failed; inspect securely without logging private object keys.');process.exitCode=2 }
  }
}

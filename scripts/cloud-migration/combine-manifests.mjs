import {readFile,writeFile} from 'node:fs/promises'
const [databasePath,storagePath,outputPath]=process.argv.slice(2)
if(!databasePath||!storagePath||!outputPath)throw Error('Usage: combine-manifests.mjs DB.json STORAGE.json OUTPUT.json')
const db=JSON.parse(await readFile(databasePath,'utf8'))
const storage=JSON.parse(await readFile(storagePath,'utf8'))
if(db.version!==1||!Array.isArray(db.tables)||!Number.isSafeInteger(db.authUsers)||!Array.isArray(storage.objects))throw Error('Invalid manifest format')
await writeFile(outputPath,JSON.stringify({...db,objects:storage.objects},null,2)+'\n',{mode:0o600,flag:'wx'})

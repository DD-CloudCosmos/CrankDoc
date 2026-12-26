// @vitest-environment node
import {describe,expect,it} from 'vitest'
import {readFileSync,existsSync} from 'node:fs'

const common=['config.ts','database.ts','ledger.ts','workflow.ts','image-smoke.mjs']
const modes=[
 {name:'receipt',runtime:'receipt-runtime',entry:'receipt-service-cli.ts',extra:['receipt-config.ts','receipt-caller.ts','receipt-intake.ts','receipt-service-cli.ts'],body:true},
 {name:'worker',runtime:'runtime',entry:'cli.ts',extra:['cli.ts','identity.ts'],body:false},
 {name:'restore',runtime:'restore-runtime',entry:'restore-cli.ts',extra:['restore-cli.ts','restore.ts'],body:false},
] as const
const read=(path:string)=>existsSync(path)?readFileSync(path,'utf8'):''
const rootLock=JSON.parse(read('package-lock.json')).packages

describe('reviewed private erasure container boundaries',()=>{
 for(const mode of modes){
  it(`${mode.name} pins the verified Node executable and nonroot distroless runtime; exact source and no default mutation`,()=>{
   const path=`Dockerfile.erasure-${mode.name}`,docker=read(path)
   expect(docker).toContain('node:24.24.0-trixie-slim@sha256:b44e0a7ec392495ac86efbc9de372f1924e45c4921257ff8692af039930cd2bb')
   expect(docker).toContain('gcr.io/distroless/cc-debian13:nonroot@sha256:c1d567fe26771fdc8e105374fd74518b8c0b0835854e50002155f8bf0c5b3136')
   const runtime=docker.split(' AS runtime\n')[1]??''
   expect(runtime).toContain('USER 65532:65532')
   expect(runtime).toContain('COPY --from=deps /usr/local/bin/node /usr/local/bin/node')
   if(mode.name==='receipt'||mode.name==='worker'){
    // Cloud Build's bundled Dockerfile frontend rejects RUN --network=none.
    // The final image must instead pass a mandatory isolated docker run before push.
    expect(runtime).not.toContain('RUN --network=none')
    const build=read('scripts/cloud-migration/submit-native-stage-build.py')
    expect(build).toContain(`"run", "--rm", "--network=none", "--entrypoint", "/usr/local/bin/node", tag, "scripts/native-erasure/image-smoke.mjs", "${mode.name}"`)
    expect(build).toContain('"steps": steps, "images": [tag]')
   }else expect(runtime).toContain(`RUN --network=none ["/usr/local/bin/node", "scripts/native-erasure/image-smoke.mjs", "${mode.name}"]`)
   expect(runtime).toContain(`ENTRYPOINT ["/usr/local/bin/node", "--import", "tsx", "scripts/native-erasure/${mode.entry}"]`)
   expect(runtime).toContain('CMD []')
   expect(docker).not.toMatch(/COPY\s+\.\s+\.|\bADD\b|\bapt-get\b/)
   const copy=runtime.split('\n').filter(line=>line.startsWith('COPY scripts/native-erasure/')).map(line=>line.trim().split(/\s+/)[1])
   expect(copy.sort()).toEqual([...common,...mode.extra].map(x=>'scripts/native-erasure/'+x).sort())
   expect(runtime.includes('COPY src/lib/gcp/request-body.ts')).toBe(mode.body)
   const allow=read(path+'.dockerignore').split('\n').filter(x=>x.startsWith('!')).map(x=>x.slice(1)).sort()
   expect(allow).toEqual([...common,...mode.extra].map(x=>'scripts/native-erasure/'+x).concat(['Dockerfile.erasure-'+mode.name,`scripts/native-erasure/${mode.runtime}/package.json`,`scripts/native-erasure/${mode.runtime}/package-lock.json`],mode.body?['src/lib/gcp/request-body.ts']:[]).sort())
   expect(read(path+'.dockerignore').split('\n')[0]).toBe('**')
  })
  it(`${mode.name} uses only reviewed locked dependencies; only the worker has Firebase Admin`,()=>{
   const manifest=read(`scripts/native-erasure/${mode.runtime}/package.json`),lock=read(`scripts/native-erasure/${mode.runtime}/package-lock.json`)
   expect(manifest).not.toBe('');expect(lock).not.toBe('')
   const pkg=JSON.parse(manifest),packages=JSON.parse(lock).packages
   expect(packages[''].dependencies).toEqual(pkg.dependencies)
   expect(Boolean(packages['node_modules/firebase-admin'])).toBe(mode.name==='worker')
   expect(pkg.devDependencies).toBeUndefined()
   for(const [key,value] of Object.entries(packages)){
    if(!key)continue
    const v=value as {version:string;integrity:string;dev?:boolean}
    expect(v.dev).not.toBe(true)
    expect(rootLock[key]?.version, key).toBe(v.version)
    expect(rootLock[key]?.integrity,key).toBe(v.integrity)
   }
  })
 }
})

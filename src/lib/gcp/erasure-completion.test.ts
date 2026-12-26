// @vitest-environment node
import {describe,expect,it} from 'vitest'
import {getErasureCompletionConfig,issueCompletionCode,verifyCompletionCode} from './erasure-completion'
import {isCompletionCode} from './erasure-completion-code'
const project='crankdoc-production-20261224',origin='https://crankdoc.com',id='11111111-1111-4111-8111-111111111111',now=1798300000
const env={CRANKDOC_GCP_WORKLOAD:'public',CRANKDOC_GCP_DATABASE_ENABLED:'true',CRANKDOC_ERASURE_COMPLETION_ENABLED:'true',CRANKDOC_ERASURE_COMPLETION_VERIFIED:'true',CRANKDOC_ERASURE_COMPLETION_RATE_LIMIT_VERIFIED:'true',CRANKDOC_GCP_PROJECT_ID:project,CRANKDOC_GCP_PROJECT_NUMBER:'595097064602',CRANKDOC_GCP_SITE_URL:origin,NEXT_PUBLIC_SITE_URL:origin,NEXT_PUBLIC_FIREBASE_PROJECT_ID:project,NEXT_PUBLIC_CRANKDOC_ENVIRONMENT:'production',CRANKDOC_ERASURE_SUPPORT_EMAIL:'support@crankdoc.com',CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'true',CRANKDOC_CLOUD_SQL_INSTANCE:`${project}:europe-west1:crankdoc-postgres`,CRANKDOC_CLOUD_SQL_DATABASE:'crankdoc',CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-web@${project}.iam`,CRANKDOC_ERASURE_COMPLETION_KEY:Buffer.from(Array.from({length:32},(_,i)=>i)).toString('base64url'),CRANKDOC_ERASURE_COMPLETION_TTL_DAYS:'90'}
const config=getErasureCompletionConfig(env)!
describe('independent default-off status proof',()=>{
 it('permits exact reviewed production independently of provider session/auth flags',()=>{
  expect(config.origin).toBe(origin)
  expect(getErasureCompletionConfig({...env,CRANKDOC_GCP_AUTH_ENABLED:'false',CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED:'false'})).not.toBeNull()
  for(const override of [{CRANKDOC_ERASURE_COMPLETION_ENABLED:'false'},{CRANKDOC_ERASURE_COMPLETION_VERIFIED:'false'},{CRANKDOC_ERASURE_COMPLETION_RATE_LIMIT_VERIFIED:'false'},{CRANKDOC_GCP_SITE_URL:'https://other.example.test'},{NEXT_PUBLIC_CRANKDOC_ENVIRONMENT:'staging'},{CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'false'},{CRANKDOC_GCP_PROJECT_NUMBER:'999999999999'},{CRANKDOC_ERASURE_COMPLETION_KEY:'A'.repeat(43)},{CRANKDOC_ERASURE_COMPLETION_KEY:''},{GOOGLE_APPLICATION_CREDENTIALS:'fake.json'},{CRANKDOC_ERASURE_COMPLETION_TTL_DAYS:'121'},{CRANKDOC_ERASURE_COMPLETION_TTL_DAYS:'01'},{CRANKDOC_ERASURE_COMPLETION_TTL_DAYS:'0'},{CRANKDOC_GCP_WORKLOAD:'private-admin'},{CRANKDOC_CLOUD_SQL_INSTANCE:'some-other:region:db'},{CRANKDOC_CLOUD_SQL_IAM_USER:'other'}])expect(getErasureCompletionConfig({...env,...override})).toBeNull()
 })
 it('issues a distinct signed, bounded proof with no UID or email; validates exact ID only until expiry',()=>{
  const code=issueCompletionCode(config,id,now)
  expect(isCompletionCode(code)).toBe(true);expect(code).not.toBe(id);expect(code).not.toContain('support@')
  expect(verifyCompletionCode(config,code,now)).toBe(id)
  expect(verifyCompletionCode(config,code,now+config.ttlSeconds-1)).toBe(id)
  expect(verifyCompletionCode(config,code,now+config.ttlSeconds)).toBeNull()
  expect(verifyCompletionCode(config,id,now)).toBeNull()
 })
 it('rejects changed UUID, expiry, signature, cross-environment, wrong key and future proof',()=>{
  const code=issueCompletionCode(config,id,now),parts=code.split('.')
  for(const tamper of [code.replace(id,'22222222-2222-4222-8222-222222222222'),code.replace(parts[2],String(Number(parts[2])+60)),code.slice(0,-1)+(code.endsWith('A')?'B':'A'),code+'x',code.toUpperCase()])expect(verifyCompletionCode(config,tamper,now)).toBeNull()
  expect(verifyCompletionCode({...config,origin:'https://other.example.test'},code,now)).toBeNull()
  expect(verifyCompletionCode({...config,projectId:'other'},code,now)).toBeNull()
  expect(verifyCompletionCode({...config,key:Buffer.alloc(32,7)},code,now)).toBeNull()
  expect(verifyCompletionCode(config,code,now-301)).toBeNull()
  expect(()=>issueCompletionCode(config,'arbitrary UID',now)).toThrow()
 })
})

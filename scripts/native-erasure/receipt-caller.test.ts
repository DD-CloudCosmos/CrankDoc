import {describe,expect,it,vi} from 'vitest'
import {assertReceiptServiceConfig} from './receipt-config'
import {receiptCaller} from './receipt-caller'
const {verifyIdToken}=vi.hoisted(()=>({verifyIdToken:vi.fn()}))
vi.mock('google-auth-library',()=>({OAuth2Client:class{verifyIdToken=verifyIdToken}}))
const project='crankdoc-staging-20261224',origin='https://crankdoc-erasure-receipt-123456789012.europe-west1.run.app',subject='123456789012345678901',email=`crankdoc-web@${project}.iam.gserviceaccount.com`
const env={CRANKDOC_ERASURE_ENVIRONMENT:'staging',CRANKDOC_GCP_PROJECT_ID:project,CRANKDOC_GCP_PROJECT_NUMBER:'123456789012',CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT:subject,K_SERVICE:'crankdoc-erasure-receipt',CRANKDOC_GCP_WORKLOAD:'private-erasure-receipt',CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED:'true',CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED:'true',CRANKDOC_ERASURE_RECEIPT_SERVICE_URL:origin,CRANKDOC_CLOUD_SQL_INSTANCE:`${project}:europe-west1:crankdoc-postgres`,CRANKDOC_CLOUD_SQL_DATABASE:'crankdoc',CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-erasure-receipt@${project}.iam`,CRANKDOC_ERASURE_LEDGER_BUCKET:`${project}-erasure-ledger`}
describe('private receipt service exact caller',()=>{
 it('rejects missing gate, other service/role/project/audience/static keys',()=>{expect(assertReceiptServiceConfig(env).callerEmail).toBe(email);for(const override of [{CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED:'false'},{CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED:'false'},{K_SERVICE:'crankdoc-web'},{CRANKDOC_GCP_WORKLOAD:'public'},{CRANKDOC_ERASURE_ENVIRONMENT:'production-approved'},{CRANKDOC_ERASURE_RECEIPT_SERVICE_URL:'https://other.example.test'},{CRANKDOC_CLOUD_SQL_IAM_USER:'other'},{CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT:''},{GOOGLE_APPLICATION_CREDENTIALS:'synthetic.json'}])expect(()=>assertReceiptServiceConfig({...env,...override})).toThrow()})
 it('reverifies signed authorization token exact audience, email, subject and verified flag',async()=>{
  const caller=receiptCaller(assertReceiptServiceConfig(env)),claims={aud:origin,sub:subject,email,email_verified:true}
  verifyIdToken.mockResolvedValueOnce({getPayload:()=>claims});expect(await caller('synthetic')).toBe(true);expect(verifyIdToken).toHaveBeenCalledWith({idToken:'synthetic',audience:origin})
  for(const override of [{aud:'other'},{sub:'other'},{email:'other@example.test'},{email_verified:false}]){verifyIdToken.mockResolvedValueOnce({getPayload:()=>({...claims,...override})});expect(await caller('synthetic')).toBe(false)}
 })
})

it('production receipt service requires deliberate release flag and exact production audience',()=>{
 const project='crankdoc-production-20261224',number='595097064602'
 const candidate={...env,CRANKDOC_ERASURE_ENVIRONMENT:'production-approved',CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'true',CRANKDOC_GCP_PROJECT_ID:project,CRANKDOC_GCP_PROJECT_NUMBER:number,CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT:'104396924259521537767',CRANKDOC_ERASURE_RECEIPT_SERVICE_URL:`https://crankdoc-erasure-receipt-${number}.europe-west1.run.app`,CRANKDOC_CLOUD_SQL_INSTANCE:`${project}:europe-west1:crankdoc-postgres`,CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-erasure-receipt@${project}.iam`,CRANKDOC_ERASURE_LEDGER_BUCKET:`${project}-erasure-ledger`}
 expect(assertReceiptServiceConfig(candidate).callerEmail).toBe(`crankdoc-web@${project}.iam.gserviceaccount.com`)
 for(const override of [{CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'false'},{CRANKDOC_GCP_PROJECT_NUMBER:'422326180444'},{CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT:subject},{CRANKDOC_ERASURE_RECEIPT_SERVICE_URL:origin},{CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED:'false'}])expect(()=>assertReceiptServiceConfig({...candidate,...override})).toThrow()
})

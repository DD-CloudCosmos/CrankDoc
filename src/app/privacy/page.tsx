import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {vinLookupEnabled} from '@/lib/gcp/vin-lookup'

export const dynamic='force-dynamic'
export const metadata:Metadata={title:'Legal & privacy',description:'CrankDoc operator details and privacy information.',robots:{index:false,follow:true}}
const support='support@crankdoc.com'
function registeredOffice(){
 const value=process.env.CRANKDOC_LEGAL_REGISTERED_OFFICE?.trim()??''
 if(process.env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'||process.env.CRANKDOC_LEGAL_NOTICE_ENABLED!=='true'||value.length<20||value.length>240||/[\r\n<>]/.test(value)||/\b(?:PO Box|postbus)\b/i.test(value)||!(/\d/.test(value)&&/Belgium$/i.test(value)))return null
 return value
}

/** Draft legal page: controller-approved runtime address, never part of login,
 * marketing, structured data or client bundle. Activation requires a reviewed
 * notice, verified retention and contact information, and controlled rollout. */
export default async function PrivacyPage(){
 const address=registeredOffice()
 if(!address)notFound()
 return <article className="mx-auto max-w-[760px] px-5 pb-8 pt-8 sm:px-8 sm:pt-14">
   <h1 className="text-[30px] font-semibold tracking-tight sm:text-[38px]">Legal &amp; privacy</h1>
   <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">Who operates CrankDoc and how we handle your information.</p>
   <div className="mt-8 space-y-8 text-[15px] leading-relaxed">
    <section aria-labelledby="operator" className="rounded-2xl border border-separator bg-card p-5 sm:p-6">
     <h2 id="operator" className="text-lg font-semibold">Company details</h2>
     <dl className="mt-4 grid gap-3 sm:grid-cols-[145px_1fr]"><dt className="text-muted-foreground">Operator and controller</dt><dd className="font-medium">CloudCosmos BV</dd><dt className="text-muted-foreground">Registered office</dt><dd>{address}</dd><dt className="text-muted-foreground">Enterprise / VAT</dt><dd>BE 0769.504.463</dd><dt className="text-muted-foreground">Company register</dt><dd>RPR Antwerpen, afdeling Mechelen</dd><dt className="text-muted-foreground">Support and privacy</dt><dd><a className="text-link underline-offset-4 hover:underline" href={`mailto:${support}`}>{support}</a></dd><dt className="text-muted-foreground">Company contact</dt><dd><a className="text-link underline-offset-4 hover:underline" href="https://cloudcosmos.be/#contact">CloudCosmos contact form</a></dd></dl>
    </section>
    <section aria-labelledby="guest"><h2 id="guest" className="text-lg font-semibold">Using CrankDoc as a guest</h2><p className="mt-2 text-muted-foreground">Your selected bike, experience level, diagnostic steps, observations, outcomes and optional photos can be stored in this browser on this device. These local records are not automatically synced. You may manage them in the app or clear them using your browser settings. Any exports or downloaded copies remain under your control.</p></section>
    <section aria-labelledby="account"><h2 id="account" className="text-lg font-semibold">Account and workspace information</h2><p className="mt-2 text-muted-foreground">When you use a signed-in workspace, your verified identity, account information and the motorcycles, diagnostic records, notes, maintenance information and optional photos you choose to save are processed to operate and secure your workspace. Google sign-in and session protection use Google Identity Platform and Google’s identity service. CrankDoc does not collect or store your Google account password. Do not include unrelated personal information in your notes or photos.</p></section>
    <section aria-labelledby="purposes"><h2 id="purposes" className="text-lg font-semibold">Why we process information</h2><p className="mt-2 text-muted-foreground">Information needed to provide your requested account and workspace is processed for performance of that service. We use technical records under our legitimate interest in securing and maintaining the service, and process information when necessary to comply with legal obligations or handle a request you make. We do not use your workspace notes or photos for advertising.</p></section>
    <section aria-labelledby="security"><h2 id="security" className="text-lg font-semibold">Service operation and security</h2><p className="mt-2 text-muted-foreground">Necessary browser storage, session cookies and technical information such as IP addresses, request metadata, authentication events and errors help provide the requested service, prevent abuse and troubleshoot issues. The native service uses Google Cloud; the workspace database is in Belgium, backups are in the EU and other provider processing or logging may occur elsewhere. For information about Google’s data processing, see <a className="text-link underline-offset-4 hover:underline" href="https://firebase.google.com/support/privacy">Firebase privacy information</a>.</p></section>
    <section aria-labelledby="vin"><h2 id="vin" className="text-lg font-semibold">Optional VIN decoding</h2><p className="mt-2 text-muted-foreground">{!vinLookupEnabled()&&'VIN decoding is currently unavailable. '}When this optional lookup is enabled and you choose to use it, the VIN is sent to the US National Highway Traffic Safety Administration (NHTSA) to identify the vehicle. It is not necessary to use this external service: you can choose your motorcycle manually. See <a className="text-link underline-offset-4 hover:underline" href="https://www.nhtsa.gov/vin-decoder">NHTSA VIN decoder</a>.</p></section>
    <section aria-labelledby="retention"><h2 id="retention" className="text-lg font-semibold">Retention and your choices</h2><p className="mt-2 text-muted-foreground">We retain information as necessary to provide the service, comply with applicable obligations, and protect the service or resolve disputes. Operational logging is configured for 30 days by default, while mandatory audit logs are kept for 400 days. The database is configured to retain seven automated backups and seven days of point-in-time recovery logs; other backups and identity-provider records may have separate retention periods. Deleting workspace data does not delete copies you have exported or local browser records on other devices. Contact us for access, correction, erasure, restriction, portability where applicable, or to object to processing. We may verify your identity before granting a request. We respond within applicable legal deadlines, ordinarily one month. You may also contact the <a className="text-link underline-offset-4 hover:underline" href="https://www.gegevensbeschermingsautoriteit.be/">Belgian Data Protection Authority</a>.</p></section>
   </div>
 </article>
}

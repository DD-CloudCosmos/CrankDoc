import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {getLegalRegisteredOffice,getReviewedTermsDate} from '@/lib/gcp/legal-notice'
export const dynamic='force-dynamic'
export const metadata:Metadata={title:'Terms of use',description:'The conditions for using CrankDoc’s motorcycle diagnostic guidance.',robots:{index:false,follow:true}}
/** Draft terms for review before publication: no payment or blanket
 * liability waiver, no misleading claim of contractual acceptance. */
export default function TermsPage(){
 const date=getReviewedTermsDate()
 if(!date||!getLegalRegisteredOffice())notFound()
 return <article className="mx-auto max-w-[760px] px-5 pb-8 pt-8 sm:px-8 sm:pt-14">
  <h1 className="text-[30px] font-semibold tracking-tight sm:text-[38px]">Terms of use</h1>
  <p className="mt-3 text-sm text-muted-foreground">Effective {date} · CrankDoc is operated by CloudCosmos BV, Belgium.</p>
  <div className="mt-8 space-y-8 text-[15px] leading-relaxed">
   <section aria-labelledby="service"><h2 id="service" className="text-lg font-semibold">What CrankDoc provides</h2><p className="mt-2 text-muted-foreground">CrankDoc provides guided troubleshooting and reference information for motorcycles and scooters. It is an informational tool, not a certified diagnosis, a manufacturer workshop manual, an inspection or proof that a vehicle is safe to use. The available checks and reference coverage vary by model.</p></section>
   <section aria-labelledby="safety"><h2 id="safety" className="text-lg font-semibold">Work safely</h2><p className="mt-2 text-muted-foreground">Follow the manufacturer’s procedures, use suitable tools and protective equipment, and work within your experience. Do not use the app while riding. Stop if a check cannot be done safely or a critical fault is suspected; consult a qualified mechanic or appropriate recovery service. Do not ride an unsafe vehicle. If there is immediate danger or injury, seek emergency help.</p></section>
   <section aria-labelledby="usage"><h2 id="usage" className="text-lg font-semibold">Your use and account</h2><p className="mt-2 text-muted-foreground">Use CrankDoc lawfully, keep your Google account secure, and do not attempt to access another person’s data, bypass service protections, upload unlawful material, or interfere with the service. Only upload content you are entitled to use. Guest notes stay on your device; synced workspace features require an account when available. You retain your own content, and you authorize us to process it to provide and protect the requested service as described in our <a className="text-link underline-offset-4 hover:underline" href="/privacy">Legal &amp; privacy notice</a>.</p></section>
   <section aria-labelledby="availability"><h2 id="availability" className="text-lg font-semibold">Availability and changes</h2><p className="mt-2 text-muted-foreground">Software and reference content may have errors, incomplete coverage or interruptions. We aim to correct reported problems responsibly. Some features require connectivity and previously loaded information may not be available offline. Keep an independent copy of records you need. We may update the service to improve security, accuracy and functionality, subject to your applicable rights.</p></section>
   <section aria-labelledby="cost"><h2 id="cost" className="text-lg font-semibold">Price and cancellation</h2><p className="mt-2 text-muted-foreground">The current guest and account features described here are provided without a purchase. If optional paid features are introduced, their price, duration, cancellation and applicable consumer rights will be shown separately before any purchase. You can stop using CrankDoc, manage your device-local records, or request deletion of your synced account as described in the privacy notice.</p></section>
   <section aria-labelledby="rights"><h2 id="rights" className="text-lg font-semibold">Your rights and support</h2><p className="mt-2 text-muted-foreground">Nothing in these terms limits mandatory consumer rights or excludes liability where the law does not allow it. Contact <a className="text-link underline-offset-4 hover:underline" href="mailto:support@crankdoc.com">support@crankdoc.com</a> for questions or concerns. The operator’s registered details and contact options are listed in <a className="text-link underline-offset-4 hover:underline" href="/privacy">Legal &amp; privacy</a>.</p></section>
  </div>
 </article>
}

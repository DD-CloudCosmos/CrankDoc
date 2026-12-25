import type { Metadata } from 'next'
import Link from 'next/link'
import { LegacyGuestExport } from './LegacyGuestExport'
export const metadata:Metadata={title:'Back up guest records',robots:{index:false,follow:false}}
export default function GuestTransferPage(){
 return <div className="mx-auto max-w-[640px] space-y-4 px-4 pb-10 pt-6 sm:px-6">
  <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Back up guest records</h1>
  <p className="text-muted-foreground">Guest work is saved to this browser and website address. Back it up before moving to another device or website. Nothing is uploaded.</p>
  <LegacyGuestExport/>
  <Link href="/" className="inline-flex min-h-11 items-center font-medium text-link">Back to CrankDoc</Link>
 </div>
}

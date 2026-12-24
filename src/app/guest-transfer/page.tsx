import type { Metadata } from 'next'
import { GuestTransfer } from './GuestTransfer'

export const metadata:Metadata={title:'Move guest records',robots:{index:false,follow:false}}
export default function GuestTransferPage(){
 return <main className="mx-auto max-w-[640px] space-y-4 px-4 pb-10 pt-6 sm:px-6">
  <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Move guest records</h1>
  <p className="text-muted-foreground">Guest work is saved to the browser and website where you started. Move it explicitly when changing devices or website addresses. Nothing is sent to our servers.</p>
  <GuestTransfer/>
 </main>
}

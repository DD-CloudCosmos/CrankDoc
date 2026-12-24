import { notFound } from 'next/navigation'
import { AccountForm } from '@/app/account/AccountForm'
export const dynamic='force-dynamic'
export default function SampleAccount() {
  if(process.env.VERCEL_ENV!=='preview'&&!(process.env.NODE_ENV==='development'&&process.env.CRANKDOC_DESIGN_PREVIEW==='true'))notFound()
  return <div className="mx-auto max-w-[500px] px-4 py-6 sm:py-12"><AccountForm demo /></div>
}

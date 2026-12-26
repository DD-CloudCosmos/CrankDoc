import {notFound} from 'next/navigation'
import {getErasureCompletionConfig} from '@/lib/gcp/erasure-completion'
import {CompletionForm} from './CompletionForm'
export const dynamic='force-dynamic'
export const metadata={title:'Check deletion completion',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default function CompletionPage(){
 const config=getErasureCompletionConfig()
 if(!config)notFound()
 return <div className="mx-auto max-w-[500px] p-5"><CompletionForm supportEmail={config.supportEmail}/></div>
}

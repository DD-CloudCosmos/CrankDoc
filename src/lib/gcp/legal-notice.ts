// Runtime-only legal notice availability; never pass the address to client configuration.
export function getLegalRegisteredOffice(){
 const value=process.env.CRANKDOC_LEGAL_REGISTERED_OFFICE?.trim()??''
 if(process.env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'||process.env.CRANKDOC_LEGAL_NOTICE_ENABLED!=='true'||value.length<20||value.length>240||/[\r\n<>]/.test(value)||/\b(?:PO Box|postbus)\b/i.test(value)||!(/\d/.test(value)&&/Belgium$/i.test(value)))return null
 return value
}


/** Draft service terms are unavailable until controller review and effective
 * date; no office address is exposed via client options. */
export function getReviewedTermsDate(env:Record<string,string|undefined>=process.env){
 const date=env.CRANKDOC_TERMS_EFFECTIVE_DATE??''
 if(env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'||env.CRANKDOC_LEGAL_NOTICE_ENABLED!=='true'||env.CRANKDOC_TERMS_ENABLED!=='true'||env.CRANKDOC_TERMS_REVIEWED!=='true'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null
 const parsed=new Date(date+'T00:00:00Z')
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date||parsed.getTime()>Date.now())return null
 return date
}

// Runtime-only legal notice availability; never pass the address to client configuration.
export function getLegalRegisteredOffice(){
 const value=process.env.CRANKDOC_LEGAL_REGISTERED_OFFICE?.trim()??''
 if(process.env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'||process.env.CRANKDOC_LEGAL_NOTICE_ENABLED!=='true'||value.length<20||value.length>240||/[\r\n<>]/.test(value)||/\b(?:PO Box|postbus)\b/i.test(value)||!(/\d/.test(value)&&/Belgium$/i.test(value)))return null
 return value
}


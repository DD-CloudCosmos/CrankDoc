/** Native guest release must not send a VIN overseas until the transfer has
 * been reviewed. The legacy branch workflow is not migrated by this gate. */
export function vinLookupEnabled(){
 const native=process.env.NEXT_PUBLIC_CRANKDOC_HOSTING==='google'||Boolean(process.env.CRANKDOC_GCP_PROJECT_ID)
 return !native||process.env.CRANKDOC_NHTSA_LOOKUP_ENABLED==='true'
}

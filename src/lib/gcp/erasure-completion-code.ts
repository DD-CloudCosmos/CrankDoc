/** Shared syntax only. A UUID/reference by itself is not a completion proof. */
export const completionCodePattern=/^cd1\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.[0-9]{10}\.[A-Za-z0-9_-]{43}$/
export const erasureRequestIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
export function isCompletionCode(value:unknown):value is string {
 return typeof value==='string'&&value.length<=128&&completionCodePattern.test(value)
}

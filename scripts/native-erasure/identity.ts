import { applicationDefault,initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import {type IdentityProvider,stagingErasureProject} from './workflow'
import {assertErasureConfig} from './config'
const notFound=(error:unknown)=>typeof error==='object'&&error!==null&&'code' in error&&error.code==='auth/user-not-found'
/** Deliberately never list users, look up by email, or log provider records. */
export function workerIdentity(project:string):IdentityProvider{
 if(!stagingErasureProject(project)&&assertErasureConfig('worker').project!==project)throw Error('Wrong erasure identity project')
 const app=initializeApp({credential:applicationDefault(),projectId:project},'crankdoc-private-erasure-worker')
 if(app.options.projectId!==project)throw Error('Wrong erasure identity project')
 const auth=getAuth(app)
 return {
  get:async uid=>{
   try{const user=await auth.getUser(uid);if(user.uid!==uid)throw Error('Unexpected identity');return {disabled:user.disabled,createdAt:new Date(user.metadata.creationTime).toISOString()}}
   catch(error){if(notFound(error))return null;throw Error('Provider lookup unavailable')}
  },
  disable:async uid=>{try{const result=await auth.updateUser(uid,{disabled:true});if(result.uid!==uid||!result.disabled)throw Error('Identity block failed')}catch{throw Error('Provider disable unavailable')}},
  revoke:async uid=>{try{await auth.revokeRefreshTokens(uid)}catch{throw Error('Provider revocation unavailable')}},
  delete:async uid=>{try{await auth.deleteUser(uid)}catch(error){if(!notFound(error))throw Error('Provider deletion unavailable')}},
 }
}

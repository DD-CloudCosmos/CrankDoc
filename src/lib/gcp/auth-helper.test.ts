import {describe,it,expect} from 'vitest'
import {helperUrl,helperRedirect} from './auth-helper'
describe('Firebase OAuth helper constrained target',()=>{
  it('only proxies fixed project helper paths',()=>{
    expect(helperUrl('crankdoc-staging',['handler'],'?state=abc')?.toString()).toBe('https://crankdoc-staging.firebaseapp.com/__/auth/handler?state=abc')
    expect(helperUrl('bad.example.com',['handler'],'')).toBeNull()
    expect(helperUrl('crankdoc-staging',['..','admin'],'')).toBeNull()
    expect(helperUrl('crankdoc-staging',['%2e%2e'],'')).toBeNull()
  })
  it('allows only fixed provider and app redirects',()=>{
    const upstream=new URL('https://crankdoc-staging.firebaseapp.com/__/auth/handler')
    expect(helperRedirect('/__/auth/iframe',upstream,'https://stage.example.com')).toBe('https://stage.example.com/__/auth/iframe')
    expect(helperRedirect('https://accounts.google.com/oauth',upstream,'https://stage.example.com')).not.toBeNull()
    expect(helperRedirect('https://evil.example.com/',upstream,'https://stage.example.com')).toBeNull()
    expect(helperRedirect('javascript:alert(1)',upstream,'https://stage.example.com')).toBeNull()
  })
})

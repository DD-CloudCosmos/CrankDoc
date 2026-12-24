import {beforeEach,expect,it,vi} from 'vitest'
import {accountOrigin,accountsAvailable} from './accountAvailability'
beforeEach(()=>{
  vi.stubEnv('CRANKDOC_ACCOUNTS_ENABLED','true');vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://stage.example.test');vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY','fake');vi.stubEnv('CRANKDOC_ACCOUNT_BACKEND_URL','https://stage.example.test');vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://preview.example.test');vi.stubEnv('VERCEL_ENV','preview');vi.stubEnv('CRANKDOC_PRODUCTION_SUPABASE_URL','https://prod.example.test')
})
it('requires an explicitly approved isolated backend and trusted origin',()=>{expect(accountOrigin()).toBe('https://preview.example.test');vi.stubEnv('CRANKDOC_ACCOUNT_BACKEND_URL','https://wrong.example.test');expect(accountsAvailable()).toBe(false)})
it('fails closed for missing enable switch or preview production identity',()=>{vi.stubEnv('CRANKDOC_ACCOUNTS_ENABLED','');expect(accountsAvailable()).toBe(false);vi.stubEnv('CRANKDOC_ACCOUNTS_ENABLED','true');vi.stubEnv('CRANKDOC_PRODUCTION_SUPABASE_URL','');expect(accountsAvailable()).toBe(false)})
it('does not allow a preview pointed at production',()=>{vi.stubEnv('CRANKDOC_PRODUCTION_SUPABASE_URL','https://stage.example.test');expect(accountsAvailable()).toBe(false)})
it('rejects spoofed callback origins and disallows insecure non-loopback origins',()=>{vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://preview.example.test/path');expect(accountsAvailable()).toBe(false);vi.stubEnv('NEXT_PUBLIC_SITE_URL','http://preview.example.test');expect(accountsAvailable()).toBe(false)})

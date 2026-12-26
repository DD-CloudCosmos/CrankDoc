import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { GuestTransfer } from './GuestTransfer'
import { GARAGE_STORAGE_KEY } from '@/lib/garage'
beforeEach(()=>localStorage.clear())
it('previews a backup before explicitly restoring, with no sign-in or upload',async()=>{
 render(<GuestTransfer/>)
 const backup=JSON.stringify({format:'crankdoc-guest-backup',version:1,entries:[{key:GARAGE_STORAGE_KEY,raw:JSON.stringify({bikeIds:['test-bike'],skill:'home',onboarded:true})}]})
 const file={size:backup.length,text:async()=>backup}
 fireEvent.change(screen.getByLabelText('Choose guest backup file'),{target:{files:[file]}})
 await waitFor(()=>expect(screen.getByText('1 new record')).toBeInTheDocument())
 expect(localStorage.getItem(GARAGE_STORAGE_KEY)).toBeNull()
 fireEvent.click(screen.getByRole('button',{name:'Restore to this device'}))
 expect(screen.getByText(/1 record restored/)).toBeInTheDocument()
 expect(JSON.parse(localStorage.getItem(GARAGE_STORAGE_KEY)!).bikeIds).toEqual(['test-bike'])
})

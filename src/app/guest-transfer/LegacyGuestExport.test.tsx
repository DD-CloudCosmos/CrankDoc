import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { LegacyGuestExport } from './LegacyGuestExport'
import { GARAGE_STORAGE_KEY } from '@/lib/garage'
beforeEach(()=>localStorage.clear())
it('offers a local backup without changing or uploading stored guest records',()=>{
 const original=JSON.stringify({bikeIds:['fixture-bike'],skill:'home',onboarded:true})
 localStorage.setItem(GARAGE_STORAGE_KEY,original)
 const createObjectURL=vi.fn(()=> 'blob:fixture')
 const revokeObjectURL=vi.fn()
 vi.stubGlobal('URL',Object.assign(URL,{createObjectURL,revokeObjectURL}))
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{})
 render(<LegacyGuestExport/>)
 fireEvent.click(screen.getByRole('button',{name:'Download guest backup'}))
 expect(createObjectURL).toHaveBeenCalledOnce()
 expect(screen.getByText('Backup prepared with 1 record.')).toBeInTheDocument()
 expect(localStorage.getItem(GARAGE_STORAGE_KEY)).toBe(original)
 click.mockRestore()
 vi.unstubAllGlobals()
})

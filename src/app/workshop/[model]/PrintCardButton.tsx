'use client'

import { Button } from '@/components/ui/button'
import { Printer } from 'lucide-react'

export function PrintCardButton() {
  return <Button type="button" variant="outline" className="print:hidden" onClick={() => window.print()}><Printer aria-hidden="true" className="mr-2 h-4 w-4" />Print / save PDF</Button>
}

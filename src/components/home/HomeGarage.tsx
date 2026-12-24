'use client'

import { useState } from 'react'
import { useGarage } from '@/hooks/useGarage'
import type { GarageBikeOption } from '@/lib/garage'
import { Onboarding } from '@/components/Onboarding'
import { GarageStrip } from './GarageStrip'

/** Setup is optional. Just visiting Home never opens a modal. */
export function HomeGarage({ bikes, universalTreeCount }: { bikes: GarageBikeOption[]; universalTreeCount: number }) {
  const [setupRequested, setSetupRequested] = useState(false)
  const { reopenOnboarding } = useGarage()

  function openGarage() {
    reopenOnboarding()
    setSetupRequested(true)
  }

  function closeGarage() {
    setSetupRequested(false)
    requestAnimationFrame(() => document.getElementById("garage-edit")?.focus())
  }

  return (
    <>
      <GarageStrip bikes={bikes} onEdit={openGarage} />
      {setupRequested && <Onboarding bikes={bikes} universalTreeCount={universalTreeCount} initialStep="bikes" onClose={closeGarage} />}
    </>
  )
}

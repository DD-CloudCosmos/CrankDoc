'use client'

import { usePathname } from 'next/navigation'
import { Navigation } from '@/components/Navigation'

/** Public landing has its own restrained header. Working screens keep the app tabs. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const landing = usePathname() === '/'
  return (
    <div className="flex min-h-screen flex-col">
      <Navigation />
      <main id="main-content" className={landing ? "flex-1" : "flex-1 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-0"}>{children}</main>
    </div>
  )
}

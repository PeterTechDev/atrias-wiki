'use client'

import { createContext, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

export const FromHome = createContext(false)

// Keep both paths across fallback remounts. Direct loads have no previous route.
export default function NavigationOrigin({ children }: { children: ReactNode }) {
  const path = usePathname()
  const [route, setRoute] = useState({ path, fromHome: false })
  if (route.path !== path) {
    setRoute({ path, fromHome: route.path === '/' })
  }
  return <FromHome.Provider value={route.fromHome}>{children}</FromHome.Provider>
}
import { createContext } from 'react'
export const ProductFileNavigation = createContext<((section: string) => void) | null>(null)

import { createContext, useContext } from 'react'

interface ThemeContextType {
  isDark: boolean
}

export const ThemeContext = createContext<ThemeContextType>({ isDark: false })
export const useTheme = () => useContext(ThemeContext)

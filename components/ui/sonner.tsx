'use client'

import { Toaster as Sonner, ToasterProps } from 'sonner'
import { useOptionalAppearance } from '@/lib/appearance/context'

const Toaster = ({ ...props }: ToasterProps) => {
  const appearance = useOptionalAppearance()
  const toastTheme = appearance?.mode === 'dark' ? 'dark' : 'light'

  return (
    <Sonner
      theme={toastTheme}
      className="toaster group"
      richColors
      position="top-right"
      duration={5000}
      toastOptions={{
        className: 'font-sans font-medium text-sm shadow-xl border rounded-lg',
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster as SonnerToaster, Toaster }


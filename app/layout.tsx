import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"

import { Toaster } from "@/components/ui/toaster"
import { SonnerToaster } from "@/components/ui/sonner"
import { SystemNotificationProvider } from "@/components/providers/system-notification-provider"
import { AuthProvider } from "@/lib/auth/context"
import { AppearanceProvider } from "@/lib/appearance/context"
import { ThemeProvider } from "@/components/theme-provider"
import { LanguageProvider } from "@/lib/context/LanguageContext"
import { BRAND_CONFIG } from "@/lib/config/brand"
import { SaasManager } from "@/components/saas-manager"
import "./globals.css"
import "../styles/interface-presets.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.name} | Yönetim Paneli`,
  description: "CRM, proje yönetimi, finans ve daha fazlasını tek panelden yönetin",
  icons: {
    icon: "/images/logo.png",
    apple: "/images/logo.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="tr" className={inter.variable} data-interface="default" data-interface-mode="light" data-interface-layout="rail" suppressHydrationWarning>
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var u=localStorage.getItem("sunum-ui-active-user");if(!u)return;var p=localStorage.getItem("sunum-ui-preset:"+u);var map={"default":["light","rail"],"bento-minimal":["light","top-pill"],"corporate-frame":["light","brand-frame"],"frosted-console":["dark","frosted-window"],"spatial-glass":["dark","spatial-dock"]};if(p&&map[p]){var r=document.documentElement;r.dataset.interface=p;r.dataset.interfaceMode=map[p][0];r.dataset.interfaceLayout=map[p][1];r.style.colorScheme=map[p][0];}}catch(e){}})();`,
          }}
        />
      </head>
      <body className={`${inter.className} antialiased min-h-screen flex flex-col`}>
        <ThemeProvider attribute="class" defaultTheme="light" forcedTheme="light" enableSystem={false}>
          <LanguageProvider>
            <AuthProvider>
              <AppearanceProvider>
                <SystemNotificationProvider>
                  <SaasManager />
                  {children}
                  <Toaster />
                  <SonnerToaster />
                </SystemNotificationProvider>
              </AppearanceProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}

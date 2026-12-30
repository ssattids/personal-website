import { useState } from "react"
import { MotionConfig } from "motion/react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { CommandPalette } from "@/components/command-palette"
import { Locator } from "@/components/locator"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import { TokenRain } from "@/components/token-rain"
import { Toaster } from "@/components/ui/sonner"
import { AboutPage } from "@/pages/about"
import { BlogPage } from "@/pages/blog"
import { ContactPage } from "@/pages/contact"
import { ExperiencePage } from "@/pages/experience"
import { NotePage } from "@/pages/note"

export default function App() {
  const [paletteOpen, setPaletteOpen] = useState(false)

  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <SiteHeader onOpenPalette={() => setPaletteOpen(true)} />
          <Routes>
            <Route path="/" element={<AboutPage />} />
            <Route path="/notes" element={<BlogPage />} />
            <Route path="/blog" element={<Navigate to="/notes" replace />} />
            <Route path="/notes/:slug" element={<NotePage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/experience/:id" element={<ExperiencePage />} />
            <Route path="*" element={<AboutPage />} />
          </Routes>
          <Locator name="footer">
            <SiteFooter />
          </Locator>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
          <TokenRain />
          <Toaster position="bottom-center" />
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  )
}

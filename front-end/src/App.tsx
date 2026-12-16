import { useState } from "react"
import { MotionConfig } from "motion/react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { CommandPalette } from "@/components/command-palette"
import { Locator } from "@/components/locator"
import { SiteHeader } from "@/components/site-header"
import { ThemeProvider } from "@/components/theme-provider"
import { TokenRain } from "@/components/token-rain"
import { Toaster } from "@/components/ui/sonner"
import { Kbd } from "@/components/ui/kbd"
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
            <footer className="p-2 pt-0">
              <div className="dark mx-auto flex flex-col items-center justify-between gap-3 rounded-3xl bg-background px-6 py-8 font-mono text-xs text-muted-foreground sm:flex-row sm:px-10 dark:ring-1 dark:ring-white/10">
                <p>© {new Date().getFullYear()} Salar Satti · built with React + shadcn/ui</p>
                <p className="flex items-center gap-1.5">
                  Press <Kbd>⌘K</Kbd> · or try ↑↑↓↓←→←→BA
                </p>
              </div>
            </footer>
          </Locator>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
          <TokenRain />
          <Toaster position="bottom-center" />
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  )
}

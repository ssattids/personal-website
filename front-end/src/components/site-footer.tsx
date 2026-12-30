import { ArrowUp } from "lucide-react"
import { Link, useLocation } from "react-router"

import { activePage, PAGES } from "@/lib/sections"
import { useGoToSection } from "@/hooks/use-go-to-section"
import { cn } from "@/lib/utils"
import { Locator } from "@/components/locator"
import { Kbd } from "@/components/ui/kbd"

// The header's nav again at the foot of the page: the same mark and pages, the page you're on marked the same way, but
// laid flat in the footer rather than floating, with a way back to the top in place of search and the theme switch
export function SiteFooter() {
  const { pathname } = useLocation()
  const goToSection = useGoToSection()
  const active = activePage(pathname)
  const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" })

  return (
    <footer className="p-2 pt-0">
      <div className="dark mx-auto rounded-3xl bg-background px-6 py-8 text-muted-foreground sm:px-10 dark:ring-1 dark:ring-white/10">
        <Locator name="nav">
          <nav className="flex flex-col items-center justify-between gap-4 border-b pb-6 sm:flex-row">
            <div className="flex items-center gap-1">
              <a
                href="/#top"
                onClick={(e) => {
                  e.preventDefault()
                  goToSection("top")
                }}
                className="mr-1 flex size-8 items-center justify-center rounded-full bg-foreground font-mono text-xs font-bold text-background"
                aria-label="Home"
              >
                SS
              </a>
              <ul className="flex items-center">
                {PAGES.map((p) => (
                  <li key={p.path}>
                    <Link
                      to={p.path}
                      // the page you're already on just goes back up
                      onClick={(e) => {
                        if (pathname !== p.path) return
                        e.preventDefault()
                        toTop()
                      }}
                      className={cn(
                        "block rounded-full px-3 py-1.5 text-sm transition-colors",
                        active === p.path ? "bg-accent text-foreground" : "hover:text-foreground",
                      )}
                    >
                      {p.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={toTop}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs transition-colors hover:text-foreground"
            >
              back to top
              <ArrowUp className="size-3.5" />
            </button>
          </nav>
        </Locator>
        <div className="flex flex-col items-center justify-between gap-3 pt-6 text-center font-mono text-xs sm:flex-row">
          <p>© {new Date().getFullYear()} Salar Satti · built with React + shadcn/ui</p>
          <p className="flex items-center gap-1.5">
            Press <Kbd>⌘K</Kbd> · or try ↑↑↓↓←→←→BA
          </p>
        </div>
      </div>
    </footer>
  )
}

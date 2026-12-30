import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"

import { cn } from "@/lib/utils"

const DEV_MODE = import.meta.env.DEV && import.meta.env.VITE_DEV_MODE === "1"

// the id of the Locator around this one
const Outer = createContext("")

// the id of the Locator around it, read out, and handed on by hand: for Locators rendered in a separate React root,
// like a label pinned in a 3D scene by drei's Html, which the context doesn't reach
export function LocatorPath({ children }: { children: (path: string) => ReactNode }) {
  return children(use(Outer))
}
export function LocatorScope({ path, children }: { path: string; children: ReactNode }) {
  return <Outer value={path}>{children}</Outer>
}

// in dev mode (VITE_DEV_MODE=1), a Locator names what it wraps: hovering it shows its id in its top right corner, and
// clicking the id copies it, to point an agent like Claude Code at it. The id leads with the names of the Locators
// around it, "activation-functions › layer-matrix", and a figure that plays in steps adds the step on show:
// "activation-functions › layer-matrix step 3/5". Otherwise a Locator only shows what it wraps, and so its className,
// for the wrapper in dev mode, goes unused. The copy, in quotes, also leads with the page's path,
// "url: /notes/activation-functions/ › activation-functions › layer-matrix", which the tooltip leaves out. `open` shows
// the id without the pointer on it, for a Locator standing for something that isn't in the page, like a matrix drawn in
// a 3D scene, which shows it while the pointer is on the matrix
export function Locator({
  name,
  className,
  open,
  children,
}: {
  name: string
  className?: string
  open?: boolean
  children: ReactNode
}) {
  const outer = use(Outer)
  const box = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<string>()
  const [copied, setCopied] = useState(false)

  // a played figure's controls carry the step on show as data-step; controls inside a Locator within this one are that
  // one's
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => {
      const controls = Array.from(el.querySelectorAll("[data-step]")).find((c) => c.closest(".locator") === el)
      setStep(controls?.getAttribute("data-step") ?? undefined)
    }
    read()
    const watch = new MutationObserver(read)
    watch.observe(el, { subtree: true, attributeFilter: ["data-step"] })
    return () => watch.disconnect()
  }, [])

  if (!DEV_MODE) return children
  const path = outer ? `${outer} › ${name}` : name
  const id = step ? `${path} step ${step}` : path
  const copy = () =>
    navigator.clipboard.writeText(`"url: ${window.location.pathname.replace(/\/?$/, "/")} › ${id}"`).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    })
  return (
    <Outer value={path}>
      <div ref={box} className={cn("locator relative", className)}>
        {children}
        {/* on the top edge, half inside, so the pointer can reach it without leaving what's wrapped; only the innermost
            Locator under the pointer shows its id */}
        <button
          type="button"
          onClick={copy}
          className={cn(
            "invisible absolute top-0 right-2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-md border bg-popover px-2 py-1 font-mono text-[11px] whitespace-nowrap text-popover-foreground shadow-md hover:bg-muted [.locator:hover:not(:has(.locator:hover))>&]:visible",
            open && "visible",
          )}
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {id}
        </button>
      </div>
    </Outer>
  )
}

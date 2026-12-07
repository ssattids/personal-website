import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"

import { cn } from "@/lib/utils"

const DEV_MODE = import.meta.env.DEV && import.meta.env.VITE_DEV_MODE === "1"
// px at the top of the window kept clear for the site header, as html's scroll-padding-top in index.css
const HEADER = 80

// the id of the Locator around this one
const Outer = createContext("")

// in dev mode (VITE_DEV_MODE=1), a Locator names what it wraps: hovering it shows its id in its top right corner, on
// top of everything else on the page, and clicking the id copies it, to point an agent like Claude Code at it. The id
// leads with the names of the Locators around it, "activation-functions › layer-matrix", and a figure that plays in
// steps adds the step on show: "activation-functions › layer-matrix step 3/5". Otherwise a Locator only shows what it
// wraps, and so its className, for the wrapper in dev mode, goes unused
export function Locator({ name, className, children }: { name: string; className?: string; children: ReactNode }) {
  const outer = use(Outer)
  const box = useRef<HTMLDivElement>(null)
  const badge = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState<string>()
  const [copied, setCopied] = useState(false)

  // the id goes on the top edge of what's wrapped, half inside, so the pointer can reach it without leaving; while that
  // edge is above the window or under the site header, the id waits just below the header instead
  const place = () => {
    const r = box.current!.getBoundingClientRect()
    badge.current!.style.top = `${Math.min(Math.max(r.top, HEADER), r.bottom)}px`
    badge.current!.style.left = `${r.right - 8}px`
  }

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

  // the id is a popover, so it's drawn in the top layer, above everything else on the page, where nothing can cover it
  // or cut it off. That places it against the window, so it's placed again whenever the pointer moves onto something
  // in what's wrapped, and as the page scrolls under the pointer
  useEffect(() => {
    const el = box.current
    if (!el) return
    badge.current!.showPopover()
    const follow = () => {
      if (el.matches(":hover")) place()
    }
    window.addEventListener("scroll", follow, { passive: true })
    return () => window.removeEventListener("scroll", follow)
  }, [])

  if (!DEV_MODE) return children
  const path = outer ? `${outer} › ${name}` : name
  const id = step ? `${path} step ${step}` : path
  const copy = () =>
    navigator.clipboard.writeText(id).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    })
  return (
    <Outer value={path}>
      <div ref={box} onPointerOver={place} className={cn("locator", className)}>
        {children}
        {/* only the innermost Locator under the pointer shows its id. In the top layer, the pointer on the id doesn't
            count as on what's wrapped, so the id keeps itself showing then */}
        <button
          ref={badge}
          type="button"
          popover="manual"
          onClick={copy}
          className="invisible fixed inset-auto flex -translate-x-full -translate-y-1/2 items-center gap-1.5 rounded-md border bg-popover px-2 py-1 font-mono text-[11px] whitespace-nowrap text-popover-foreground shadow-md hover:visible hover:bg-muted [.locator:hover:not(:has(.locator:hover))>&]:visible"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {id}
        </button>
      </div>
    </Outer>
  )
}

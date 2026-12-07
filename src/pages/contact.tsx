import { useEffect } from "react"

import { Locator } from "@/components/locator"
import { Contact } from "@/sections/contact"

export function ContactPage() {
  useEffect(() => {
    document.title = "Contact · Salar Satti"
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [])

  return (
    <main>
      <Locator name="contact">
        <Contact className="min-h-svh" />
      </Locator>
    </main>
  )
}

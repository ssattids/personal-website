import { useEffect } from "react"

import { Locator } from "@/components/locator"
import { Blog } from "@/sections/blog"

export function BlogPage() {
  useEffect(() => {
    document.title = "Notes · Salar Satti"
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [])

  return (
    <main>
      <Locator name="blog">
        <Blog className="min-h-svh" />
      </Locator>
    </main>
  )
}

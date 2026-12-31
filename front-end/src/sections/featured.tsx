import { motion } from "motion/react"
import { ArrowRight } from "lucide-react"
import { Link } from "react-router"

import { posts } from "@/data/content"
import { FeaturedNotes } from "@/components/featured-notes"
import { Panel } from "@/components/panel"

const published = posts.filter((p) => p.url?.startsWith("/")).length

// the home page's pick of the notes: the same featured cards as the top of the notes list
export function Featured() {
  return (
    <Panel id="featured">
      <div className="mx-auto max-w-5xl px-6 py-14 sm:py-20">
        <motion.div
          className="mb-8 flex flex-wrap items-end justify-between gap-4"
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
          <div>
            <p className="flex w-fit items-center gap-1 rounded-full bg-neutral-900 p-1 shadow-lg shadow-black sm:gap-2">
              <span className="rounded-full bg-neutral-950 px-2 py-1 font-mono text-[10px] text-signal-1 sm:text-xs">
                featured
              </span>
              <span className="pr-2 text-[10px] text-neutral-300 sm:text-xs">Start here</span>
            </p>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl">
              Featured <span className="text-muted-foreground">notes</span>
            </h2>
          </div>
          <Link
            to="/notes"
            className="group flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            All {published} notes
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </motion.div>

        <FeaturedNotes />
      </div>
    </Panel>
  )
}

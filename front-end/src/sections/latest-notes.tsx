import { motion } from "motion/react"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { Link } from "react-router"

import { posts, type Post } from "@/data/content"
import { Locator } from "@/components/locator"
import { Panel } from "@/components/panel"
import { Badge } from "@/components/ui/badge"

// the notes list runs newest first, so its top published entries are the latest
const published = posts.filter((p) => p.url?.startsWith("/"))
const latest = published.slice(0, 3)

export function LatestNotes() {
  return (
    <Panel id="latest-notes">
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
                new
              </span>
              <span className="pr-2 text-[10px] text-neutral-300 sm:text-xs">Just published</span>
            </p>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl">
              Latest <span className="text-muted-foreground">notes</span>
            </h2>
          </div>
          <Link
            to="/notes"
            className="group flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            All {published.length} notes
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </motion.div>

        <ul className="grid gap-4 md:grid-cols-3">
          {latest.map((post, i) => (
            <NoteCard key={post.slug} post={post} index={i} />
          ))}
        </ul>
      </div>
    </Panel>
  )
}

function NoteCard({ post, index }: { post: Post; index: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
    >
      <Locator name={post.slug} className="h-full">
        <Link
          to={post.url!}
          className="group flex h-full flex-col rounded-xl bg-card p-5 ring-1 ring-foreground/10 transition-colors hover:bg-accent/50 hover:ring-foreground/20"
        >
          <div className="flex items-center justify-between font-mono text-xs text-muted-foreground">
            <span>
              <span className="text-foreground">{post.date}</span> · {post.readingTime}
            </span>
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
          </div>
          <h3 className="mt-3 text-lg leading-tight font-medium tracking-[-0.02em]">{post.title}</h3>
          <p className="mt-1.5 line-clamp-3 text-sm text-muted-foreground">{post.summary}</p>
          <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
            {post.tags.map((t) => (
              <Badge key={t} variant="secondary" className="font-mono text-[11px]">
                {t}
              </Badge>
            ))}
          </div>
        </Link>
      </Locator>
    </motion.li>
  )
}

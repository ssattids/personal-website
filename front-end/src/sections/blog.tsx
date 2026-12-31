import { useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react"
import { motion } from "motion/react"
import { ArrowUpRight, PenLine } from "lucide-react"
import { Link, useSearchParams } from "react-router"

import { posts, type Post } from "@/data/content"
import { cn } from "@/lib/utils"
import { FeaturedNotes } from "@/components/featured-notes"
import { Locator } from "@/components/locator"
import { Panel } from "@/components/panel"
import { SectionHeading } from "@/components/section-heading"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"

// every tag in first-seen order, with how many posts carry it
const tagCounts = posts.reduce((m, p) => {
  p.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1))
  return m
}, new Map<string, number>())

export function Blog({ className }: { className?: string }) {
  // the active tag lives in the URL so a note's tag badges can link straight to a filtered list
  const [params, setParams] = useSearchParams()
  const tag = params.get("tag")
  const shown = tag ? posts.filter((p) => p.tags.includes(tag)) : posts
  const published = shown.filter((p) => p.url).length
  const pick = (t: string | null) =>
    setParams((q) => (t ? q.set("tag", t) : q.delete("tag"), q), { replace: true, preventScrollReset: true })

  return (
    <Panel id="blog" className={className}>
      <div className="mx-auto max-w-5xl px-6 py-28">
        <SectionHeading
          index="06"
          eyebrow="blog"
          title={
            <>
              Notes from the <span className="text-muted-foreground">inference loop</span>
            </>
          }
        >
          Writing about agents, evals, and data at scale. Some of it is still in the oven.
        </SectionHeading>

        <Locator name="tags">
          <TagChips tag={tag} pick={pick} />
        </Locator>

        <Locator name="posts">
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 font-mono text-xs text-muted-foreground">
              <span>
                <span className="text-signal-3">$</span> ls -lt ~/notes{tag && ` | grep "${tag}"`}
              </span>
              <span>
                {published} published · {shown.length - published} drafting
              </span>
            </div>
            {/* the whole list's best, so not under a tag */}
            {!tag && (
              <Locator name="featured">
                <FeaturedNotes className="border-b p-4" />
              </Locator>
            )}
            <ul className="divide-y">
              {shown.map((post, i) => (
                <PostRow key={post.slug} post={post} index={i} />
              ))}
            </ul>
          </Card>
        </Locator>
      </div>
    </Panel>
  )
}

// The tag filter. On a phone it fills two rows: as many of the most-used tags as fit, stretched to the edge,
// then a chip that shows the rest. The picked tag always stays, so a link to a rare tag still shows its chip.
// Wider screens show every tag, in order. An unseen copy of every chip gives their widths, so the fit is
// worked out before any are hidden.
function TagChips({ tag, pick }: { tag: string | null; pick: (t: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const [fit, setFit] = useState<string[] | null>(null) // the tags a phone shows, in its order; null until measured
  const row = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const measure = () => {
      if (!row.current || !copy.current) return
      const next = twoRows(row.current, copy.current, tag)
      setFit((prev) => (prev?.join("\n") === next.join("\n") ? prev : next))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(row.current!)
    // the chips' font may land after the first measure
    document.fonts.ready.then(measure)
    return () => watch.disconnect()
  }, [tag])

  const rest = fit ? tagCounts.size - fit.length : 0
  const folded = !open && fit
  return (
    <div className="relative mb-4">
      <div ref={row} className="flex flex-wrap gap-1.5">
        <TagChip label="all" count={posts.length} active={!tag} onClick={() => pick(null)} className={stretch} />
        {[...tagCounts].map(([t, n]) => (
          <TagChip
            key={t}
            label={t}
            count={n}
            active={tag === t}
            onClick={() => pick(tag === t ? null : t)}
            className={cn(stretch, folded && (fit.includes(t) ? "order-(--phone) sm:order-none" : "hidden sm:flex"))}
            style={folded ? ({ "--phone": fit.indexOf(t) + 1 } as CSSProperties) : undefined}
          />
        ))}
        {rest > 0 && (
          <MoreChip aria-expanded={open} onClick={() => setOpen(!open)} className={cn(stretch, "order-last sm:hidden")}>
            {open ? "fewer" : `+${rest} more`}
          </MoreChip>
        )}
      </div>
      <div ref={copy} aria-hidden className="invisible absolute inset-x-0 top-0 flex flex-wrap gap-1.5">
        <TagChip label="all" count={posts.length} active={false} />
        {[...tagCounts].map(([t, n]) => (
          <TagChip key={t} label={t} count={n} active={false} />
        ))}
        <MoreChip>+{tagCounts.size} more</MoreChip>
      </div>
    </div>
  )
}

// on a phone each row's chips grow to reach the edge
const stretch = "grow justify-center sm:grow-0"

// The tags a phone shows, row 1's then row 2's. The picked tag goes first, then the most-used. Each goes in the
// first row with room for it, and is left out if neither has room. Row 1 starts with "all", and row 2 keeps room
// at its end for the "more" chip.
function twoRows(row: HTMLElement, copy: HTMLElement, picked: string | null) {
  const width = row.clientWidth - 0.5 // a hair under, so rounding never wraps a row that just fits
  const gap = parseFloat(getComputedStyle(row).columnGap)
  const [all, ...widths] = Array.from(copy.children, (c) => c.getBoundingClientRect().width)
  const more = widths.pop()!
  const tags = [...tagCounts.keys()]
  const byUse = [...tags].sort(
    (a, b) => Number(b === picked) - Number(a === picked) || tagCounts.get(b)! - tagCounts.get(a)!,
  )

  const used = [all, more]
  const rows: string[][] = [[], []]
  for (const t of byUse) {
    const w = widths[tags.indexOf(t)]
    const r = used.findIndex((u) => u + gap + w <= width)
    if (r < 0) continue
    used[r] += gap + w
    rows[r].push(t)
  }
  return rows.flat()
}

function MoreChip({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "rounded-full border border-dashed px-3 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground",
        className,
      )}
      {...props}
    />
  )
}

function TagChip({
  label,
  count,
  active,
  onClick,
  className,
  style,
}: {
  label: string
  count: number
  active: boolean
  onClick?: () => void
  className?: string
  style?: CSSProperties
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={style}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors",
        active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:border-foreground/40 hover:text-foreground",
        className,
      )}
    >
      {label}
      <span className={active ? "text-background/60" : "text-muted-foreground/60"}>{count}</span>
    </button>
  )
}

function PostRow({ post, index }: { post: Post; index: number }) {
  const live = Boolean(post.url)
  const internal = post.url?.startsWith("/")
  const Row = internal ? Link : live ? "a" : "div"
  const linkProps = internal
    ? { to: post.url! }
    : live
      ? { href: post.url, target: "_blank", rel: "noreferrer" }
      : {}

  return (
    <Locator name={post.slug}>
      <motion.li
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ delay: index * 0.08 }}
      >
        <Row
          {...(linkProps as { to: string })}
          className={cn(
            "group grid gap-2 px-5 py-5 sm:grid-cols-[8rem_1fr_auto] sm:items-start sm:gap-6",
            live && "transition-colors hover:bg-accent/50",
          )}
        >
          <div className="font-mono text-xs text-muted-foreground sm:pt-1">
            {live ? (
              <>
                <p className="text-foreground">{post.date}</p>
                <p>{post.readingTime}</p>
              </>
            ) : (
              <p className="flex items-center gap-1.5 text-signal-3">
                <PenLine className="size-3" />
                drafting
              </p>
            )}
          </div>
          <div className="min-w-0">
            <h3 className={cn("text-lg leading-tight font-medium tracking-[-0.02em]", !live && "text-foreground/80")}>
              {post.title}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{post.summary}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {post.tags.map((t) => (
                <Badge key={t} variant="secondary" className="font-mono text-[11px]">
                  {t}
                </Badge>
              ))}
            </div>
          </div>
          {live && (
            <ArrowUpRight className="hidden size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground sm:block" />
          )}
        </Row>
      </motion.li>
    </Locator>
  )
}

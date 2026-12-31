import { motion } from "motion/react"
import { ArrowRight } from "lucide-react"
import { Link } from "react-router"

import { posts, type Post } from "@/data/content"
import { cn } from "@/lib/utils"
import { Locator } from "@/components/locator"
import { Badge } from "@/components/ui/badge"
import activationFunctionsFigure from "@/assets/featured-activation-functions.webp"
import attentionFigure from "@/assets/featured-attention.webp"
import bert3dFigure from "@/assets/featured-bert-3d.webp"

// The notes shown large, at the top of the notes list and on the home page. Each has a picture of its main figure,
// which e2e/scripts/shoot-featured.mjs takes. The first gets the tall card on the right, the other two stack on its
// left. `stage` is the background the picture was taken on, so it fills the space the picture leaves.
const FEATURED: Featured[] = [
  {
    post: published("bert-3d"),
    image: bert3dFigure,
    alt: "BERT's 12 encoder layers side by side in 3D, every matrix drawn to scale",
    stage: "bg-background",
  },
  {
    post: published("attention"),
    image: attentionFigure,
    alt: "Attention arcs from one word to every other word in a sentence, over its query, key, score and output rows",
  },
  {
    post: published("activation-functions"),
    image: activationFunctionsFigure,
    alt: "Four ReLU lines, each bent at its own temperature, adding up to a curve that rises and falls through the data",
  },
]

type Featured = { post: Post; image: string; alt: string; stage?: string }

function published(slug: string) {
  const found = posts.find((p) => p.slug === slug)
  if (!found?.url) throw new Error(`featured note "${slug}" isn't published`)
  return found
}

// The featured notes as a grid: the main one tall on the right from 768px, the other two stacked on its left
export function FeaturedNotes({ className }: { className?: string }) {
  const [main, ...side] = FEATURED
  return (
    <div className={cn("grid gap-4 md:grid-cols-[2fr_3fr] md:grid-rows-2", className)}>
      <FeaturedCard {...main} main className="md:col-start-2 md:row-span-2 md:row-start-1" />
      {side.map((f) => (
        <FeaturedCard key={f.post.slug} {...f} className="md:col-start-1" />
      ))}
    </div>
  )
}

// a featured note: its picture, then what it is. The main one is tall, so its picture takes the height its text leaves.
// The card has the card colour the pictures were taken on, so it looks the same on the notes list and on a panel.
function FeaturedCard({ post, image, alt, stage, main, className }: Featured & { main?: boolean; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      className={className}
    >
      <Locator name={post.slug} className="h-full">
        <Link
          to={post.url!}
          className="group flex h-full flex-col overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10 transition-colors hover:ring-foreground/25"
        >
          <div
            className={cn(
              "relative overflow-hidden border-b",
              main ? "aspect-[2.4] md:aspect-auto md:min-h-48 md:flex-1" : "aspect-[2/1]",
              stage,
            )}
          >
            <img
              src={image}
              alt={alt}
              className="absolute inset-0 size-full object-contain p-2 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          </div>
          <div className={cn("flex flex-col gap-1.5", main ? "p-5" : "p-4")}>
            <p className="font-mono text-xs text-muted-foreground">
              <span className="text-foreground">{post.date}</span> · {post.readingTime}
            </p>
            <h3
              className={cn(
                "leading-tight font-medium tracking-[-0.02em]",
                main ? "text-2xl sm:text-3xl" : "text-lg",
              )}
            >
              {post.title}
            </h3>
            <p className={cn("text-sm text-muted-foreground", !main && "line-clamp-2")}>{post.summary}</p>
            {main && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {post.tags.map((t) => (
                    <Badge key={t} variant="secondary" className="font-mono text-[11px]">
                      {t}
                    </Badge>
                  ))}
                </div>
                <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                  Open the note
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            )}
          </div>
        </Link>
      </Locator>
    </motion.div>
  )
}

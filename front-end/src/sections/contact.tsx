import { useEffect, useRef, useState } from "react"
import { motion, useInView } from "motion/react"
import { Copy, Mail } from "lucide-react"
import { toast } from "sonner"

import { profile } from "@/data/content"
import { cn } from "@/lib/utils"
import { Locator } from "@/components/locator"
import { Panel } from "@/components/panel"
import { SectionHeading } from "@/components/section-heading"
import { SlideButton } from "@/components/slide-button"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

const SCRIPT: { cmd: string; out: string[] }[] = [
  { cmd: "whoami", out: [`${profile.name.toLowerCase()} · ${profile.role.toLowerCase()}`] },
  {
    cmd: "cat contact.json",
    out: [
      "{",
      `  "email": "${profile.email}",`,
      `  "location": "${profile.location}"`,
      "}",
    ],
  },
]

// the terminal's user and machine, in its title bar and its prompt
const LOGIN = "salar@boston"

const LINES = SCRIPT.flatMap(({ cmd, out }) => [{ cmd: true, text: cmd }, ...out.map((text) => ({ cmd: false, text }))])

// milliseconds: before the first command starts, per letter typed, and per output line. There's no pause between:
// a typed command prints at the next letter's beat, and the next command types straight in under its output
const START = 150
const TYPE = 25
const OUT = 60
// seconds each output line and the buttons take to fade in
const FADE = 0.35

// Where the terminal is: every line before `line` is out, and at a command, `chars` of its letters are typed
type At = { line: number; chars: number }
const END: At = { line: LINES.length, chars: 0 }

// how long the terminal waits at `at` before its next move
function wait({ line, chars }: At) {
  if (!LINES[line].cmd) return OUT
  return line === 0 && chars === 0 ? START : TYPE
}

// its next move: type the command's next letter, or once it's all typed, run it and print the next line
function next({ line, chars }: At): At {
  const { cmd, text } = LINES[line]
  return cmd && chars < text.length ? { line, chars: chars + 1 } : { line: line + 1, chars: 0 }
}

export async function copyEmail() {
  try {
    await navigator.clipboard.writeText(profile.email)
    toast.success("Email copied", { description: profile.email })
  } catch {
    toast.error("Couldn't copy. Here it is:", { description: profile.email })
  }
}

export function Contact({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: "-120px" })
  const [at, setAt] = useState<At>({ line: 0, chars: 0 })
  const done = at.line >= LINES.length

  useEffect(() => {
    if (!inView || done) return
    const id = setTimeout(() => setAt(next), wait(at))
    return () => clearTimeout(id)
  }, [inView, at, done])

  return (
    <Panel id="contact" backdrop="beam" className={className}>
      <div className="mx-auto max-w-4xl px-6 py-28">
        <SectionHeading
          index="07"
          eyebrow="contact"
          title={
            <>
              Let's build something <span className="text-muted-foreground">that talks back</span>
            </>
          }
        />

        <Locator name="terminal">
          <Card ref={ref} className="gap-0 overflow-hidden p-0">
            <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2.5">
              <span className="size-3 rounded-full bg-red-400/80" />
              <span className="size-3 rounded-full bg-yellow-400/80" />
              <span className="size-3 rounded-full bg-green-400/80" />
              <span className="ml-3 font-mono text-xs text-muted-foreground">{LOGIN}: ~</span>
            </div>
            {/* the finished terminal, unseen, sits under the live one, so the box is its final size from the start
                and every line it types already has room */}
            <div className="grid p-5 font-mono text-sm">
              <div aria-hidden className="invisible col-start-1 row-start-1">
                <Screen at={END} />
              </div>
              <div className="col-start-1 row-start-1">
                <Screen at={at} />
              </div>
            </div>
          </Card>
        </Locator>
      </div>
    </Panel>
  )
}

// The terminal at `at`: the lines out so far, and the command being typed, whose output prints once it's typed.
// Once everything is out, the buttons and a fresh prompt. Long lines wrap, so they stay inside the box on a phone.
function Screen({ at }: { at: At }) {
  const done = at.line >= LINES.length
  return (
    <>
      {LINES.slice(0, at.line + 1).map((l, i) => {
        const typing = i === at.line
        if (!l.cmd)
          return typing ? null : (
            <motion.p
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: FADE }}
              className="whitespace-pre-wrap break-words"
            >
              {l.text}
            </motion.p>
          )
        return (
          <p key={i} className="break-words">
            <Prompt />
            {typing ? l.text.slice(0, at.chars) : l.text}
            {/* the caret blinks at an empty prompt and holds still while it types */}
            {typing && <Caret blink={at.chars === 0} />}
          </p>
        )
      })}
      {done && (
        <>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: FADE }}
            className="mt-3 flex flex-wrap gap-3"
          >
            <SlideButton label="Send an email" href={`mailto:${profile.email}`} icon={<Mail />} />
            <Button variant="outline" className="h-auto rounded-lg border-white/20 py-2" onClick={copyEmail}>
              <Copy /> Copy address
            </Button>
          </motion.div>
          <p className="mt-4">
            <Prompt />
            <Caret blink />
          </p>
        </>
      )}
    </>
  )
}

// bash's prompt: the user and machine in the site's orange, the folder in bash's usual blue
function Prompt() {
  return (
    <>
      <span className="font-bold text-signal-1">{LOGIN}</span>:<span className="font-bold text-blue-400">~</span>
      {"$ "}
    </>
  )
}

function Caret({ blink }: { blink: boolean }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-2 translate-y-0.5 bg-foreground/70",
        blink && "[animation:caret-blink_1s_steps(1)_infinite]",
      )}
    />
  )
}

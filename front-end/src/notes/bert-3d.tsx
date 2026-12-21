import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"
import { useInView } from "motion/react"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeftOpen,
  Plus,
  RefreshCcw,
  Rows3,
  X,
} from "lucide-react"

import type { Labels, Pan, Show, Trail, Zoom } from "@/components/bert-3d"
import { Locator } from "@/components/locator"
import { Tex } from "@/components/tex"
import { cn } from "@/lib/utils"
import { linksOf, shape, STATIONS, type Link } from "@/notes/bert-3d-model"
import { Bullets, Figure, H2, M, NoteLink, Section, Wide } from "@/notes/parts"

// three.js is heavy, so the scene loads only when the figure comes near the screen
const Bert3D = lazy(() => import("@/components/bert-3d"))

const ZOOM_STEP = 0.7 // how much nearer, or 1 / it further, each zoom click moves the camera
const ROLE: Record<Link["role"], string> = {
  input: "input",
  weight: "learned",
  output: "output",
  act: "activation",
}
// the step's matrices are listed in groups by kind, in this order; a step can rename its weights' group
const GROUPS: { role: Link["role"]; title: string }[] = [
  { role: "weight", title: "Weights" },
  { role: "input", title: "Inputs" },
  { role: "output", title: "Outputs" },
  { role: "act", title: "Activations" },
]
const fmt = (n: number) => n.toLocaleString("en-US")

export function Bert3DNote() {
  return (
    <>
      <Section>
        <Locator name="background-title">
          <H2>Background</H2>
        </Locator>
        <Locator name="background">
          <Bullets
            items={[
              <>
                The <NoteLink to="/notes/bert-parameters">parameter count</NoteLink> showed where BERT-base's 110
                million numbers live. This note shows what BERT does with them: every matrix it multiplies, from token
                ids to the pooled vector, drawn to scale.
              </>,
              <>
                The input is the sentence “my dog is great”, padded to the longest input BERT reads,{" "}
                <M>{"P = 512"}</M> tokens, so every token matrix has 512 rows.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="reading-a-box-title">
          <H2>Reading a box</H2>
        </Locator>
        <Locator name="reading-a-box">
          <Bullets
            items={[
              "Attention out and the feed-forward network stand facing you: the weights, their bias right under them and the output under that. The pooler multiplies two matrices drawn as a box: the left matrix on the left wall, the right matrix on the ceiling, their product just under the box.",
              "The box's depth is the length the two matrices share, so a row's line and a column's line through the box meet on its front face, over the output cell they make. The bright lines trace one such cell.",
              "Lengths are to scale, one unit for every 64 numbers: a head's 64-wide query is one unit, the 768-wide hidden size twelve and the 512 tokens eight. Only the heads are counted rather than scaled: each is a slice half a unit deep.",
              "The embedding tables are too big for that: the token table alone would be 477 units deep. So above the dashed grey grid they're drawn 8 times smaller, one unit for every 512 numbers.",
              "Data flowing through the network is brown, each matrix drawn once, where it's made, with a line to wherever it's used. Learned weights have colours of their own: the embedding tables red and LayerNorm's γ and β grey, as in the parameter count; the query, key and value weights purple, orange and blue, as in the attention note; and attention out's weights pink. Each cell is shaded by its value; the values are made up, the shapes are BERT-base's.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Wide>
          <Locator name="bert-explorer-title">
            <H2>Explore BERT</H2>
          </Locator>
          <Locator name="bert-explorer">
            <Explorer />
          </Locator>
        </Wide>
      </Section>
    </>
  )
}

// what the scene shows, on a card: a checklist of the matrices, then one of the labels, each line on or off by itself;
// its two sections one under the other, or side by side in a `row`
function ViewCard({
  name,
  row,
  show,
  setShow,
  labels,
  setLabels,
}: {
  name: string
  row?: boolean
  show: Show
  setShow: Dispatch<SetStateAction<Show>>
  labels: Labels
  setLabels: Dispatch<SetStateAction<Labels>>
}) {
  return (
    <Locator name={name}>
      <div className={cn("flex w-max gap-1.5 rounded-md border bg-card/90 p-1.5 text-xs", !row && "flex-col")}>
        <Locator name="matrices">
          <Checklist
            title="Matrices"
            options={[
              ["weights", "Learnable Weights"],
              ["activations", "Activations"],
            ]}
            value={show}
            onToggle={(k) => setShow((v) => ({ ...v, [k]: !v[k] }))}
          />
        </Locator>
        <div className={row ? "border-l" : "border-t"} />
        <Locator name="labels">
          <Checklist
            title="Labels"
            options={[
              ["names", "Labels"],
              ["sizes", "Dimensions"],
            ]}
            value={labels}
            onToggle={(k) => setLabels((v) => ({ ...v, [k]: !v[k] }))}
          />
        </Locator>
      </div>
    </Locator>
  )
}

// one section of the view card: its title, then a checkbox for each option, one under the other, each ticked or not by
// itself
function Checklist<K extends string>({
  title,
  options,
  value,
  onToggle,
}: {
  title: string
  options: [K, string][]
  value: Record<K, boolean>
  // ticks or unticks an option, from the latest state, so two clicks before a render both count
  onToggle: (k: K) => void
}) {
  return (
    <div role="group" aria-label={title}>
      <Locator name="title">
        <p className="mb-0.5 px-1.5 font-medium text-muted-foreground">{title}</p>
      </Locator>
      {/* no Locator for each option: in dev mode its id would pop up over the option above, where the pointer clicks */}
      {options.map(([k, text]) => (
        <button
          key={k}
          type="button"
          role="checkbox"
          aria-checked={value[k]}
          onClick={() => onToggle(k)}
          className={cn(
            "flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left whitespace-nowrap hover:bg-muted",
            value[k] ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "grid size-3.5 shrink-0 place-items-center rounded-[3px] border",
              value[k] ? "border-foreground bg-foreground text-background" : "border-muted-foreground",
            )}
          >
            {value[k] && <Check className="size-3" strokeWidth={3} />}
          </span>
          {text}
        </button>
      ))}
    </div>
  )
}

function Explorer() {
  const wrap = useRef<HTMLDivElement>(null)
  const near = useInView(wrap, { once: true, margin: "300px" })
  // none picked at first: the figure opens on every step
  const [step, setStep] = useState<number | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [zoom, setZoom] = useState<Zoom>({ n: 0, factor: 1 })
  // in full screen: the browser's own, "screen", or, where it won't, the figure filling the window
  const [full, setFull] = useState<false | "screen" | "window">(false)
  // the figure's height on the page, held while it's out in full screen, so the page doesn't shrink under it and the
  // reader comes back to the same place
  const [held, setHeld] = useState(0)
  // the matrix followed by its "made in" or "used in" link, lit in the step it left as well as the one it reached
  const [trail, setTrail] = useState<Trail | null>(null)
  // whether the sidebar is out, on desktop; picking a matrix brings it out
  const [side, setSide] = useState(true)
  // how wide the sidebar is while it's out: none on a phone, where it's hidden
  const [inset, setInset] = useState(0)
  // which kinds of matrix are on show: the learned weights, the activations, or both
  const [show, setShow] = useState<Show>({ weights: true, activations: true })
  // which labels are written: the names, the sizes, both or neither. The sizes start off, to keep the scene clear
  const [labels, setLabels] = useState<Labels>({ names: true, sizes: false })
  const go = (i: number | null, mat?: string) => {
    setStep(i)
    setFocus(mat ?? null)
    setTrail(null)
    if (mat) setSide(true)
  }
  const follow = (from: number, to: number, mat: string) => {
    go(to, mat)
    setTrail({ mat, from, to })
  }

  // Full screen asks the browser to show just the figure, hiding its own bars. Where it won't, as on an iPhone, the
  // figure fills the window instead, as a popover: that lifts it over everything on the page, the site's header
  // included, without moving it, so the scene keeps its camera. Not both: going full screen closes any popover.
  const enterFull = () => {
    const el = wrap.current
    if (!el) return
    setHeld(el.offsetHeight)
    const instead = () => setFull("window")
    if (el.requestFullscreen) el.requestFullscreen().catch(instead)
    else instead()
  }
  const leaveFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    setFull(false)
  }
  useLayoutEffect(() => {
    const el = wrap.current
    if (full !== "window" || !el?.showPopover) return
    el.showPopover()
    return () => {
      if (el.matches(":popover-open")) el.hidePopover()
    }
  }, [full])
  // the browser's full screen starting, or ending with Escape or its own controls
  useEffect(() => {
    const sync = () => {
      const on = !!document.fullscreenElement && document.fullscreenElement === wrap.current
      setFull(on ? "screen" : false)
    }
    document.addEventListener("fullscreenchange", sync)
    return () => document.removeEventListener("fullscreenchange", sync)
  }, [])

  // Escape closes the picked matrix's details, or with none open leaves full screen
  useEffect(() => {
    if (!focus && !full) return
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      if (focus) setFocus(null)
      else leaveFull()
    }
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [focus, full])
  const zoomBy = (factor: number) => setZoom((z) => ({ n: z.n + 1, factor }))
  const [pan, setPan] = useState<Pan>({ n: 0, dx: 0, dy: 0 })
  const panBy = (dx: number, dy: number) => setPan((p) => ({ n: p.n + 1, dx, dy }))
  // presses of the angles button, and of the every-step button, which also refits the view on step 0
  const [turnBack, setTurnBack] = useState(0)
  const [refit, setRefit] = useState(0)

  const tool = "grid size-7 place-items-center rounded-md border bg-card/90 text-muted-foreground hover:text-foreground"
  return (
    <Figure>
      <div style={full ? { height: held } : undefined}>
        {/* in full screen the scene takes all the height the controls under it leave; on a phone, where the step's
            details sit under it too, at least 60% of it, and the rest scrolls */}
        <div
          ref={wrap}
          popover={full === "window" ? "manual" : undefined}
          className={cn(
            full &&
              "fixed inset-0 m-0 flex size-full max-h-none max-w-none flex-col overflow-y-auto overscroll-contain border-0 bg-background p-4 text-foreground",
          )}
        >
          <div
            className={cn(
              "relative overflow-hidden rounded-md border max-sm:pt-[76px]",
              full ? "min-h-[60dvh] flex-1" : "aspect-square max-h-[75vh] w-full sm:aspect-[16/10]",
            )}
          >
            {near && (
              <Suspense fallback={null}>
                <Bert3D
                  active={step}
                  focus={focus}
                  trail={trail}
                  zoom={zoom}
                  pan={pan}
                  turnBack={turnBack}
                  refit={refit}
                  inset={side ? inset : 0}
                  show={show}
                  labels={labels}
                  onSelect={go}
                />
              </Suspense>
            )}
            <Sidebar
              open={side}
              close={() => setSide(false)}
              onWidth={setInset}
              step={step}
              focus={focus}
              trail={trail}
              setFocus={setFocus}
              follow={follow}
            />
            {/* at the top left of the part of the scene the sidebar leaves uncovered */}
            <div
              className="absolute top-2 flex gap-1.5 transition-[left] duration-300 ease-out"
              style={{ left: (side ? inset : 0) + 8 }}
            >
              {!side && (
                <button
                  type="button"
                  aria-label="show details"
                  className={cn(tool, "hidden sm:grid")}
                  onClick={() => setSide(true)}
                >
                  <PanelLeftOpen className="size-3.5" />
                </button>
              )}
              <div className="hidden sm:block">
                <ViewCard name="view-card" show={show} setShow={setShow} labels={labels} setLabels={setLabels} />
              </div>
            </div>
            <div className="absolute top-2 right-2 flex flex-col items-end gap-1.5">
              <div className="flex gap-1.5">
                <button type="button" aria-label="zoom in" className={tool} onClick={() => zoomBy(ZOOM_STEP)}>
                  <Plus className="size-3.5" />
                </button>
                <button type="button" aria-label="zoom out" className={tool} onClick={() => zoomBy(1 / ZOOM_STEP)}>
                  <Minus className="size-3.5" />
                </button>
                {/* the camera turned back to the angles the view opened at; the step and the zoom stay */}
                <button type="button" aria-label="reset angles" className={tool} onClick={() => setTurnBack((n) => n + 1)}>
                  <Rows3 className="size-3.5" />
                </button>
                {/* back to every step, step 0, as the figure opens: its angles and its zoom. The refit counts too, so
                    it resets the view when the reader is on step 0 already */}
                <button
                  type="button"
                  aria-label="every step"
                  className={tool}
                  onClick={() => {
                    go(null)
                    setRefit((n) => n + 1)
                  }}
                >
                  <RefreshCcw className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={full ? "leave full screen" : "full screen"}
                  className={tool}
                  onClick={full ? leaveFull : enterFull}
                >
                  {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                </button>
              </div>
              {/* On phones keep the arrows in one row above the planes. */}
              <div className="flex grid-cols-3 gap-1.5 sm:grid">
                <button type="button" aria-label="pan up" className={cn(tool, "col-start-2")} onClick={() => panBy(0, 1)}>
                  <ArrowUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="pan left"
                  className={cn(tool, "col-start-1")}
                  onClick={() => panBy(-1, 0)}
                >
                  <ArrowLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="pan right"
                  className={cn(tool, "col-start-3")}
                  onClick={() => panBy(1, 0)}
                >
                  <ArrowRight className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="pan down"
                  className={cn(tool, "col-start-2")}
                  onClick={() => panBy(0, -1)}
                >
                  <ArrowDown className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
          {/* on a phone the card goes under the scene, where it doesn't cover the zoom and pan buttons */}
          <div className="mt-2 sm:hidden">
            <ViewCard name="view-card-below" row show={show} setShow={setShow} labels={labels} setLabels={setLabels} />
          </div>
          <p className="mt-2 flex items-center justify-end gap-1.5 font-mono text-xs text-muted-foreground">
            <Hand className="size-3.5" />
            drag to turn, right-drag to slide, click a matrix to pick it
          </p>

          <Steps step={step} go={go} />
          {/* on a phone the step's details stay under the scene; on desktop they're in the sidebar */}
          <div className="sm:hidden">
            <Locator name="step-panel">
              {step === null ? (
                <Overview />
              ) : (
                <Panel step={step} focus={focus} trail={trail} setFocus={setFocus} follow={follow} />
              )}
            </Locator>
          </div>
        </div>
      </div>
    </Figure>
  )
}

// on desktop, a sidebar over the scene's left side: the picked matrix's details, then the step on show, as the panel
// under the scene has them on a phone
function Sidebar({
  open,
  close,
  onWidth,
  step,
  focus,
  trail,
  setFocus,
  follow,
}: {
  open: boolean
  close: () => void
  onWidth: (px: number) => void
  step: number | null
  focus: string | null
  trail: Trail | null
  setFocus: (id: string | null) => void
  follow: (from: number, to: number, mat: string) => void
}) {
  const link = step === null || !focus ? undefined : linksOf(step).find((l) => l.mat.id === focus)
  // its width, 0 while hidden on a phone, for the scene to centre in what's left
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(() => onWidth(el.offsetWidth))
    watch.observe(el)
    return () => watch.disconnect()
  }, [onWidth])
  return (
    <aside
      ref={box}
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "absolute inset-y-0 left-0 z-10 hidden w-96 max-w-[45%] flex-col overflow-y-auto border-r bg-card/95 p-4 text-sm shadow-lg backdrop-blur transition-transform duration-300 ease-out sm:flex",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <button
        type="button"
        aria-label="hide details"
        onClick={close}
        className="absolute top-2 right-2 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
      <Locator name="sidebar">
        {link && step !== null && (
          <MatrixDetails link={link} step={step} close={() => setFocus(null)} follow={follow} />
        )}
        {step === null ? (
          <Overview />
        ) : (
          <Panel step={step} focus={focus} trail={trail} setFocus={setFocus} follow={follow} />
        )}
      </Locator>
    </aside>
  )
}

// the picked matrix: its name, shape, kind, parameters, step and where it comes from or goes, each its own Locator
function MatrixDetails({
  link,
  step,
  close,
  follow,
}: {
  link: Link
  step: number
  close: () => void
  follow: (from: number, to: number, mat: string) => void
}) {
  const jump =
    "w-full rounded-md border px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
  const fact = (name: string, label: string, value: React.ReactNode) => (
    <Locator name={name}>
      <div className="flex gap-4 text-xs">
        <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
        <span>{value}</span>
      </div>
    </Locator>
  )
  return (
    <Locator name="matrix">
      <div className="mb-4 space-y-3 border-b pr-6 pb-4">
        <Locator name="name">
          <div className="flex items-start gap-2">
            <span className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: link.color }} />
            <div className="min-w-0 flex-1">
              <Tex className="text-lg text-foreground">{link.mat.sym}</Tex>
              <p className="text-pretty text-muted-foreground">{link.mat.name}</p>
              {link.mat.example && (
                <Locator name="example">
                  <p className="mt-1 text-xs text-pretty text-muted-foreground">{link.mat.example}</p>
                </Locator>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              className="shrink-0 rounded px-1 text-xs text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
            >
              unpick
            </button>
          </div>
        </Locator>
        <div className="space-y-1.5">
          {fact(
            "shape",
            "shape",
            <span className="font-mono">
              {shape(link.mat)}
            </span>,
          )}
          {fact("kind", "kind", <span className="font-mono">{ROLE[link.role]}</span>)}
          {link.params !== undefined &&
            fact("parameters", "parameters", <span className="font-mono">{fmt(link.params)}</span>)}
          {fact("step", "step", `${step + 1}. ${STATIONS[step].title}`)}
        </div>
        {link.from !== undefined && (
          <Locator name="made-in">
            <button type="button" className={jump} onClick={() => follow(step, link.from!, link.mat.id)}>
              ← made in {link.from + 1}. {STATIONS[link.from].title}
            </button>
          </Locator>
        )}
        {link.to !== undefined && (
          <Locator name="used-in">
            <button type="button" className={jump} onClick={() => follow(step, link.to!, link.mat.id)}>
              used in {link.to + 1}. {STATIONS[link.to].title} →
            </button>
          </Locator>
        )}
      </div>
    </Locator>
  )
}

// a numbered button for every step, after 0 for the overview of them all, and previous and next under them, which
// count 0 as a step too. On a phone only previous and next: the numbers would wrap onto two rows, and the step's
// number is in its details under them
function Steps({ step, go }: { step: number | null; go: (i: number | null, mat?: string) => void }) {
  const arrow =
    "grid size-7 place-items-center rounded-md border text-muted-foreground hover:text-foreground disabled:opacity-30"
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <div className="hidden flex-wrap justify-center gap-1 sm:flex">
        <button
          type="button"
          title="Every step"
          onClick={() => go(null)}
          className={cn(
            "size-7 rounded-md font-mono text-[11px] transition-colors",
            step === null ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          0
        </button>
        {STATIONS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            title={s.title}
            onClick={() => go(i)}
            className={cn(
              "size-7 rounded-md font-mono text-[11px] transition-colors",
              i === step
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          aria-label="previous step"
          className={arrow}
          disabled={step === null}
          onClick={() => go(step === null || step === 0 ? null : step - 1)}
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          aria-label="next step"
          className={arrow}
          disabled={step === STATIONS.length - 1}
          onClick={() => go(step === null ? 0 : step + 1)}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}

function Overview() {
  return (
    <div className="mt-4 space-y-2 text-sm sm:mt-0">
      <Locator name="overview-title">
        <p className="font-medium">Every step, top to bottom</p>
      </Locator>
      <Locator name="overview-text">
        <p className="text-muted-foreground">
          Follow {STATIONS.length} steps from the raw sentence through the first encoder layer to the pooled vector.{" "}
          <span className="sm:hidden">Step through them with the arrows.</span>
          <span className="max-sm:hidden">Click a step's number to fly to it.</span>
        </p>
      </Locator>
    </div>
  )
}

// the step on show: what it does, its formula with every matrix's shape, the traced cell, and its matrices, each linked
// to the step it comes from or goes on to
function Panel({
  step,
  focus,
  trail,
  setFocus,
  follow,
}: {
  step: number
  focus: string | null
  trail: Trail | null
  setFocus: (id: string | null) => void
  follow: (from: number, to: number, mat: string) => void
}) {
  const s = STATIONS[step]
  const links = linksOf(step)
  const followed = trail && links.find((l) => l.mat.id === trail.mat)
  const jump =
    "ml-[4.5rem] block rounded text-left font-mono text-[11px] text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
  return (
    <div className="mt-4 space-y-3 text-sm sm:mt-0">
      <div>
        <Locator name="step-title">
          <p className="pr-6 font-medium">
            {step + 1}. {s.title}
          </p>
        </Locator>
        <Locator name="step-text">
          <p className="mt-1 text-pretty text-muted-foreground">{s.text}</p>
        </Locator>
        {/* the note that explains the step in full, right under what the step does, where it's seen */}
        {s.note && (
          <Locator name="more-in">
            <p className="mt-1.5 text-xs text-muted-foreground">
              More in <NoteLink to={s.note.to}>{s.note.text}</NoteLink>.
            </p>
          </Locator>
        )}
      </div>
      {trail && followed && (
        <Locator name="followed">
          <p className="flex flex-wrap items-baseline gap-x-1.5 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            <span className="size-2 shrink-0 self-center rounded-full" style={{ background: followed.color }} />
            <Tex className="text-foreground">{followed.mat.sym}</Tex>
            <span className="font-mono text-[11px] text-foreground">
              {shape(followed.mat)}
            </span>
            <span>
              {trail.from < trail.to ? "made" : "used"} in {trail.from + 1}. {STATIONS[trail.from].title}
            </span>
          </p>
        </Locator>
      )}
      {s.cell && (
        <Locator name="bright-lines">
          <p className="text-pretty text-muted-foreground">
            <span className="text-foreground">The bright lines: </span>
            {s.cell}
          </p>
        </Locator>
      )}

      {/* the raw text step has no matrices, so no list */}
      {links.length > 0 && (
        <Locator name="matrices">
          <div className="space-y-3">
            {GROUPS.map(({ role, title: t }) => {
              const g = { role, title: role === "weight" ? (s.weights ?? t) : t }
              const group = links.filter((l) => l.role === g.role)
              if (group.length === 0) return null
              return (
                <Locator key={g.role} name={g.title.toLowerCase()}>
                  <div>
                    <Locator name="title">
                      <p className="mb-1 text-xs font-medium text-muted-foreground">
                        {g.title}{s.heads && role !== "input" && ` · all ${s.heads} heads`}
                      </p>
                    </Locator>
                <ul className="divide-y rounded-md border text-xs">
                  {group.map((l) => {
                    const on = focus === l.mat.id
                    return (
                      <Locator key={l.mat.id} name={l.mat.id}>
                        {/* stacked, so a row fits the narrow sidebar: name, then shape and kind, then where it comes from or goes */}
                        <li className={cn("space-y-1 px-2 py-1.5 transition-colors", on && "bg-muted")}>
                          <button
                            type="button"
                            onClick={() => setFocus(on ? null : l.mat.id)}
                            className="flex w-full items-baseline gap-2 text-left"
                          >
                            <span
                              className="size-2 shrink-0 translate-y-[-1px] self-center rounded-full"
                              style={{ background: l.color }}
                            />
                            <span className="w-12 shrink-0 [&_.katex]:text-[1.1em]">
                              <Tex className="text-foreground">{l.mat.sym}</Tex>
                            </span>
                            <span className="min-w-0 flex-1 text-pretty text-muted-foreground">{l.mat.name}</span>
                          </button>
                          <p className="pl-[4.5rem] font-mono text-[11px] text-muted-foreground">
                            <span className="text-foreground">
                              {shape(l.mat)}
                            </span>{" "}
                            {ROLE[l.role]}
                            {l.params !== undefined && `, ${fmt(l.params)} parameters`}
                          </p>
                          {l.from !== undefined && (
                            <button type="button" className={jump} onClick={() => follow(step, l.from!, l.mat.id)}>
                              ← made in {l.from + 1}. {STATIONS[l.from].title}
                            </button>
                          )}
                          {l.to !== undefined && (
                            <button type="button" className={jump} onClick={() => follow(step, l.to!, l.mat.id)}>
                              used in {l.to + 1}. {STATIONS[l.to].title} →
                            </button>
                          )}
                        </li>
                      </Locator>
                    )
                  })}
                </ul>
                  </div>
                </Locator>
              )
            })}
          </div>
        </Locator>
      )}

      {/* the formula, and the same with each matrix's shape, last */}
      <div className="space-y-1 rounded-md bg-muted/50 px-3 py-2 [&_.katex-display]:my-1">
        {s.heads && <p className="text-xs text-muted-foreground">For one head</p>}
        <Locator name="formula">
          <Tex display>{s.formula}</Tex>
        </Locator>
        <Locator name="shapes">
          <Tex display className="text-xs text-muted-foreground">
            {s.shapes}
          </Tex>
        </Locator>
      </div>
    </div>
  )
}

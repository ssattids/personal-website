import { useRef, type ReactNode } from "react"
import { motion } from "motion/react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import { Accordion, Bullets, Components, Figure, Formula, H2, H3, M, NoteLink, Section, SubBullets, texColor, texNote } from "@/notes/parts"
import { useStepLoop } from "@/notes/attention"
import { Calc, CALCULATING, Landing, OPENING, beatClock, bracketed, lineLayout, termsOf, turnsOf, useBeatSteps, type Piece as CalcPiece, type Spot } from "@/notes/worked-calc"

// as in the notes' layer figures: what goes in (x) is green, the learned weights purple (γ) and blue (β), and what
// comes out (y) pink. Layer norm's own work, the mean and spread and the normalized numbers they make, is teal,
// everywhere on the page
const INPUT = "oklch(0.74 0.15 150)"
const GAMMA = "oklch(0.7 0.17 300)"
const BETA = "oklch(0.7 0.14 240)"
const OUTPUT = "oklch(0.72 0.17 350)"
// where the two are compared, batch norm is orange beside layer norm's teal
const BATCH = "oklch(0.74 0.16 55)"
const LAYER = "oklch(0.78 0.12 190)"

const EASE = [0.16, 1, 0.3, 1] as const
const RISE = 8 // how far below its place a new value starts before it rises in
const FADE = { duration: 0.4, ease: EASE }

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
// the standard deviation, dividing by d as layer norm does
const spread = (xs: number[]) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}
// at most one decimal, with a true minus sign: 1, −0.5
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace("-", "−")

// three tokens, each a vector of 4 numbers, at very different scales. Each one's mean and spread come out whole, and
// its normalized numbers to one decimal, so every step's arithmetic can be shown exactly
// each row's name, x₁ to x₃: one token's vector each
const TOKENS = ["x₁", "x₂", "x₃"]
const X = [
  [9, 1, 15, 7], // mean 8, spread 5
  [30, 110, 170, 90], // mean 100, spread 50
  [0.8, 0.2, 0.2, 0.8], // mean 0.5, spread 0.3
]
const D = X[0].length
const MU = X.map(mean)
const SIGMA = X.map(spread)
const XHAT = X.map((row, k) => row.map((x) => (x - MU[k]) / SIGMA[k]))
// one learned scale and shift per feature, shared by every token
const G = [1.5, 2, 0.5, 1]
const B = [0, 0.5, 0, -1]
const Y = XHAT.map((row) => row.map((x, j) => G[j] * x + B[j]))
const SUB = ["₁", "₂", "₃", "₄"]

// a row's name, x₁ and so on, in the input's green, ending just left of the row at `x`, its middle at `y`
function XName({ x, y, k }: { x: number; y: number; k: number }) {
  return (
    <text x={x - LABEL_GAP} y={y} dy="0.35em" textAnchor="end" fill={INPUT} className="font-mono text-[12px]">
      x{SUB[k]}
    </text>
  )
}

// a cell, as the notes draw matrices: shaded by the size of its number against `scale`, with the number on it
const CELL_W = 40
const CELL_H = 26
const PITCH = CELL_W + 4 // from one column's left edge to the next's
const ROW = CELL_H + 6 // from one row's top edge to the next's
const CELL_TEXT = 11
const RING = 3 // how far an outline sits outside what it rings
const LABEL_GAP = 10 // between a row's name and its first cell

const NAME = "fill-muted-foreground font-mono text-[11px]"
const CAPTION = "fill-muted-foreground font-mono text-[12px]"

// its number as `text`, if not as fmt sets it
function Cell({ x, y, value, text, color, scale }: { x: number; y: number; value: number; text?: string; color: string; scale: number }) {
  const shade = Math.min(Math.abs(value) / scale, 1)
  return (
    <g>
      {/* solid underneath, and a little bigger, so it covers the dashed outline of the cell it fills in */}
      <rect x={x - 1} y={y - 1} width={CELL_W + 2} height={CELL_H + 2} rx={5} className="fill-card" />
      <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={4} fill={color} fillOpacity={0.08 + shade * 0.6} />
      <text
        x={x + CELL_W / 2}
        y={y + CELL_H / 2}
        dy="0.35em"
        textAnchor="middle"
        style={{ fontSize: CELL_TEXT }}
        className={cn("font-mono", shade > 0.7 ? "fill-background" : "fill-foreground")}
      >
        {text ?? fmt(value)}
      </text>
    </g>
  )
}

// a cell still to be worked out
function EmptyCell({ x, y }: { x: number; y: number }) {
  return <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={4} fill="none" strokeDasharray="3 4" className="stroke-foreground/15" />
}

// an outline round what the current step uses, gliding from place to place
function Ring({ x, y, w, h, color, shown }: { x: number; y: number; w: number; h: number; color: string; shown: boolean }) {
  return (
    <rect
      width={w + 2 * RING}
      height={h + 2 * RING}
      rx={6}
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      className="pointer-events-none"
      style={{
        transform: `translate(${x - RING}px, ${y - RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
      }}
    />
  )
}

const FORMULA = [
  `${texColor(OUTPUT, "y")} =`,
  `\\underbrace{${texColor(GAMMA, "\\gamma")}}_{${texNote("learned\nscale", GAMMA)}}`,
  `\\cdot`,
  `\\underbrace{\\frac{${texColor(INPUT, "x")} - ${texColor(LAYER, "\\mu")}}{\\sqrt{${texColor(LAYER, "\\sigma^2")} + \\epsilon}}}_{${texNote("centre on 0,\nspread of 1", LAYER)}}`,
  `+`,
  `\\underbrace{${texColor(BETA, "\\beta")}}_{${texNote("learned\nshift", BETA)}}`,
].join(" ")

export function LayerNormNote() {
  return (
    <>
      <Section>
        <Locator name="background-title">
          <H2>Background</H2>
        </Locator>
        <Locator name="background">
          <Bullets
            items={[
              "Layer norm rescales each token's vector to a mean of 0 and a spread of 1, using only that token's own numbers, then lets the network scale and shift the result.",
              <>
                Transformers like BERT and GPT use it between their blocks. For why networks normalize at all, see{" "}
                <NoteLink to="/notes/network-normalization">network normalization</NoteLink>.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="how-it-works-title">
          <H2>How layer norm works</H2>
        </Locator>
        <Locator name="the-equation-title">
          <H3>The equation</H3>
        </Locator>
        <Locator name="how-it-works">
          <Bullets items={["For each token, layer norm takes the d numbers of its vector:"]} />
        </Locator>
        <Locator name="formula">
          <Formula tex={FORMULA} animate />
        </Locator>
        <Locator name="components">
          <Components
            items={[
              <>
                <M>{texColor(INPUT, "x")}</M> = one token's vector, d numbers
              </>,
              <>
                <M>{texColor(LAYER, "\\mu")}</M> = the mean of those d numbers
              </>,
              <>
                <M>{texColor(LAYER, "\\sigma")}</M> = their spread, the standard deviation
              </>,
              <>
                <M>{"\\epsilon"}</M> = a tiny number (BERT uses <M>{"10^{-12}"}</M>), so a token whose numbers are all the
                same doesn't divide by 0
              </>,
              <>
                <M>{`${texColor(GAMMA, "\\gamma")}, ${texColor(BETA, "\\beta")}`}</M> = a learned scale and shift, one pair
                for each of the d numbers
              </>,
            ]}
          />
        </Locator>
        <Locator name="normalize-each-title">
          <H3>For each observation, centre around 0, with a spread of 1</H3>
        </Locator>
        <Locator name="normalize-rows">
          <NormalizeRows />
        </Locator>
        <Locator name="own-numbers">
          <Bullets
            items={[
              "Each token is normalized using only its own numbers: x₂'s are in the hundreds and x₃'s under 1, yet all three come out on the same scale.",
              <>
                The other tokens, and the other sentences in the batch, play no part. Batch norm, which averages the other
                way, does depend on them: see which way to average, below.
              </>,
            ]}
          />
        </Locator>
        <Locator name="scale-and-shift-title">
          <H3>The learned scale and shift</H3>
        </Locator>
        <Locator name="scale-and-shift">
          <Bullets
            items={[
              "Normalizing puts every number on the same scale, which isn't always what the next layer wants.",
              "So each of the d numbers gets its own scale γ and shift β, learned in training like any other weight. Every token uses the same γ and β.",
            ]}
          />
        </Locator>
        <Locator name="scale-shift">
          <ScaleShift />
        </Locator>
        <Locator name="parameter-count">
          <Bullets
            items={[
              <>
                A layer norm over d numbers has 2 × d parameters. BERT-base has d = 768, so each of its LayerNorms holds 2 ×
                768 = 1,536. It has 25 of them, one after the embeddings and two in each of its 12 encoder layers: see{" "}
                <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="which-way-title">
          <H2>Layer norm vs batch norm: which way to average</H2>
        </Locator>
        <Locator name="which-way">
          <Bullets
            items={[
              "Batch norm goes down a column: one feature, across every token in the batch. Layer norm goes across a row: one token, across its own features.",
            ]}
          />
        </Locator>
        <Locator name="norm-groups">
          <NormGroups />
        </Locator>
        <Locator name="same-after-mean">
          <Bullets
            items={[
              <>
                The figure below runs both on the same X:
                <SubBullets
                  items={[
                    <>
                      NOTE: the scale and shift parameters are still per column or feature, <M>{`${texColor(GAMMA, "\\gamma_j")}`}</M> and{" "}
                      <M>{`${texColor(BETA, "\\beta_j")}`}</M> for feature j, in both:{" "}
                      <M>{`${texColor(OUTPUT, "y")}_{i,j} = (${texColor(GAMMA, "\\gamma_j")} \\times \\hat{x}_{i,j}) + ${texColor(BETA, "\\beta_j")}`}</M>, with{" "}
                      <M>{"\\hat{x}_{i,j}"}</M> token i's feature j once normalized
                    </>,
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="average-direction">
          <AverageDirection />
        </Locator>
        <Locator name="column-breaks">
          <Bullets
            items={[
              <>
                For text (or other sequential data), going down the column breaks in two ways:
                <SubBullets
                  items={[
                    <>
                      Padding: short sentences are filled out with padding tokens to the longest one's length, and a column's
                      mean takes those in too.
                      <Locator name="padding-figure">
                        <PaddingFigure />
                      </Locator>
                    </>,
                    <>
                      One token at a time: a model generating text works by producing one new token per step. A full sequence is available during training, but at test time the model sees only the tokens it has generated so far.
                      <Locator name="one-token-figure">
                        <OneTokenFigure />
                      </Locator>
                      <SubBullets
                        items={[
                          "With no batch to lean on, batch norm falls back on averages it saved during training, so at test time it doesn't do quite what it trained on.",
                        ]}
                      />
                    </>,
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="on-its-own">
          <Bullets
            items={[
              "A row is always complete, so layer norm normalizes every token on its own, the same way in training and at test time. That's why transformers use it.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="faq-title">
          <H2>FAQ</H2>
        </Locator>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="why-the-name">
              <Accordion title="Why is it called layer norm?">
                <SubBullets
                  items={[
                    "It normalizes across all the numbers one layer hands on for a single input. Batch norm, which came first, normalizes each number across the inputs in a batch instead.",
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="token-then-feature">
              <Accordion title="Why are the mean and spread per token, but γ and β per feature?">
                <Locator name="per-token-per-feature">
                  <PerTokenPerFeature />
                </Locator>
                <SubBullets
                  items={[
                    <>
                      <M>{texColor(LAYER, "\\mu")}</M> and <M>{texColor(LAYER, "\\sigma")}</M> go across a row, one pair per
                      token. They're measured from the input, fresh every time, to fix a whole row being too big or too
                      small, like x₂'s or x₃'s.
                    </>,
                    <>
                      <M>{texColor(GAMMA, "\\gamma")}</M> and <M>{texColor(BETA, "\\beta")}</M> go down a column, one pair
                      per feature. They're learned and kept in the model, and only the features can own them: there are
                      always d of them, while the tokens change with every input.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="where-in-transformer">
              <Accordion title="Where does layer norm go in a transformer?">
                <Locator name="block-flow">
                  <BlockFlow />
                </Locator>
                <SubBullets
                  items={[
                    <>
                      BERT puts it after each attention and feed-forward block: the block's input is added to its output,
                      then the sum is normalized. These are the "add & LayerNorm" boxes in{" "}
                      <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
          </div>
        </Locator>
      </Section>
    </>
  )
}

// ---- normalizing each token: its mean, its variance, its spread, then each number minus the mean, divided by the
// spread. Each step's numbers fly down out of the grid into the sum under it, and the answer flies back up ----

const NR_W = 680
const NR_TOP = 44 // the first row's top edge
const NR_NAME_Y = NR_TOP - 14 // the names over the grids
const X_X = 72 // the inputs' left edge
const STAT_PITCH = 76 // between the mean's, variance's and spread's columns: room for their names
const MU_X = 266 // the mean's column
const VAR_X = MU_X + STAT_PITCH // the variance's
const SIG_X = VAR_X + STAT_PITCH // the spread's
const XH_X = 484 // the normalized grid's left edge
const NR_BOTTOM = NR_TOP + (TOKENS.length - 1) * ROW + CELL_H
const NR_CALC = NR_BOTTOM + 48 // the calculation's line under the grid, and a fraction's bar
const FRAC_DY = 11 // from a fraction's bar to the middle of its top row, and of its bottom one
const FRAC_PAD = 4 // how far its bar reaches past the wider of its rows
const NR_CAPTION = NR_CALC + FRAC_DY + 36
const NR_H = NR_CAPTION + 14
const NR_SLOT = 150 // the room for each of the four sums
const X_SCALE = Math.max(...X.flat())
const XH_SCALE = 1.5
const VAR = SIGMA.map((s) => s * s)
// the variance can be small, so it gets two decimals: 0.09
const fmt2 = (v: number) => String(Math.round(v * 100) / 100).replace("-", "−")
const nrRowY = (k: number) => NR_TOP + k * ROW
const colX = (left: number, j: number) => left + j * PITCH
// the middle of the cell whose left edge is at x, on row k
const spot = (x: number, k: number): Spot => ({ x: x + CELL_W / 2, y: nrRowY(k) + CELL_H / 2 })

// four stages for each token, each a step of its own
const STAGES = ["mean", "variance", "spread", "normalize"] as const
const STAGE_BEATS = [7, 6, 5, 7] // the mean's four numbers fly down one by one; the spread has only one
// the opening, each token's stages, then the finished figure
const NR_CLOCK = beatClock([OPENING, ...TOKENS.flatMap(() => STAGE_BEATS), OPENING])
const NR_FINISHED = 1 + TOKENS.length * STAGES.length
const stepOf = (k: number, stage: number) => 1 + k * STAGES.length + stage
// what step t shows: which token, and which of its stages
const nrStage = (t: number) => ({ k: Math.floor((t - 1) / STAGES.length), s: (t - 1) % STAGES.length })

function nrCaption(t: number) {
  if (t === 0) return "three tokens, each a vector of 4 numbers, at very different scales"
  if (t >= NR_FINISHED) return "every token now has mean 0 and spread 1, whatever its scale"
  const { k, s } = nrStage(t)
  return [
    `${TOKENS[k]}: the mean μ, its 4 numbers added up and divided by 4`,
    `${TOKENS[k]}: the variance σ², how far each number is from the mean, squared and averaged`,
    `${TOKENS[k]}: the spread σ, the square root of the variance`,
    `${TOKENS[k]}: each number minus the mean, divided by the spread`,
  ][s]
}

// a step's sums: one line, or fractions written as in the formula, the top over the bottom with a bar between them.
// To normalize, it's four fractions side by side, each with its answer beside it
// `lead` comes before the fraction and `after` between it and the = : y = (1.5 × [fraction]) + 0
type Fraction = { lead?: string | CalcPiece[]; top: CalcPiece[]; bottom: CalcPiece[]; after?: CalcPiece[]; answer: CalcPiece }
const fractionPieces = ({ lead, top, bottom, after }: Fraction) => [...(typeof lead === "string" ? [lead] : (lead ?? [])), ...top, ...bottom, ...(after ?? [])]
type NrCalc = { line: CalcPiece[] } | { fractions: Fraction[] }

function nrCalc(t: number): NrCalc | null {
  if (t === 0 || t >= NR_FINISHED) return null
  const { k, s } = nrStage(t)
  const x = (j: number, rank: number): CalcPiece => ({ text: fmt(X[k][j]), from: spot(colX(X_X, j), k), color: INPUT, rank })
  const mu = (rank: number): CalcPiece => ({ text: fmt(MU[k]), from: spot(MU_X, k), color: LAYER, rank })
  const terms = (each: (j: number) => CalcPiece[]) => X[k].flatMap((_, j) => [...(j ? [" + "] : []), ...each(j)])
  if (s === 0)
    // the numbers one after another, 9 + 1 + 15 + 7, over 4, then the mean they make
    return {
      fractions: [
        { lead: "μ = ", top: terms((j) => [x(j, j)]), bottom: [String(D)], answer: { text: fmt(MU[k]), to: spot(MU_X, k), color: LAYER } },
      ],
    }
  if (s === 1)
    // every number at once, then the mean, once for each of them
    return {
      fractions: [
        {
          lead: "σ² = ",
          top: terms((j) => ["(", x(j, 0), " − ", mu(1), ")²"]),
          bottom: [String(D)],
          answer: { text: fmt2(VAR[k]), to: spot(VAR_X, k), color: LAYER },
        },
      ],
    }
  if (s === 2)
    return {
      line: ["σ = √", { text: fmt2(VAR[k]), from: spot(VAR_X, k), color: LAYER }, " = ", { text: fmt(SIGMA[k]), to: spot(SIG_X, k), color: LAYER }],
    }
  // each number, then the mean, then the spread, into four fractions at once; each answer back to its own cell
  return {
    fractions: X[k].map((_, j) => ({
      top: [x(j, 0), " − ", mu(1)],
      bottom: [{ text: fmt(SIGMA[k]), from: spot(SIG_X, k), color: LAYER, rank: 2 }],
      answer: { text: fmt(XHAT[k][j]), to: spot(colX(XH_X, j), k), color: LAYER },
    })),
  }
}

// how many turns of numbers a step's sums take, so its answers know when to show
const nrTerms = (calc: NrCalc | null) =>
  !calc ? 1 : "line" in calc ? termsOf(calc.line) : termsOf([...calc.fractions[0].top, ...calc.fractions[0].bottom])

// a fraction centred on x, its bar at y: what leads up to it, the top over the bottom, what comes after it, then = and
// the answer. Its pieces share their turns, so the numbers set off in order from one row on to the next
function FractionCalc({ x, y, fraction }: { x: number; y: number; fraction: Fraction }) {
  const { top, bottom, after = [], answer } = fraction
  const lead = typeof fraction.lead === "string" ? [fraction.lead] : (fraction.lead ?? [])
  const turns = turnsOf(fractionPieces(fraction))
  const leadW = lineLayout(lead, 0, true).length
  const barW = Math.max(lineLayout(top, 0, true).length, lineLayout(bottom, 0, true).length) + 2 * FRAC_PAD
  const tail: CalcPiece[] = [...after, " = ", answer]
  const total = leadW + barW + lineLayout(tail, 0, true).length
  const left = x - total / 2
  const bar = left + leadW
  return (
    <g>
      {lead.length > 0 && <Calc x={left} y={y} pieces={lead} turns={turns} start />}
      <Calc x={bar + barW / 2} y={y - FRAC_DY} pieces={top} turns={turns} />
      <motion.line
        x1={bar}
        x2={bar + barW}
        y1={y}
        y2={y}
        className="stroke-foreground"
        strokeWidth={1}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={FADE}
      />
      <Calc x={bar + barW / 2} y={y + FRAC_DY} pieces={bottom} turns={turns} />
      <Calc x={bar + barW} y={y} pieces={tail} turns={turns} start />
    </g>
  )
}

function NrCalcs({ calc }: { calc: NrCalc }) {
  if ("line" in calc) return <Calc x={NR_W / 2} y={NR_CALC} pieces={calc.line} />
  return calc.fractions.map((fraction, j) => (
    <FractionCalc key={j} x={NR_W / 2 + (j - (calc.fractions.length - 1) / 2) * NR_SLOT} y={NR_CALC} fraction={fraction} />
  ))
}

function NormalizeRows() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick: t, live, controls } = useBeatSteps(ref, NR_CLOCK)
  const working = live && t >= 1 && t < NR_FINISHED
  const { k, s } = nrStage(working ? t : 1)
  const calc = nrCalc(t)
  // a worked-out cell shows once its step is reached, landing as its answer flies back while that step plays
  const lands = (row: number, stage: number) => ({ landing: live && t === stepOf(row, stage), terms: nrTerms(calc) })
  const done = (row: number, stage: number) => t >= stepOf(row, stage)
  const centre = (left: number, n: number) => left + (n * PITCH - (PITCH - CELL_W)) / 2
  const gridW = D * PITCH - (PITCH - CELL_W)
  // which of the token's numbers the step reads or writes
  const uses = {
    x: s !== 2,
    mu: s !== 2,
    var: s === 1 || s === 2,
    sig: s >= 2,
    xh: s === 3,
  }

  return (
    <Figure caption="Each token is normalized on its own: whatever the scale of its numbers, they come out centred on 0 with a spread of 1.">
      <svg ref={ref} viewBox={`0 0 ${NR_W} ${NR_H}`} className="w-full select-none">
        <text x={centre(X_X, D)} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          inputs <tspan fill={INPUT}>x</tspan>
        </text>
        <text x={MU_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          mean <tspan fill={LAYER}>μ</tspan>
        </text>
        <text x={VAR_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          variance <tspan fill={LAYER}>σ²</tspan>
        </text>
        <text x={SIG_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          spread <tspan fill={LAYER}>σ</tspan>
        </text>
        <text x={centre(XH_X, D)} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          <tspan fill={LAYER}>normalized</tspan>
        </text>

        {TOKENS.map((_, row) => (
          <g key={row}>
            <XName x={X_X} y={nrRowY(row) + CELL_H / 2} k={row} />
            {X[row].map((x, j) => (
              <Cell key={j} x={colX(X_X, j)} y={nrRowY(row)} value={x} color={INPUT} scale={X_SCALE} />
            ))}
            <EmptyCell x={MU_X} y={nrRowY(row)} />
            <EmptyCell x={VAR_X} y={nrRowY(row)} />
            <EmptyCell x={SIG_X} y={nrRowY(row)} />
            {X[row].map((_, j) => (
              <EmptyCell key={j} x={colX(XH_X, j)} y={nrRowY(row)} />
            ))}

            {done(row, 0) && (
              <Landing {...lands(row, 0)}>
                <Cell x={MU_X} y={nrRowY(row)} value={MU[row]} color={LAYER} scale={Infinity} />
              </Landing>
            )}
            {done(row, 1) && (
              <Landing {...lands(row, 1)}>
                <Cell x={VAR_X} y={nrRowY(row)} value={VAR[row]} text={fmt2(VAR[row])} color={LAYER} scale={Infinity} />
              </Landing>
            )}
            {done(row, 2) && (
              <Landing {...lands(row, 2)}>
                <Cell x={SIG_X} y={nrRowY(row)} value={SIGMA[row]} color={LAYER} scale={Infinity} />
              </Landing>
            )}
            {done(row, 3) && (
              <Landing {...lands(row, 3)}>
                {XHAT[row].map((v, j) => (
                  <Cell key={j} x={colX(XH_X, j)} y={nrRowY(row)} value={v} color={LAYER} scale={XH_SCALE} />
                ))}
              </Landing>
            )}
          </g>
        ))}

        {/* the token being worked on: what the current step reads and writes */}
        <Ring x={X_X} y={nrRowY(k)} w={gridW} h={CELL_H} color={INPUT} shown={working && uses.x} />
        <Ring x={MU_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={LAYER} shown={working && uses.mu} />
        <Ring x={VAR_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={LAYER} shown={working && uses.var} />
        <Ring x={SIG_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={LAYER} shown={working && uses.sig} />
        <Ring x={XH_X} y={nrRowY(k)} w={gridW} h={CELL_H} color={LAYER} shown={working && uses.xh} />

        {/* over the grid, so what's picked up out of it covers where it was */}
        {working && calc && (
          <g key={`calc-${t}`}>
            <NrCalcs calc={calc} />
          </g>
        )}

        <text x={NR_W / 2} y={NR_CAPTION} textAnchor="middle" className={CAPTION}>
          {nrCaption(t)}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- which numbers share a mean, at a glance: the same tokens and features as the rest of the note, a plain cell for
// each number. Batch norm lights one feature's column at a time, layer norm one token's row ----

const NG_W = 600
const NG_GRID_W = D * PITCH - (PITCH - CELL_W)
const NG_GRID_H = (TOKENS.length - 1) * ROW + CELL_H
const NG_DIVIDER = NG_W / 2 // the line between the two panels
const NG_LEFT = [NG_DIVIDER / 2 - NG_GRID_W / 2, NG_DIVIDER + NG_DIVIDER / 2 - NG_GRID_W / 2] // each panel's grid
const NG_TITLE_Y = 20
const NG_FEATURES_Y = 42 // "features", over the column numbers
const NG_COL_Y = 58 // each column's number
const NG_TOP = 68 // the grid's top edge
const NG_H = NG_TOP + NG_GRID_H + 12
// both sweep at once, batch norm through the 4 columns and layer norm through the 3 rows, so they line up again after 12
const NG_STEPS = D * TOKENS.length
const NG_CLOCK = beatClock(Array.from({ length: NG_STEPS }, () => 2))

// a token's number, drawn without it, lit in its group's colour when it shares a mean with the lit group
function NgCell({ x, y, color }: { x: number; y: number; color: string | null }) {
  const fade = { transition: "fill 300ms, fill-opacity 300ms" }
  return <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={4} fill={color ?? "var(--muted-foreground)"} fillOpacity={color ? 0.5 : 0.18} style={fade} />
}

function NormGroups() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick: t, controls } = useBeatSteps(ref, NG_CLOCK)
  const pj = t % D // batch norm's lit column
  const pk = t % TOKENS.length // layer norm's lit row
  const panels = [
    { name: "batch norm", color: BATCH, lit: (_k: number, j: number) => j === pj, group: { x: colX(NG_LEFT[0], pj), y: NG_TOP, w: CELL_W, h: NG_GRID_H } },
    { name: "layer norm", color: LAYER, lit: (k: number) => k === pk, group: { x: NG_LEFT[1], y: NG_TOP + pk * ROW, w: NG_GRID_W, h: CELL_H } },
  ]

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${NG_W} ${NG_H}`} className="w-full select-none">
        <line x1={NG_DIVIDER} x2={NG_DIVIDER} y1={4} y2={NG_TOP + NG_GRID_H} className="stroke-muted-foreground/40" strokeWidth={1} />
        {panels.map(({ name, color, lit, group }, i) => {
          const left = NG_LEFT[i]
          return (
            <g key={name}>
              <text x={left + NG_GRID_W / 2} y={NG_TITLE_Y} textAnchor="middle" fill={color} className="font-mono text-[12px]">
                {name}
              </text>
              <text x={left + NG_GRID_W / 2} y={NG_FEATURES_Y} textAnchor="middle" className={NAME}>
                features
              </text>
              {X[0].map((_, j) => (
                <text key={j} x={colX(left, j) + CELL_W / 2} y={NG_COL_Y} textAnchor="middle" className={NAME}>
                  {j + 1}
                </text>
              ))}
              {TOKENS.map((_, k) => (
                <g key={k}>
                  <XName x={left} y={NG_TOP + k * ROW + CELL_H / 2} k={k} />
                  {X[k].map((_, j) => (
                    <NgCell key={j} x={colX(left, j)} y={NG_TOP + k * ROW} color={lit(k, j) ? color : null} />
                  ))}
                </g>
              ))}
              {/* the group that shares a mean */}
              <Ring {...group} color={color} shown />
            </g>
          )
        })}

      </svg>
      {controls}
    </Figure>
  )
}

// ---- which way to average: batch norm takes each feature's mean down its column, layer norm each token's across its
// row ----

const AD_GRID_W = D * PITCH - (PITCH - CELL_W)
const adSpot = (x: number, y: number): Spot => ({ x: x + CELL_W / 2, y: y + CELL_H / 2 })

// each feature's mean down the column, as batch norm takes it: 13.27, 37.07, 61.73, 32.6. Batch norm's means get two
// decimals, so none is rounded off by much
const COL_MU = X[0].map((_, j) => mean(X.map((row) => row[j])))
const sumOf = (pieces: CalcPiece[]) => pieces.flatMap((p, i) => [...(i ? [" + "] : []), p])
const Q = "fill-foreground font-mono text-[12px]" // a token's name

// a worked-out mean that isn't flown in, rising into place a moment after the one before it
function Appear({ order = 0, children }: { order?: number; children: ReactNode }) {
  return (
    <motion.g initial={{ opacity: 0, y: RISE }} animate={{ opacity: 1, y: 0 }} transition={{ ...FADE, delay: order * 0.15 }}>
      {children}
    </motion.g>
  )
}

// a mean, a variance and a spread each way: batch norm's three in rows under the grid, layer norm's three in columns
// to its right
const AV_W = 670 // wide enough for layer norm's outputs right of its results
const AV_X = 130 // the grid's left edge: the grid, its labels and the results, centred
const AV_G_Y = 30 // the learned scale γ's row, a cell over each feature's column
const AV_B_Y = AV_G_Y + ROW // and the shift β's
const AV_TOP = AV_B_Y + CELL_H + 44 // the grid's first row, with room over it for layer norm's names
const AV_LN_X = AV_X + AD_GRID_W + 24 // layer norm's first column of results
const AV_STATS = ["μ", "σ²", "σ"]
const avRowY = (k: number) => AV_TOP + k * ROW
const AV_BN_TOP = avRowY(TOKENS.length - 1) + CELL_H + 16 // batch norm's first row of results
const avBnY = (s: number) => AV_BN_TOP + s * ROW // batch norm's result s: 0 the mean, 1 the variance, 2 the spread
const avLnX = (s: number) => AV_LN_X + s * PITCH // and layer norm's
const AV_GROUP_GAP = 44 // from the grid to the "batch norm" name, left of its results' names
// the outputs, each beyond its method's results: batch norm's under its rows of results, and layer
// norm's right of its columns, level with the input's rows
const AV_YB_TOP = avBnY(2) + CELL_H + 44
const AV_YL_X = avLnX(2) + CELL_W + 24
const AV_CALC = AV_YB_TOP + (TOKENS.length - 1) * ROW + CELL_H + 44 // the fraction's bar, or the line of the square root
const AV_CAPTION = AV_CALC + FRAC_DY + 36
const AV_H = AV_CAPTION + 14
// a variance or spread at a sensible precision: 5897, 51.6, 0.09
const fmtS = (v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : Math.abs(v) >= 10 ? fmt(v) : fmt2(v))
// each feature's variance and spread down its column
const COL_VAR = COL_MU.map((m, j) => mean(X.map((row) => (row[j] - m) ** 2)))
const COL_SIG = COL_VAR.map(Math.sqrt)
// a result as shown: batch norm's means to two decimals, the rest as fmtS sets them
const BN_STATS = COL_MU.map((m, j) => [fmt2(m), fmtS(COL_VAR[j]), fmtS(COL_SIG[j])])
const LN_STATS = MU.map((m, k) => [fmt(m), fmtS(VAR[k]), fmtS(SIGMA[k])])
const BN_VALUES = COL_MU.map((m, j) => [m, COL_VAR[j], COL_SIG[j]])
const LN_VALUES = MU.map((m, k) => [m, VAR[k], SIGMA[k]])
// each method's outputs: every number minus its mean, over its spread, then scaled by γ and shifted by β of its feature
const BN_Y = X.map((row) => row.map((x, j) => G[j] * ((x - COL_MU[j]) / COL_SIG[j]) + B[j]))
const LN_Y = X.map((row, k) => row.map((x, j) => G[j] * ((x - MU[k]) / SIGMA[k]) + B[j]))
const AV_Y_SCALE = Math.max(...[...BN_Y, ...LN_Y].flat().map(Math.abs))

// the opening; batch norm's mean, variance and spread for the first column, then every column's; the same for layer
// norm along the first row, then every row's; then γ and β, which both share; then one number taken all the way
// through each method, and every other number's output; the end
const AV_CLOCK = beatClock([OPENING, CALCULATING, CALCULATING, 5, 4, CALCULATING, CALCULATING, 5, 4, 5, 7, 4, 7, 4, OPENING])
const BN_FIRST = 1 // the step working out the first column's mean; its variance and spread follow
const BN_REST = 4
const LN_FIRST = 5
const LN_REST = 8
const SCALE_SHIFT = 9 // the step on γ and β, the same for both
const BN_APPLY = 10 // the step taking x₁'s first number through batch norm, then the step with all the rest
const LN_APPLY = 12 // and through layer norm
const AV_CAPTIONS = [
  "the same grid: one row per token, one column per feature",
  "batch norm: a feature's mean, down its column, across the tokens",
  "its variance: how far each number is from the mean, squared and averaged",
  "its spread: the square root of the variance",
  "a mean and spread for each feature, each mixing all three tokens",
  "layer norm: a token's mean, across its row, over its own features",
  "its variance: the same sum, along the row",
  "its spread: the square root of the variance",
  "a mean and spread for each token, from its own numbers only",
  "then both scale by γ and shift by β: one pair per feature, down the columns",
  "batch norm: x₁'s 9, minus its column's mean, over its spread, then γ and β",
  "every number the same way, with its own column's μ and σ",
  "layer norm: the same 9, but with its own row's mean and spread",
  "every number the same way, with its own row's μ and σ",
  "batch norm: x₂ stays high, x₁ and x₃ low. layer norm: all on one scale",
]

// a step's calculation: a fraction for a mean or variance, or a line for a spread
function avCalc(t: number): { fraction: Fraction } | { line: CalcPiece[] } | null {
  if (t === BN_APPLY || t === LN_APPLY) return { fraction: avApply(t === BN_APPLY) }
  const batch = t >= BN_FIRST && t < BN_REST
  const layer = t >= LN_FIRST && t < LN_REST
  if (!batch && !layer) return null
  const s = t - (batch ? BN_FIRST : LN_FIRST) // 0 the mean, 1 the variance, 2 the spread
  // the numbers along the first column, or the first row, and where each sits
  const cells = batch ? X.map((row, k) => ({ x: row[0], at: adSpot(AV_X, avRowY(k)) })) : X[0].map((x, j) => ({ x, at: adSpot(colX(AV_X, j), AV_TOP) }))
  const stats = batch ? BN_STATS[0] : LN_STATS[0]
  const color = batch ? BATCH : LAYER
  const statAt = (i: number) => (batch ? adSpot(AV_X, avBnY(i)) : adSpot(avLnX(i), AV_TOP))
  const answer = { text: stats[s], to: statAt(s), color }
  if (s === 0)
    return {
      fraction: {
        lead: "μ = ",
        top: sumOf(cells.map(({ x, at }, i) => ({ text: fmt(x), from: at, color: INPUT, rank: i }))),
        bottom: [String(cells.length)],
        answer,
      },
    }
  if (s === 1)
    // every number at once, then the mean, once for each of them
    return {
      fraction: {
        lead: "σ² = ",
        top: cells.flatMap(({ x, at }, i): CalcPiece[] => [
          ...(i ? [" + "] : []),
          "(",
          { text: fmt(x), from: at, color: INPUT, rank: 0 },
          " − ",
          { text: stats[0], from: statAt(0), color, rank: 1 },
          ")²",
        ]),
        bottom: [String(cells.length)],
        answer,
      },
    }
  return { line: ["σ = √", { text: stats[1], from: statAt(1), color }, " = ", answer] }
}

// x₁'s first number through either method, each number flying in as it's read: y = (γ × (x − μ) / σ) + β
function avApply(batch: boolean): Fraction {
  const color = batch ? BATCH : LAYER
  const stats = batch ? BN_STATS[0] : LN_STATS[0]
  const statAt = (i: number) => (batch ? adSpot(AV_X, avBnY(i)) : adSpot(avLnX(i), AV_TOP))
  const y = batch ? BN_Y[0][0] : LN_Y[0][0]
  return {
    lead: ["y = (", { text: fmt(G[0]), from: adSpot(AV_X, AV_G_Y), color: GAMMA, rank: 0 }, " × "],
    top: [{ text: fmt(X[0][0]), from: adSpot(AV_X, AV_TOP), color: INPUT, rank: 1 }, " − ", { text: stats[0], from: statAt(0), color, rank: 2 }],
    bottom: [{ text: stats[2], from: statAt(2), color, rank: 3 }],
    after: [") + ", ...bracketed(B[0], { text: fmt(B[0]), from: adSpot(AV_X, AV_B_Y), color: BETA, rank: 4 })],
    answer: { text: fmt2(y), to: batch ? adSpot(AV_X, AV_YB_TOP) : adSpot(AV_YL_X, AV_TOP), color: OUTPUT },
  }
}

function AverageDirection() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick: t, live, controls } = useBeatSteps(ref, AV_CLOCK)
  const rows = TOKENS.length
  const calc = live ? avCalc(t) : null
  const now = (step: number) => live && t === step
  const gridH = avRowY(rows - 1) + CELL_H - AV_TOP
  const bnBlockH = avBnY(2) + CELL_H - AV_BN_TOP
  const lnBlockW = avLnX(2) + CELL_W - AV_LN_X
  // the first column's or row's result s lands on its own step; the others' rise in together, a little apart
  // `count` is how many numbers go into the mean: its answer lands once they've all flown down
  const result = (first: number, rest: number, count: number, line: number, s: number, place: { x: number; y: number }, value: number, text: string, color: string) => {
    const at = line === 0 ? first + s : rest
    if (t < at) return null
    const cell = <Cell x={place.x} y={place.y} value={value} text={text} color={color} scale={Infinity} />
    return line === 0 ? (
      <Landing key={`${line}-${s}`} landing={now(at)} terms={s === 0 ? count : s === 1 ? 2 : 1}>
        {cell}
      </Landing>
    ) : (
      <Appear key={`${line}-${s}`} order={now(rest) ? (line - 1) * 3 + s : 0}>
        {cell}
      </Appear>
    )
  }

  return (
    <Figure caption="Batch norm and layer norm work out a mean and spread from the same grid in different directions, then scale and shift each feature the same way, and come out with different outputs.">
      <svg ref={ref} viewBox={`0 0 ${AV_W} ${AV_H}`} className="w-full select-none">
        <text x={AV_X + AD_GRID_W / 2} y={AV_TOP - 14} textAnchor="middle" className={NAME}>
          original <tspan fill={INPUT}>X</tspan>
        </text>
        {/* the learned scale and shift, a pair for each feature, over its column */}
        <text x={AV_X - LABEL_GAP} y={AV_G_Y + CELL_H / 2} dy="0.35em" textAnchor="end" className={NAME}>
          scale <tspan fill={GAMMA}>γ</tspan>
        </text>
        <text x={AV_X - LABEL_GAP} y={AV_B_Y + CELL_H / 2} dy="0.35em" textAnchor="end" className={NAME}>
          shift <tspan fill={BETA}>β</tspan>
        </text>
        {G.map((g, j) => (
          <Cell key={j} x={colX(AV_X, j)} y={AV_G_Y} value={g} color={GAMMA} scale={2} />
        ))}
        {B.map((b, j) => (
          <Cell key={j} x={colX(AV_X, j)} y={AV_B_Y} value={b} color={BETA} scale={2} />
        ))}
        {/* layer norm's results: their names over their columns, and "layer norm" over those */}
        <text x={(AV_LN_X + avLnX(2) + CELL_W) / 2} y={AV_TOP - 28} textAnchor="middle" fill={LAYER} className="font-mono text-[11px]">
          layer norm
        </text>
        {AV_STATS.map((name, s) => (
          <text key={s} x={avLnX(s) + CELL_W / 2} y={AV_TOP - 12} textAnchor="middle" fill={LAYER} className="font-mono text-[11px]">
            {name}
          </text>
        ))}
        {/* batch norm's: their names left of their rows, and "batch norm" left of those */}
        <text x={AV_X - AV_GROUP_GAP} y={avBnY(1) + CELL_H / 2} dy="0.35em" textAnchor="end" fill={BATCH} className="font-mono text-[11px]">
          batch norm
        </text>
        {AV_STATS.map((name, s) => (
          <text key={s} x={AV_X - LABEL_GAP} y={avBnY(s) + CELL_H / 2} dy="0.35em" textAnchor="end" fill={BATCH} className="font-mono text-[11px]">
            {name}
          </text>
        ))}

        {TOKENS.map((_, k) => (
          <g key={k}>
            <XName x={AV_X} y={avRowY(k) + CELL_H / 2} k={k} />
            {X[k].map((x, j) => (
              <Cell key={j} x={colX(AV_X, j)} y={avRowY(k)} value={x} color={INPUT} scale={X_SCALE} />
            ))}
            {AV_STATS.map((_, s) => (
              <EmptyCell key={s} x={avLnX(s)} y={avRowY(k)} />
            ))}
          </g>
        ))}
        {COL_MU.map((_, j) =>
          AV_STATS.map((_, s) => <EmptyCell key={`${j}-${s}`} x={colX(AV_X, j)} y={avBnY(s)} />),
        )}

        {/* batch norm's results under their columns, layer norm's beside their rows */}
        {COL_MU.map((_, j) =>
          AV_STATS.map((_, s) => result(BN_FIRST, BN_REST, rows, j, s, { x: colX(AV_X, j), y: avBnY(s) }, BN_VALUES[j][s], BN_STATS[j][s], BATCH)),
        )}
        {MU.map((_, k) =>
          AV_STATS.map((_, s) => result(LN_FIRST, LN_REST, D, k, s, { x: avLnX(s), y: avRowY(k) }, LN_VALUES[k][s], LN_STATS[k][s], LAYER)),
        )}

        {/* each method's outputs: x₁'s first number taken all the way through, then the rest */}
        {[
          { x: AV_X, top: AV_YB_TOP, name: "batch normalized", color: BATCH, ys: BN_Y, apply: BN_APPLY, names: true },
          { x: AV_YL_X, top: AV_TOP, name: "layer normalized", color: LAYER, ys: LN_Y, apply: LN_APPLY, names: false },
        ].map(({ x, top, name, color, ys, apply, names }) => (
          <g key={name}>
            <text x={x + AD_GRID_W / 2} y={top - 14} textAnchor="middle" fill={color} className="font-mono text-[11px]">
              {name} <tspan fill={OUTPUT}>X</tspan>
            </text>
            {ys.map((row, k) => (
              <g key={k}>
                {names && <XName x={x} y={top + k * ROW + CELL_H / 2} k={k} />}
                {row.map((v, j) => {
                  const first = k === 0 && j === 0
                  const at = first ? apply : apply + 1
                  const cell = <Cell x={colX(x, j)} y={top + k * ROW} value={v} text={fmt2(v)} color={OUTPUT} scale={AV_Y_SCALE} />
                  return (
                    <g key={j}>
                      <EmptyCell x={colX(x, j)} y={top + k * ROW} />
                      {t >= at &&
                        (first ? (
                          <Landing landing={now(at)} terms={5}>
                            {cell}
                          </Landing>
                        ) : (
                          <Appear order={now(at) ? k * D + j - 1 : 0}>{cell}</Appear>
                        ))}
                    </g>
                  )
                })}
              </g>
            ))}
          </g>
        ))}

        {/* the column or row being worked through, then every result */}
        <Ring x={AV_X} y={AV_TOP} w={CELL_W} h={gridH} color={BATCH} shown={live && t >= BN_FIRST && t < BN_REST} />
        <Ring x={AV_X} y={AV_BN_TOP} w={AD_GRID_W} h={bnBlockH} color={BATCH} shown={now(BN_REST)} />
        <Ring x={AV_X} y={AV_TOP} w={AD_GRID_W} h={CELL_H} color={LAYER} shown={live && t >= LN_FIRST && t < LN_REST} />
        <Ring x={AV_LN_X} y={AV_TOP} w={lnBlockW} h={gridH} color={LAYER} shown={now(LN_REST)} />
        <Ring x={AV_X} y={AV_G_Y} w={AD_GRID_W} h={CELL_H} color={GAMMA} shown={now(SCALE_SHIFT)} />
        <Ring x={AV_X} y={AV_B_Y} w={AD_GRID_W} h={CELL_H} color={BETA} shown={now(SCALE_SHIFT)} />
        <Ring x={AV_X} y={AV_YB_TOP} w={AD_GRID_W} h={gridH} color={OUTPUT} shown={now(BN_APPLY + 1)} />
        <Ring x={AV_YL_X} y={AV_TOP} w={AD_GRID_W} h={gridH} color={OUTPUT} shown={now(LN_APPLY + 1)} />

        {calc && (
          <g key={`calc-${t}`}>
            {"fraction" in calc ? (
              <FractionCalc x={AV_W / 2} y={AV_CALC} fraction={calc.fraction} />
            ) : (
              <Calc x={AV_W / 2} y={AV_CALC} pieces={calc.line} />
            )}
          </g>
        )}

        <text x={AV_W / 2} y={AV_CAPTION} textAnchor="middle" className={CAPTION}>
          {AV_CAPTIONS[t]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- three small pictures of where batch norm's column breaks on text. No numbers: a cell's shade stands for its
// number, green for a token's, orange for a column's mean ----

const CB_W = 340
const CB_CELL_W = 34
const CB_CELL_H = 22
const CB_PITCH = CB_CELL_W + 4 // from one column's left edge to the next's
const CB_ROW = CB_CELL_H + 6 // from one row's top edge to the next's
const CB_X = 100 // the grid's left edge; the rows' names end just left of it
const CB_TOP = 10 // the first row's top edge, with room above for a ring
const CB_CAPTION_GAP = 28 // from the figure's last row to its caption's line
const CB_STEP = 1.6 // seconds a step shows
const cbX = (j: number) => CB_X + j * CB_PITCH
const cbY = (k: number) => CB_TOP + k * CB_ROW

// a number drawn as a shade of its colour, outlined in `outline` when it is a group of its own
function Shade({ x, y, shade, color, outline }: { x: number; y: number; shade: number; color: string; outline?: string }) {
  return (
    <rect
      x={x}
      y={y}
      width={CB_CELL_W}
      height={CB_CELL_H}
      rx={4}
      fill={color}
      fillOpacity={0.12 + shade * 0.6}
      stroke={outline ?? "none"}
      strokeWidth={1.5}
      style={{ transition: "fill 300ms, fill-opacity 300ms" }}
    />
  )
}

function RowName({ y, children }: { y: number; children: ReactNode }) {
  return (
    <text x={CB_X - LABEL_GAP} y={y + CB_CELL_H / 2} dy="0.35em" textAnchor="end" className={NAME}>
      {children}
    </text>
  )
}

function CbCaption({ y, children }: { y: number; children: ReactNode }) {
  return (
    <text x={CB_W / 2} y={y} textAnchor="middle" className={CAPTION}>
      {children}
    </text>
  )
}

// a small played figure, kept narrow under its bullet, its caption under `bottom`. `t` runs 0 to `count`, holding on
// the finished picture
function SmallFigure({ count, bottom, width = CB_W, children }: { count: number; bottom: number; width?: number; children: (t: number) => ReactNode }) {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, count, CB_STEP, { showStep: false })
  const t = reduce ? count : Math.min(shown, count)
  return (
    <div className={width > CB_W ? "max-w-xl" : "max-w-md"}>
      <Figure>
        <svg ref={ref} viewBox={`0 0 ${width} ${bottom + CB_CAPTION_GAP + 8}`} className="w-full select-none">
          {children(t)}
        </svg>
        {controls}
      </Figure>
    </div>
  )
}

// padding: three sentences of 5, 3 and 2 tokens, filled out with pads to 5, and the last column's mean taking 2 pads in
const PAD_LENGTHS = [5, 3, 2]
const PAD_COLS = Math.max(...PAD_LENGTHS)
const PAD_SHADES = [
  [0.5, 0.2, 0.7, 0.35, 0.6],
  [0.3, 0.65, 0.15],
  [0.7, 0.4],
]
const PAD_COL = PAD_COLS - 1 // the column whose mean the figure rings
const PAD_BOTTOM = cbY(PAD_LENGTHS.length - 1) + CB_CELL_H
const PAD_CAPTIONS = ["three sentences, three lengths", "padding fills them out to the longest", "a column's mean takes in the pads too"]

function PaddingFigure() {
  return (
    <SmallFigure count={PAD_CAPTIONS.length - 1} bottom={PAD_BOTTOM}>
      {(t) => (
        <>
          {PAD_LENGTHS.map((n, k) => (
            <g key={k}>
              <RowName y={cbY(k)}>sentence {k + 1}</RowName>
              {Array.from({ length: PAD_COLS }, (_, j) => {
                const lit = t === 2 && j === PAD_COL
                if (j < n) return <Shade key={j} x={cbX(j)} y={cbY(k)} shade={PAD_SHADES[k][j]} color={lit ? BATCH : INPUT} />
                return (
                  <motion.g key={j} initial={false} animate={{ opacity: t >= 1 ? 1 : 0, y: t >= 1 ? 0 : RISE }} transition={FADE}>
                    <rect
                      x={cbX(j)}
                      y={cbY(k)}
                      width={CB_CELL_W}
                      height={CB_CELL_H}
                      rx={4}
                      fill={lit ? BATCH : "none"}
                      fillOpacity={0.12}
                      strokeDasharray="3 3"
                      stroke={lit ? BATCH : "var(--muted-foreground)"}
                      style={{ transition: "fill 300ms, stroke 300ms" }}
                    />
                    <text x={cbX(j) + CB_CELL_W / 2} y={cbY(k) + CB_CELL_H / 2} dy="0.35em" textAnchor="middle" className={NAME}>
                      pad
                    </text>
                  </motion.g>
                )
              })}
            </g>
          ))}
          <Ring x={cbX(PAD_COL)} y={CB_TOP} w={CB_CELL_W} h={PAD_BOTTOM - CB_TOP} color={BATCH} shown={t === 2} />
          <CbCaption y={PAD_BOTTOM + CB_CAPTION_GAP}>{PAD_CAPTIONS[t]}</CbCaption>
        </>
      )}
    </SmallFigure>
  )
}

// one token at a time: in training the whole sequence goes in at once, so each column holds every token. At test time
// the model writes one token per step, so it has only that token's row, and each column's mean is that number
const OT_W = 500
const OT_DIVIDER = OT_W / 2 // the line between the two panels
const OT_LEFT = [70, OT_DIVIDER + 90] // each panel's grid; the rows' names end just left of it
const OT_TITLE_Y = 14
const OT_TOP = 30 // the first row's top edge
const OT_ROWS = 4 // the rows of the training sequence
const OT_SHADES = [
  [0.2, 0.7, 0.4, 0.1],
  [0.45, 0.2, 0.6, 0.3],
  [0.8, 0.35, 0.1, 0.55],
  [0.1, 0.9, 0.75, 0.4],
]
const otX = (panel: number, j: number) => OT_LEFT[panel] + j * CB_PITCH
const otY = (k: number) => OT_TOP + k * CB_ROW
const OT_GRID_W = D * CB_PITCH - (CB_PITCH - CB_CELL_W)
const OT_GRID_H = (OT_ROWS - 1) * CB_ROW + CB_CELL_H
const OT_BOTTOM = OT_TOP + OT_GRID_H
// step 0 rings training's whole sequence, steps 1 to 4 each of its columns, and steps 5 to 8 are test time, writing
// one token each
const OT_TEST = 1 + D // the first test-time step
const OT_STEPS = OT_TEST + OT_ROWS - 1
const OT_EDGE = 1.5 // how far a test-time column's outline sits outside its cells: close, so neighbours don't touch

function OneTokenFigure() {
  return (
    <SmallFigure count={OT_STEPS} bottom={OT_BOTTOM} width={OT_W}>
      {(t) => {
        const training = t < OT_TEST
        const col = t - 1 // training's ringed column, from step 1
        const k = t - OT_TEST // the token test time is writing
        return (
          <>
            <line x1={OT_DIVIDER} x2={OT_DIVIDER} y1={4} y2={OT_BOTTOM} className="stroke-muted-foreground/40" strokeWidth={1} />
            <text x={OT_LEFT[0] + OT_GRID_W / 2} y={OT_TITLE_Y} textAnchor="middle" className={training ? Q : NAME}>
              training
            </text>
            <text x={OT_LEFT[1] + OT_GRID_W / 2} y={OT_TITLE_Y} textAnchor="middle" className={training ? NAME : Q}>
              {training ? "test time" : `test time, step ${k + 1}`}
            </text>

            {/* training: the whole sequence, then each column of it */}
            {OT_SHADES.map((_, r) => (
              <g key={r}>
                <XName x={OT_LEFT[0]} y={otY(r) + CB_CELL_H / 2} k={r} />
                {OT_SHADES[r].map((s, j) => (
                  <Shade key={j} x={otX(0, j)} y={otY(r)} shade={s} color={INPUT} />
                ))}
              </g>
            ))}
            {/* the whole sequence in a plain grey ring, then each column in batch norm's orange */}
            <g className="text-muted-foreground">
              <Ring
                x={otX(0, Math.max(col, 0))}
                y={OT_TOP}
                w={col < 0 ? OT_GRID_W : CB_CELL_W}
                h={OT_GRID_H}
                color={col < 0 ? "currentColor" : BATCH}
                shown={training}
              />
            </g>

            {/* test time: the rows written in earlier steps, then this step's own row */}
            {!training &&
              OT_SHADES.slice(0, k).map((row, r) => (
                <g key={r}>
                  <XName x={OT_LEFT[1]} y={otY(r) + CB_CELL_H / 2} k={r} />
                  {row.map((s, j) => (
                    <Shade key={j} x={otX(1, j)} y={otY(r)} shade={s} color={INPUT} />
                  ))}
                </g>
              ))}
            {!training && (
              <motion.g key={k} initial={{ opacity: 0, y: RISE }} animate={{ opacity: 1, y: 0 }} transition={FADE}>
                <XName x={OT_LEFT[1]} y={otY(k) + CB_CELL_H / 2} k={k} />
                {OT_SHADES[k].map((s, j) => (
                  <Shade key={j} x={otX(1, j)} y={otY(k)} shade={s} color={INPUT} />
                ))}
              </motion.g>
            )}
            {/* batch norm's columns at test time: solid round the numbers written so far, dotted down the rest of the
                column, where there's nothing yet */}
            {!training &&
              OT_SHADES[0].map((_, j) => (
                <g key={j} fill="none" stroke={BATCH} strokeWidth={1.5} className="pointer-events-none">
                  <rect x={otX(1, j) - OT_EDGE} y={OT_TOP - OT_EDGE} width={CB_CELL_W + 2 * OT_EDGE} height={OT_GRID_H + 2 * OT_EDGE} rx={5} strokeDasharray="2 3" strokeOpacity={0.6} />
                  <rect x={otX(1, j) - OT_EDGE} y={OT_TOP - OT_EDGE} width={CB_CELL_W + 2 * OT_EDGE} height={otY(k) + CB_CELL_H - OT_TOP + 2 * OT_EDGE} rx={5} />
                </g>
              ))}

            <text x={OT_W / 2} y={OT_BOTTOM + CB_CAPTION_GAP} textAnchor="middle" className={CAPTION}>
              {t === 0
                ? "training: the whole sequence goes in at once"
                : training
                  ? `training: column ${col + 1} holds every token`
                  : "test time: each column holds only the rows written so far"}
            </text>
          </>
        )
      }}
    </SmallFigure>
  )
}

const SS_W = 640
const G_Y = 30 // γ's row
const B_Y = G_Y + ROW // β's row
const SS_TOP = B_Y + CELL_H + 48 // the normalized grid's first row
const SS_NAME_Y = SS_TOP - 14
const SS_X = 140 // the normalized grid's left edge, under γ and β; the names end just left of it
const Y_X = 404 // the output grid's left edge
const SS_GRID_W = D * PITCH - (PITCH - CELL_W)
const SS_BOTTOM = SS_TOP + (TOKENS.length - 1) * ROW + CELL_H
const SS_MID = (SS_TOP + SS_BOTTOM) / 2 // the arrow between the grids
const SS_CALC = SS_BOTTOM + 36 // the sums' line, under the grids
const SS_CAPTION = SS_CALC + 36
const SS_H = SS_CAPTION + 14
const SS_SLOT = 210 // the room for each token's sum
const Y_SCALE = Math.max(...Y.flat().map(Math.abs))
const SS_STEPS = D
// the opening, a step for each column, then the finished figure. In a column's step its γ, every token's number in
// it, then its β fly down into the sums, and the answers fly back up into the outputs
const SS_CLOCK = beatClock([OPENING, ...G.map(() => CALCULATING), OPENING])
const ssRowY = (k: number) => SS_TOP + k * ROW
// the middle of the cell whose left edge is at x, its top at y
const ssSpot = (x: number, y: number): Spot => ({ x: x + CELL_W / 2, y: y + CELL_H / 2 })

function ssCaption(t: number) {
  if (t === 0) return "the normalized tokens, and a learned scale γ and shift β for each of the 4 numbers"
  if (t >= SS_STEPS + 1) return `2 × ${D} = ${2 * D} learned numbers here; BERT learns 2 × 768 in each LayerNorm`
  const j = t - 1
  return `number ${j + 1} of every token is scaled by γ${SUB[j]} and shifted by β${SUB[j]}`
}

// column j's sums, one for each token: (γ × its number) + β = its output, the multiplication in brackets to show it
// comes first
function ssCalcs(t: number): CalcPiece[][] {
  if (t === 0 || t >= SS_STEPS + 1) return []
  const j = t - 1
  return XHAT.map((row, k) => [
    "(",
    ...bracketed(G[j], { text: fmt(G[j]), from: ssSpot(colX(SS_X, j), G_Y), color: GAMMA, rank: 0 }),
    " × ",
    ...bracketed(row[j], { text: fmt(row[j]), from: ssSpot(colX(SS_X, j), ssRowY(k)), color: LAYER, rank: 1 }),
    ") + ",
    ...bracketed(B[j], { text: fmt(B[j]), from: ssSpot(colX(SS_X, j), B_Y), color: BETA, rank: 2 }),
    " = ",
    { text: fmt(Y[k][j]), to: ssSpot(colX(Y_X, j), ssRowY(k)), color: OUTPUT },
  ])
}

function ScaleShift() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick: t, live: playing, controls } = useBeatSteps(ref, SS_CLOCK)
  const live = playing && t >= 1 && t <= SS_STEPS
  const j = live ? t - 1 : 0
  const calcs = ssCalcs(t)
  const gridH = (TOKENS.length - 1) * ROW + CELL_H

  return (
    <Figure caption="γ and β belong to the numbers, not the tokens: one pair for each of the d numbers, the same for every token.">
      <svg ref={ref} viewBox={`0 0 ${SS_W} ${SS_H}`} className="w-full select-none">
        {/* the learned scale and shift, a cell over each column they apply to */}
        <text x={SS_X - LABEL_GAP} y={G_Y + CELL_H / 2} dy="0.35em" textAnchor="end" className={NAME}>
          scale <tspan fill={GAMMA}>γ</tspan>
        </text>
        <text x={SS_X - LABEL_GAP} y={B_Y + CELL_H / 2} dy="0.35em" textAnchor="end" className={NAME}>
          shift <tspan fill={BETA}>β</tspan>
        </text>
        {G.map((g, c) => (
          <Cell key={c} x={colX(SS_X, c)} y={G_Y} value={g} color={GAMMA} scale={2} />
        ))}
        {B.map((b, c) => (
          <Cell key={c} x={colX(SS_X, c)} y={B_Y} value={b} color={BETA} scale={2} />
        ))}

        <text x={SS_X + SS_GRID_W / 2} y={SS_NAME_Y} textAnchor="middle" className={NAME}>
          <tspan fill={LAYER}>normalized</tspan>
        </text>
        <text x={Y_X + SS_GRID_W / 2} y={SS_NAME_Y} textAnchor="middle" className={NAME}>
          outputs <tspan fill={OUTPUT}>y</tspan>
        </text>
        <text x={(SS_X + SS_GRID_W + Y_X) / 2} y={SS_MID - 10} textAnchor="middle" className={NAME}>
          (<tspan fill={GAMMA}>γ</tspan> × it) + <tspan fill={BETA}>β</tspan>
        </text>
        <text x={(SS_X + SS_GRID_W + Y_X) / 2} y={SS_MID + 10} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
          →
        </text>

        {TOKENS.map((_, k) => (
          <g key={k}>
            <XName x={SS_X} y={ssRowY(k) + CELL_H / 2} k={k} />
            {XHAT[k].map((v, c) => (
              <Cell key={c} x={colX(SS_X, c)} y={ssRowY(k)} value={v} color={LAYER} scale={XH_SCALE} />
            ))}
            {XHAT[k].map((_, c) => (
              <EmptyCell key={c} x={colX(Y_X, c)} y={ssRowY(k)} />
            ))}
          </g>
        ))}

        {/* a column at a time: its γ and β, applied to every token's number in it. A column's outputs land as its
            answers fly back up */}
        {G.map((_, c) =>
          t >= c + 1 ? (
            <Landing key={c} landing={live && t === c + 1} terms={3}>
              {TOKENS.map((_, k) => (
                <Cell key={k} x={colX(Y_X, c)} y={ssRowY(k)} value={Y[k][c]} color={OUTPUT} scale={Y_SCALE} />
              ))}
            </Landing>
          ) : null,
        )}

        <Ring x={colX(SS_X, j)} y={G_Y} w={CELL_W} h={CELL_H} color={GAMMA} shown={live} />
        <Ring x={colX(SS_X, j)} y={B_Y} w={CELL_W} h={CELL_H} color={BETA} shown={live} />
        <Ring x={colX(SS_X, j)} y={SS_TOP} w={CELL_W} h={gridH} color={LAYER} shown={live} />
        <Ring x={colX(Y_X, j)} y={SS_TOP} w={CELL_W} h={gridH} color={OUTPUT} shown={live} />

        {/* over the grids, so what's picked up out of them covers where it was */}
        {live && (
          <g key={`calc-${t}`}>
            {calcs.map((pieces, k) => (
              <Calc key={k} x={SS_W / 2 + (k - (calcs.length - 1) / 2) * SS_SLOT} y={SS_CALC} pieces={pieces} />
            ))}
          </g>
        )}

        <text x={SS_W / 2} y={SS_CAPTION} textAnchor="middle" className={CAPTION}>
          {ssCaption(t)}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why the mean and spread are per token, but γ and β per feature: one grid, with γ and β over its columns and
// each row's μ and σ beside it ----

// a short name over or beside the cells
function GridLabel({ x, y, anchor = "start", color, children }: { x: number; y: number; anchor?: "start" | "middle" | "end"; color?: string; children: ReactNode }) {
  return (
    <text x={x} y={y} dy="0.35em" textAnchor={anchor} fill={color} className={color ? "font-mono text-[11px]" : NAME}>
      {children}
    </text>
  )
}

// γ and β's rows over the grid's columns, starting at `left`
function ScaleShiftRows({ left, top }: { left: number; top: number }) {
  return (
    <>
      {[
        { name: "scale γ", values: G, color: GAMMA, y: top },
        { name: "shift β", values: B, color: BETA, y: top + ROW },
      ].map(({ name, values, color, y }) => (
        <g key={name}>
          <GridLabel x={left - LABEL_GAP} y={y + CELL_H / 2} anchor="end" color={color}>
            {name}
          </GridLabel>
          {values.map((v, j) => (
            <Cell key={j} x={colX(left, j)} y={y} value={v} color={color} scale={2} />
          ))}
        </g>
      ))}
    </>
  )
}

// an input's rows, each with its mean and spread beside it
function RowsWithStats({ left, top, rows, statsX }: { left: number; top: number; rows: number[][]; statsX: number }) {
  const scale = Math.max(...rows.flat())
  return (
    <>
      {rows.map((row, k) => (
        <g key={k}>
          <XName x={left} y={top + k * ROW + CELL_H / 2} k={k} />
          {row.map((v, j) => (
            <Cell key={j} x={colX(left, j)} y={top + k * ROW} value={v} color={INPUT} scale={scale} />
          ))}
          <Cell x={statsX} y={top + k * ROW} value={mean(row)} color={LAYER} scale={1e9} />
          <Cell x={statsX + PITCH} y={top + k * ROW} value={spread(row)} color={LAYER} scale={1e9} />
        </g>
      ))}
    </>
  )
}

const PF_W = 560
const PF_X = 150 // the grid's left edge
const PF_TOP = 20 // γ's row
const PF_GRID = PF_TOP + 2 * ROW + 48 // the input's first row, with room over it for the features' names
const PF_COL_Y = PF_GRID - 12 // each column's number, on the line with μ and σ
const PF_FEATURES_Y = PF_COL_Y - 15 // "features", over the column numbers
const PF_STATS = PF_X + D * PITCH + 20 // μ's column, σ's beside it
const PF_BOTTOM = PF_GRID + (X.length - 1) * ROW + CELL_H
const PF_H = PF_BOTTOM + 34
const PF_GRID_W = D * PITCH - (PITCH - CELL_W)

function PerTokenPerFeature() {
  return (
    <Figure>
      <svg viewBox={`0 0 ${PF_W} ${PF_H}`} className="w-full select-none">
        <GridLabel x={PF_X + PF_GRID_W / 2} y={PF_FEATURES_Y} anchor="middle">
          features
        </GridLabel>
        {X[0].map((_, j) => (
          <GridLabel key={j} x={colX(PF_X, j) + CELL_W / 2} y={PF_COL_Y} anchor="middle">
            {j + 1}
          </GridLabel>
        ))}
        <ScaleShiftRows left={PF_X} top={PF_TOP} />
        <GridLabel x={PF_STATS} y={PF_TOP + CELL_H / 2}>
          learned once,
        </GridLabel>
        <GridLabel x={PF_STATS} y={PF_TOP + ROW + CELL_H / 2}>
          one pair per feature
        </GridLabel>
        <GridLabel x={PF_STATS + CELL_W / 2} y={PF_GRID - 12} anchor="middle" color={LAYER}>
          μ
        </GridLabel>
        <GridLabel x={PF_STATS + PITCH + CELL_W / 2} y={PF_GRID - 12} anchor="middle" color={LAYER}>
          σ
        </GridLabel>
        <RowsWithStats left={PF_X} top={PF_GRID} rows={X} statsX={PF_STATS} />
        <GridLabel x={PF_STATS + PITCH + CELL_W + 14} y={PF_GRID + ROW + CELL_H / 2}>
          measured, one
        </GridLabel>
        <GridLabel x={PF_STATS + PITCH + CELL_W + 14} y={PF_GRID + ROW + CELL_H / 2 + 14}>
          pair per token
        </GridLabel>
        {/* one feature's column, up through its γ and β; one token's row, along to its μ and σ */}
        <Ring x={colX(PF_X, 2)} y={PF_TOP} w={CELL_W} h={PF_BOTTOM - PF_TOP} color={GAMMA} shown />
        <Ring x={PF_X} y={PF_GRID + ROW} w={PF_STATS + PITCH + CELL_W - PF_X} h={CELL_H} color={LAYER} shown />
        <text x={PF_X + PF_GRID_W / 2} y={PF_H - 8} textAnchor="middle" className={CAPTION}>
          γ, β down a column; μ, σ across a row
        </text>
      </svg>
    </Figure>
  )
}

// ---- where BERT puts layer norm: one block's flow, the block, plus its own input, then layer norm ----

// one block's flow, left to right along `y`: what goes in, the pieces in order, and what comes out, with the input
// also carried round the pieces to the +
type FlowPiece = "block" | "plus" | "norm"
const FL_GAP = 34 // between pieces, room for an arrow
const FL_H_BOX = 40 // a box's height
const FL_ARC = 34 // how high the carried input rises over the pieces
const FL_WIDTH: Record<FlowPiece | "x", number> = { x: 40, block: 120, plus: 24, norm: 96 }

function FlowRow({ y, pieces, id }: { y: number; pieces: FlowPiece[]; id: string }) {
  const all = ["x", ...pieces, "x"] as const
  const xs: number[] = []
  let at = 20
  for (const p of all) {
    xs.push(at)
    at += FL_WIDTH[p] + FL_GAP
  }
  const plus = all.indexOf("plus")
  const branch = xs[0] + FL_WIDTH.x + FL_GAP / 2 // where the input splits off
  const plusMid = xs[plus] + FL_WIDTH.plus / 2
  const arrow = `url(#${id})`
  return (
    <g>
      <defs>
        <marker id={id} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto">
          <path d="M0 0 L8 4 L0 8 z" className="fill-muted-foreground" />
        </marker>
      </defs>
      {all.map((p, i) => {
        const x = xs[i]
        const w = FL_WIDTH[p]
        const next = i < all.length - 1 ? (
          <line x1={x + w} x2={xs[i + 1] - 2} y1={y} y2={y} className="stroke-muted-foreground" strokeWidth={1.5} markerEnd={arrow} />
        ) : null
        if (p === "x")
          return (
            <g key={i}>
              <rect x={x} y={y - CELL_H / 2} width={w} height={CELL_H} rx={4} fill={INPUT} fillOpacity={0.35} />
              <text x={x + w / 2} y={y} dy="0.35em" textAnchor="middle" fill={INPUT} className="font-mono text-[12px]">
                x
              </text>
              {next}
            </g>
          )
        if (p === "plus")
          return (
            <g key={i}>
              <circle cx={x + w / 2} cy={y} r={w / 2} fill="none" className="stroke-foreground" strokeWidth={1.5} />
              <text x={x + w / 2} y={y} dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[14px]">
                +
              </text>
              {next}
            </g>
          )
        const norm = p === "norm"
        return (
          <g key={i}>
            <rect
              x={x}
              y={y - FL_H_BOX / 2}
              width={w}
              height={FL_H_BOX}
              rx={6}
              fill={norm ? LAYER : "none"}
              fillOpacity={norm ? 0.2 : 0}
              stroke={norm ? LAYER : "currentColor"}
              strokeWidth={1.5}
              className={norm ? "" : "text-muted-foreground"}
            />
            {norm ? (
              <text x={x + w / 2} y={y} dy="0.35em" textAnchor="middle" fill={LAYER} className="font-mono text-[12px]">
                LayerNorm
              </text>
            ) : (
              <text x={x + w / 2} y={y} textAnchor="middle" className="fill-foreground font-mono text-[11px]">
                <tspan x={x + w / 2} dy="-0.25em">
                  attention or
                </tspan>
                <tspan x={x + w / 2} dy="1.2em">
                  feed-forward
                </tspan>
              </text>
            )}
            {next}
          </g>
        )
      })}
      {/* the input carried round, to the + */}
      <path
        d={`M ${branch} ${y} V ${y - FL_ARC} H ${plusMid} V ${y - FL_WIDTH.plus / 2 - 2}`}
        fill="none"
        className="stroke-muted-foreground"
        strokeWidth={1.5}
        markerEnd={arrow}
      />
    </g>
  )
}

const FL_PIECES: FlowPiece[] = ["block", "plus", "norm"]
// the whole flow's width: a margin, then x, the pieces and x again, each with the gap after it
const FL_FLOW_W = 20 + ["x" as const, ...FL_PIECES, "x" as const].reduce((a, p) => a + FL_WIDTH[p] + FL_GAP, 0)

function BlockFlow() {
  const y = FL_ARC + 30
  return (
    <Figure>
      <svg viewBox={`0 0 ${FL_FLOW_W} ${y + 56}`} className="mx-auto w-full max-w-xl select-none">
        <FlowRow y={y} pieces={FL_PIECES} id="block-flow" />
        <text x={FL_FLOW_W / 2} y={y + 50} textAnchor="middle" className={CAPTION}>
          the block, plus its own input, then layer norm
        </text>
      </svg>
    </Figure>
  )
}

import { useRef } from "react"
import { motion } from "motion/react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import { Accordion, Bullets, Components, Figure, Formula, H2, M, NoteLink, Section, SubBullets, texColor, texNote } from "@/notes/parts"
import { Calc, CALCULATING, Landing, OPENING, beatClock, bracketed, lineLayout, termsOf, turnsOf, useBeatSteps, type Piece as CalcPiece, type Spot } from "@/notes/worked-calc"

// as in the notes' layer figures: what goes in (x) is green, the learned weights purple (γ) and blue (β), and what
// comes out (y) pink. The normalized numbers in between, and the mean and spread, are neutral
const INPUT = "oklch(0.74 0.15 150)"
const GAMMA = "oklch(0.7 0.17 300)"
const BETA = "oklch(0.7 0.14 240)"
const OUTPUT = "oklch(0.72 0.17 350)"
const NEUTRAL = "var(--foreground)"

const EASE = [0.16, 1, 0.3, 1] as const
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
const TOKENS = ["the", "cat", "sat"]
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
  `\\underbrace{\\frac{${texColor(INPUT, "x")} - \\mu}{\\sqrt{\\sigma^2 + \\epsilon}}}_{${texNote("centre on 0,\nspread of 1")}}`,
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
                <M>{"\\mu"}</M> = the mean of those d numbers
              </>,
              <>
                <M>{"\\sigma"}</M> = their spread, the standard deviation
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
        <Locator name="normalize-rows">
          <NormalizeRows />
        </Locator>
        <Locator name="own-numbers">
          <Bullets
            items={[
              "Each token is normalized using only its own numbers: cat's are in the hundreds and sat's under 1, yet all three come out on the same scale.",
              <>
                The other tokens, and the other sentences in the batch, play no part, so layer norm does the same thing in
                training and at test time. Batch norm doesn't: see{" "}
                <NoteLink to="/notes/network-normalization">network normalization</NoteLink>.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="scale-and-shift-title">
          <H2>The learned scale and shift</H2>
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
        <Locator name="faq-title">
          <H2>FAQ</H2>
        </Locator>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="where-in-transformer">
              <Accordion title="Where does layer norm go in a transformer?">
                <SubBullets
                  items={[
                    <>
                      BERT and the original transformer put it after each attention and feed-forward block, on the block's
                      input plus its output: <M>{"x \\leftarrow \\mathrm{LayerNorm}(x + \\mathrm{Block}(x))"}</M>. These are
                      the "add & LayerNorm" boxes in <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>.
                    </>,
                    <>
                      GPT-2 and most models since put it before each block instead,{" "}
                      <M>{"x \\leftarrow x + \\mathrm{Block}(\\mathrm{LayerNorm}(x))"}</M>, with one more layer norm at the
                      very end. Each block's input then passes straight through to the next, which trains more stably in
                      deep stacks.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="token-then-feature">
              <Accordion title="Why are the mean and spread per token, but γ and β per feature?">
                <SubBullets
                  items={[
                    "Picture the numbers as a grid: one row per token, one column per feature.",
                    <>
                      The mean and spread go across a row, one pair for each token:
                      <SubBullets
                        items={[
                          "They fix a whole token's numbers drifting together: all huge, like cat's, or all tiny, like sat's. That's about the row, so it's measured across the row.",
                          "A row always has all its numbers, so each token is normalized on its own, without the other tokens or the rest of the batch.",
                          "They're worked out again for every input, since every input brings new numbers.",
                        ]}
                      />
                    </>,
                    <>
                      γ and β go down a column, one pair for each feature:
                      <SubBullets
                        items={[
                          "Each feature means something different: one might need big numbers, another numbers near 0. Normalizing squeezed them all into the same range, so each feature gets its own scale and shift to undo that where it helps.",
                          "They're learned weights, so they need a fixed place in the model. The number of features is fixed. The tokens aren't: every sentence brings different ones, and a different number of them.",
                          "Every token shares them, so feature 3 is treated the same way in every token.",
                        ]}
                      />
                    </>,
                    <>
                      In short: <M>{"\\mu"}</M> and <M>{"\\sigma"}</M> are measured from the input, so they belong to the token.{" "}
                      <M>{`${texColor(GAMMA, "\\gamma")}`}</M> and <M>{`${texColor(BETA, "\\beta")}`}</M> are learned and kept,
                      so they belong to the feature.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="why-the-name">
              <Accordion title="Why is it called layer norm?">
                <SubBullets
                  items={[
                    "It normalizes across all the numbers one layer hands on for a single input. Batch norm, which came first, normalizes each number across the inputs in a batch instead.",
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
const X_X = 72 // the inputs' left edge; the tokens' names end just left of it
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
type Fraction = { lead?: string; top: CalcPiece[]; bottom: CalcPiece[]; answer: CalcPiece }
type NrCalc = { line: CalcPiece[] } | { fractions: Fraction[] }

function nrCalc(t: number): NrCalc | null {
  if (t === 0 || t >= NR_FINISHED) return null
  const { k, s } = nrStage(t)
  const x = (j: number, rank: number): CalcPiece => ({ text: fmt(X[k][j]), from: spot(colX(X_X, j), k), color: INPUT, rank })
  const mu = (rank: number): CalcPiece => ({ text: fmt(MU[k]), from: spot(MU_X, k), rank })
  const terms = (each: (j: number) => CalcPiece[]) => X[k].flatMap((_, j) => [...(j ? [" + "] : []), ...each(j)])
  if (s === 0)
    // the numbers one after another, 9 + 1 + 15 + 7, over 4, then the mean they make
    return {
      fractions: [
        { lead: "μ = ", top: terms((j) => [x(j, j)]), bottom: [String(D)], answer: { text: fmt(MU[k]), to: spot(MU_X, k) } },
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
          answer: { text: fmt2(VAR[k]), to: spot(VAR_X, k) },
        },
      ],
    }
  if (s === 2)
    return {
      line: ["σ = √", { text: fmt2(VAR[k]), from: spot(VAR_X, k) }, " = ", { text: fmt(SIGMA[k]), to: spot(SIG_X, k) }],
    }
  // each number, then the mean, then the spread, into four fractions at once; each answer back to its own cell
  return {
    fractions: X[k].map((_, j) => ({
      top: [x(j, 0), " − ", mu(1)],
      bottom: [{ text: fmt(SIGMA[k]), from: spot(SIG_X, k), rank: 2 }],
      answer: { text: fmt(XHAT[k][j]), to: spot(colX(XH_X, j), k) },
    })),
  }
}

// how many turns of numbers a step's sums take, so its answers know when to show
const nrTerms = (calc: NrCalc | null) =>
  !calc ? 1 : "line" in calc ? termsOf(calc.line) : termsOf([...calc.fractions[0].top, ...calc.fractions[0].bottom])

// a fraction centred on x, its bar at y: what leads up to it, the top over the bottom, then = and the answer. Its rows
// share their turns, so the numbers set off in order from the top row on to the bottom one
function FractionCalc({ x, y, fraction }: { x: number; y: number; fraction: Fraction }) {
  const { lead, top, bottom, answer } = fraction
  const turns = turnsOf([...top, ...bottom])
  const leadW = lead ? lineLayout([lead], 0, true).length : 0
  const barW = Math.max(lineLayout(top, 0, true).length, lineLayout(bottom, 0, true).length) + 2 * FRAC_PAD
  const tail: CalcPiece[] = [" = ", answer]
  const total = leadW + barW + lineLayout(tail, 0, true).length
  const left = x - total / 2
  const bar = left + leadW
  return (
    <g>
      {lead && <Calc x={left} y={y} pieces={[lead]} turns={turns} start />}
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
          mean μ
        </text>
        <text x={VAR_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          variance σ²
        </text>
        <text x={SIG_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          spread σ
        </text>
        <text x={centre(XH_X, D)} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          normalized
        </text>

        {TOKENS.map((token, row) => (
          <g key={row}>
            <text x={X_X - LABEL_GAP} y={nrRowY(row) + CELL_H / 2} dy="0.35em" textAnchor="end" className="fill-foreground font-mono text-[12px]">
              {token}
            </text>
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
                <Cell x={MU_X} y={nrRowY(row)} value={MU[row]} color={NEUTRAL} scale={Infinity} />
              </Landing>
            )}
            {done(row, 1) && (
              <Landing {...lands(row, 1)}>
                <Cell x={VAR_X} y={nrRowY(row)} value={VAR[row]} text={fmt2(VAR[row])} color={NEUTRAL} scale={Infinity} />
              </Landing>
            )}
            {done(row, 2) && (
              <Landing {...lands(row, 2)}>
                <Cell x={SIG_X} y={nrRowY(row)} value={SIGMA[row]} color={NEUTRAL} scale={Infinity} />
              </Landing>
            )}
            {done(row, 3) && (
              <Landing {...lands(row, 3)}>
                {XHAT[row].map((v, j) => (
                  <Cell key={j} x={colX(XH_X, j)} y={nrRowY(row)} value={v} color={NEUTRAL} scale={XH_SCALE} />
                ))}
              </Landing>
            )}
          </g>
        ))}

        {/* the token being worked on: what the current step reads and writes */}
        <Ring x={X_X} y={nrRowY(k)} w={gridW} h={CELL_H} color={INPUT} shown={working && uses.x} />
        <Ring x={MU_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={NEUTRAL} shown={working && uses.mu} />
        <Ring x={VAR_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={NEUTRAL} shown={working && uses.var} />
        <Ring x={SIG_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={NEUTRAL} shown={working && uses.sig} />
        <Ring x={XH_X} y={nrRowY(k)} w={gridW} h={CELL_H} color={NEUTRAL} shown={working && uses.xh} />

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

// ---- the learned scale and shift: each feature's γ and β, applied down its column to every token ----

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
    ...bracketed(row[j], { text: fmt(row[j]), from: ssSpot(colX(SS_X, j), ssRowY(k)), rank: 1 }),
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
          normalized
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

        {TOKENS.map((token, k) => (
          <g key={k}>
            <text x={SS_X - LABEL_GAP} y={ssRowY(k) + CELL_H / 2} dy="0.35em" textAnchor="end" className="fill-foreground font-mono text-[12px]">
              {token}
            </text>
            {XHAT[k].map((v, c) => (
              <Cell key={c} x={colX(SS_X, c)} y={ssRowY(k)} value={v} color={NEUTRAL} scale={XH_SCALE} />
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
        <Ring x={colX(SS_X, j)} y={SS_TOP} w={CELL_W} h={gridH} color={NEUTRAL} shown={live} />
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

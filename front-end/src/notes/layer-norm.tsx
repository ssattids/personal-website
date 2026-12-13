import { useRef, type ReactNode } from "react"
import { motion } from "motion/react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import { useStepLoop } from "@/notes/attention"
import { Accordion, Bullets, Components, Figure, Formula, H2, M, NoteLink, Section, SubBullets, texColor, texNote } from "@/notes/parts"

// as in the notes' layer figures: what goes in (x) is green, the learned weights purple (γ) and blue (β), and what
// comes out (y) pink. The normalized numbers in between, and the mean and spread, are neutral
const INPUT = "oklch(0.74 0.15 150)"
const GAMMA = "oklch(0.7 0.17 300)"
const BETA = "oklch(0.7 0.14 240)"
const OUTPUT = "oklch(0.72 0.17 350)"
const NEUTRAL = "var(--foreground)"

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
// a negative number in brackets, for the middle of a sum: (−1.4)
const term = (v: number) => (v < 0 ? `(${fmt(v)})` : fmt(v))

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
const CALC = "fill-foreground font-mono text-[12px]"

function Cell({ x, y, value, color, scale }: { x: number; y: number; value: number; color: string; scale: number }) {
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
        {fmt(value)}
      </text>
    </g>
  )
}

// a cell still to be worked out
function EmptyCell({ x, y }: { x: number; y: number }) {
  return <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={4} fill="none" strokeDasharray="3 4" className="stroke-foreground/15" />
}

// a worked-out cell rises into place
function Rising({ reduce, children }: { reduce: boolean | null; children: ReactNode }) {
  return (
    <motion.g initial={reduce ? false : { opacity: 0, y: RISE }} animate={{ opacity: 1, y: 0 }} transition={FADE}>
      {children}
    </motion.g>
  )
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

// a line of arithmetic, each piece in the colour of where its number comes from
type Piece = string | [string, string]
function Pieces({ pieces }: { pieces: Piece[] }) {
  return pieces.map((p, i) =>
    typeof p === "string" ? (
      <tspan key={i}>{p}</tspan>
    ) : (
      <tspan key={i} fill={p[1]}>
        {p[0]}
      </tspan>
    ),
  )
}

// a step's arithmetic under the figure: one line, or a row of sums with each answer under its sum. It rises in as
// the step starts
type Calc = { line: Piece[] } | { sums: { sum: Piece[]; answer: Piece[] }[] }
function Calculation({ calc, step, width, y, slot, reduce }: { calc: Calc | null; step: number; width: number; y: number; slot: number; reduce: boolean | null }) {
  if (!calc) return null
  const line2 = y + 20
  return (
    <motion.g key={step} initial={reduce ? false : { opacity: 0, y: RISE }} animate={{ opacity: 1, y: 0 }} transition={FADE}>
      {"line" in calc ? (
        <text x={width / 2} y={y + 10} textAnchor="middle" className={CALC}>
          <Pieces pieces={calc.line} />
        </text>
      ) : (
        calc.sums.map(({ sum, answer }, i) => {
          const x = width / 2 + (i - (calc.sums.length - 1) / 2) * slot
          return (
            <g key={i}>
              <text x={x} y={y} textAnchor="middle" className={CALC}>
                <Pieces pieces={sum} />
              </text>
              <text x={x} y={line2} textAnchor="middle" className={CALC}>
                <Pieces pieces={["= ", ...answer]} />
              </text>
            </g>
          )
        })
      )}
    </motion.g>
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

// ---- normalizing each token: its mean, then its spread, then each number minus the mean, divided by the spread ----

const NR_W = 600
const NR_TOP = 44 // the first row's top edge
const NR_NAME_Y = NR_TOP - 14 // the names over the grids
const X_X = 72 // the inputs' left edge; the tokens' names end just left of it
const MU_X = 278 // the mean's column
const SIG_X = 338 // the spread's column
const XH_X = 414 // the normalized grid's left edge
const NR_BOTTOM = NR_TOP + (TOKENS.length - 1) * ROW + CELL_H
const NR_CAPTION = NR_BOTTOM + 36
const NR_CALC = NR_CAPTION + 28 // the arithmetic's first line
const NR_H = NR_CALC + 38
const NR_SLOT = 140 // the room for each of a row of sums
const X_SCALE = Math.max(...X.flat())
const XH_SCALE = 1.5
// a step for each token's mean, spread and normalized numbers, then the finished figure
const NR_STEPS = TOKENS.length * 3
const NR_STEP = 2.6
const nrRowY = (k: number) => NR_TOP + k * ROW
const colX = (left: number, j: number) => left + j * PITCH

// what step t (counting from 1) shows: which token, and which of its three stages
const nrStage = (t: number) => ({ k: Math.floor((t - 1) / 3), s: (t - 1) % 3 })

function nrCaption(t: number) {
  if (t === 0) return "three tokens, each a vector of 4 numbers, at very different scales"
  if (t >= NR_STEPS + 1) return "every token now has mean 0 and spread 1, whatever its scale"
  const { k, s } = nrStage(t)
  return [
    `${TOKENS[k]}: first find the mean of its 4 numbers`,
    `${TOKENS[k]}: then their spread, the standard deviation`,
    `${TOKENS[k]}: subtract the mean from each number, and divide by the spread`,
  ][s]
}

function nrCalc(t: number): Calc | null {
  if (t === 0 || t >= NR_STEPS + 1) return null
  const { k, s } = nrStage(t)
  const xs = X[k]
  const mu = fmt(MU[k])
  const sigma = fmt(SIGMA[k])
  const join = (parts: Piece[][], sep: string) => parts.flatMap((p, i) => (i ? [sep, ...p] : p))
  if (s === 0) return { line: ["μ = (", ...join(xs.map((x) => [[fmt(x), INPUT]]), " + "), ") ÷ 4 = ", mu] }
  if (s === 1)
    return { line: ["σ = √((", ...join(xs.map((x) => [`${term(x - MU[k])}²`]), " + "), ") ÷ 4) = ", sigma] }
  return {
    sums: xs.map((x, j) => ({ sum: ["(", [fmt(x), INPUT], ` − ${mu}) ÷ ${sigma}`], answer: [fmt(XHAT[k][j])] })),
  }
}

function NormalizeRows() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, shown, reduce, controls } = useStepLoop(ref, NR_STEPS + 1, NR_STEP)
  const t = reduce ? NR_STEPS + 1 : Math.min(shown, NR_STEPS + 1)
  const live = t >= 1 && t <= NR_STEPS
  const { k, s } = nrStage(live ? t : 1)
  // stage s of token k is done once step 3k + s + 1 is shown
  const done = (row: number, stage: number) => t >= 3 * row + stage + 1
  const centre = (left: number, n: number) => left + (n * PITCH - (PITCH - CELL_W)) / 2

  return (
    <Figure caption="Each token is normalized on its own: whatever the scale of its numbers, they come out centred on 0 with a spread of 1.">
      <svg ref={ref} viewBox={`0 0 ${NR_W} ${NR_H}`} className="w-full select-none">
        <text x={centre(X_X, D)} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          inputs <tspan fill={INPUT}>x</tspan>
        </text>
        <text x={MU_X + CELL_W / 2} y={NR_NAME_Y} textAnchor="middle" className={NAME}>
          mean μ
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
            <EmptyCell x={SIG_X} y={nrRowY(row)} />
            {X[row].map((_, j) => (
              <EmptyCell key={j} x={colX(XH_X, j)} y={nrRowY(row)} />
            ))}
          </g>
        ))}

        {/* remounted each cycle, so the worked-out cells clear at once and rise in again */}
        <g key={cycle}>
          {TOKENS.map((_, row) => (
            <g key={row}>
              {done(row, 0) && (
                <Rising reduce={reduce}>
                  <Cell x={MU_X} y={nrRowY(row)} value={MU[row]} color={NEUTRAL} scale={Infinity} />
                </Rising>
              )}
              {done(row, 1) && (
                <Rising reduce={reduce}>
                  <Cell x={SIG_X} y={nrRowY(row)} value={SIGMA[row]} color={NEUTRAL} scale={Infinity} />
                </Rising>
              )}
              {done(row, 2) && (
                <Rising reduce={reduce}>
                  {XHAT[row].map((v, j) => (
                    <Cell key={j} x={colX(XH_X, j)} y={nrRowY(row)} value={v} color={NEUTRAL} scale={XH_SCALE} />
                  ))}
                </Rising>
              )}
            </g>
          ))}
        </g>

        {/* the token being worked on, and what the current step reads and writes */}
        {!reduce && (
          <g>
            <Ring x={X_X} y={nrRowY(k)} w={D * PITCH - (PITCH - CELL_W)} h={CELL_H} color={INPUT} shown={live} />
            <Ring x={MU_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={NEUTRAL} shown={live} />
            <Ring x={SIG_X} y={nrRowY(k)} w={CELL_W} h={CELL_H} color={NEUTRAL} shown={live && s >= 1} />
            <Ring x={XH_X} y={nrRowY(k)} w={D * PITCH - (PITCH - CELL_W)} h={CELL_H} color={NEUTRAL} shown={live && s === 2} />
          </g>
        )}

        <text x={NR_W / 2} y={NR_CAPTION} textAnchor="middle" className={CAPTION}>
          {nrCaption(t)}
        </text>
        <Calculation calc={nrCalc(t)} step={t + cycle * 100} width={NR_W} y={NR_CALC} slot={NR_SLOT} reduce={reduce} />
      </svg>
      {controls}
    </Figure>
  )
}

// ---- the learned scale and shift: each feature's γ and β, applied down its column to every token ----

const SS_W = 600
const G_Y = 30 // γ's row
const B_Y = G_Y + ROW // β's row
const SS_TOP = B_Y + CELL_H + 48 // the normalized grid's first row
const SS_NAME_Y = SS_TOP - 14
const SS_X = 120 // the normalized grid's left edge, under γ and β; the names end just left of it
const Y_X = 384 // the output grid's left edge
const SS_GRID_W = D * PITCH - (PITCH - CELL_W)
const SS_BOTTOM = SS_TOP + (TOKENS.length - 1) * ROW + CELL_H
const SS_MID = (SS_TOP + SS_BOTTOM) / 2 // the arrow between the grids
const SS_CAPTION = SS_BOTTOM + 36
const SS_CALC = SS_CAPTION + 28
const SS_H = SS_CALC + 38
const SS_SLOT = 180
const Y_SCALE = Math.max(...Y.flat().map(Math.abs))
const SS_STEPS = D
const SS_STEP = 2.6
const ssRowY = (k: number) => SS_TOP + k * ROW

function ssCaption(t: number) {
  if (t === 0) return "the normalized tokens, and a learned scale γ and shift β for each of the 4 numbers"
  if (t >= SS_STEPS + 1) return `2 × ${D} = ${2 * D} learned numbers here; BERT learns 2 × 768 in each LayerNorm`
  const j = t - 1
  return `number ${j + 1} of every token is scaled by γ${SUB[j]} and shifted by β${SUB[j]}`
}

function ssCalc(t: number): Calc | null {
  if (t === 0 || t >= SS_STEPS + 1) return null
  const j = t - 1
  return {
    sums: XHAT.map((row, k) => ({
      sum: [[fmt(G[j]), GAMMA], ` × ${term(row[j])} + `, [term(B[j]), BETA]],
      answer: [[fmt(Y[k][j]), OUTPUT]],
    })),
  }
}

function ScaleShift() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, shown, reduce, controls } = useStepLoop(ref, SS_STEPS + 1, SS_STEP)
  const t = reduce ? SS_STEPS + 1 : Math.min(shown, SS_STEPS + 1)
  const live = t >= 1 && t <= SS_STEPS
  const j = live ? t - 1 : 0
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
          <tspan fill={GAMMA}>γ</tspan> × it + <tspan fill={BETA}>β</tspan>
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

        {/* a column at a time: its γ and β, applied to every token's number in it */}
        <g key={cycle}>
          {G.map((_, c) =>
            t >= c + 1 ? (
              <Rising key={c} reduce={reduce}>
                {TOKENS.map((_, k) => (
                  <Cell key={k} x={colX(Y_X, c)} y={ssRowY(k)} value={Y[k][c]} color={OUTPUT} scale={Y_SCALE} />
                ))}
              </Rising>
            ) : null,
          )}
        </g>

        {!reduce && (
          <g>
            <Ring x={colX(SS_X, j)} y={G_Y} w={CELL_W} h={CELL_H} color={GAMMA} shown={live} />
            <Ring x={colX(SS_X, j)} y={B_Y} w={CELL_W} h={CELL_H} color={BETA} shown={live} />
            <Ring x={colX(SS_X, j)} y={SS_TOP} w={CELL_W} h={gridH} color={NEUTRAL} shown={live} />
            <Ring x={colX(Y_X, j)} y={SS_TOP} w={CELL_W} h={gridH} color={OUTPUT} shown={live} />
          </g>
        )}

        <text x={SS_W / 2} y={SS_CAPTION} textAnchor="middle" className={CAPTION}>
          {ssCaption(t)}
        </text>
        <Calculation calc={ssCalc(t)} step={t + cycle * 100} width={SS_W} y={SS_CALC} slot={SS_SLOT} reduce={reduce} />
      </svg>
      {controls}
    </Figure>
  )
}

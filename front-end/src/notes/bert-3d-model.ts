// The 3D BERT explorer's model: every matrix BERT-base multiplies on its way from token ids to the pooled vector,
// and where each one sits in the scene. Shapes are to scale: one world unit is 64 numbers, so a head's 64-wide
// query is one unit and the 768-wide hidden size twelve. Tokens are counted, not scaled: each gets a row TOKEN tall.
//
// Most steps are a matrix product drawn as a box: the left matrix on the left wall, the right matrix on the ceiling,
// the product on the front face. The two share the box's depth, the inner dimension, so each output cell sits at the
// end of the line through the box where its row and its column meet.

// the colours of the attention note: inputs green, weights purple, orange or blue, outputs pink, activations yellow
export const EMBED = "oklch(0.74 0.15 150)"
export const QUERY = "oklch(0.7 0.17 300)"
export const KEY = "oklch(0.74 0.16 55)"
export const VALUE = "oklch(0.7 0.14 240)"
export const SCORE = "oklch(0.72 0.17 350)"
export const WEIGHT = "oklch(0.85 0.16 95)"

export const UNIT = 64 // numbers per world unit
export const TOKEN = 0.5 // world units per row of a discrete axis, such as one token
const STATION_GAP = 9 // between one step and the next

// the input, as BERT-base-uncased's tokenizer gives it
export const TEXT = "my dog is great"
// left without the [CLS] and [SEP] tokens BERT adds around a sentence, so the tokens are just the words
export const TOKENS = ["my", "dog", "is", "great"]
export const IDS = [2026, 3899, 2003, 2307]
const N = TOKENS.length
const D = 768
const VOCAB = 30522
const POS = 512
const SEG = 2

export type V3 = [number, number, number]
export type Range = [number, number]
// an axis of a matrix: `discrete` axes count things (tokens, or the one row of a bias) and are drawn TOKEN per row
export type Axis = { count: number; discrete?: boolean }
export type Mat = {
  id: string
  sym: string
  name: string
  rows: Axis
  cols: Axis
  value: (r: number, c: number) => number
  // a short sentence giving the matrix's real values, where they're worth reading, like the token ids
  example?: string
  // a one-hot matrix's 1 in each row
  hot?: (r: number) => number
}
export type Role = "input" | "weight" | "output" | "act"

// a block of a matrix drawn flat in the scene: row r0's column c0 at `origin`, columns along colVec, rows along rowVec
export type Plate = {
  mat: Mat
  role: Role
  color: string
  r: Range
  c: Range
  origin: V3
  colVec: V3
  rowVec: V3
  // its name, where it goes, and which side of that point it sits on
  label?: { at: V3; side: Side; sym: string }
  // the lengths of its edges, each written beside the edge it measures
  dims?: Sign[]
  // a matrix drawn in pieces laid flush: the edges joining the previous piece (its first row) or the next (past its
  // last row), which go without an outline so the pieces read as one
  seams?: { first?: boolean; last?: boolean }
}
export type Side = "left" | "right" | "above" | "below"
// a line drawn through a product box, tracing how one output cell is made, or marking the rows a one-hot picks
export type Trace = { points: V3[]; color?: string }
// a box with no matrices drawn in it, for the layers that repeat the first
export type Block = { min: V3; max: V3; label: string }
// `big` is for text that's the subject of its step, like the raw sentence
export type Sign = { at: V3; text: string; side?: Side; big?: boolean }

// how the camera looks at a step: from the left, to see a box's wall and ceiling, or square on, for flat steps
export type View = "box" | "front"
export type Station = {
  id: string
  view: View
  title: string
  // what the step does, in a sentence
  text: string
  // the step's formula, and the same with each matrix's shape
  formula: string
  shapes: string
  // how one output cell is made, under the formula
  cell?: string
  plates: Plate[]
  traces: Trace[]
  blocks: Block[]
  signs: Sign[]
  min: V3
  max: V3
  note?: { to: string; text: string }
  // the heading over the step's learned matrices in the sidebar, if not "Weights"
  weights?: string
  sharedInputs?: Mat[]
}

// a deterministic hash of a matrix's id and a cell, in [0, 1)
const seedOf = (s: string) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261)
const hash = (seed: number, r: number, c: number) => {
  let h = Math.imul(seed ^ Math.imul(r, 374761393), 668265263) ^ Math.imul(c + 1, 2246822519)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
// learned weights look like noise; a token's vector shares some of each column's level with the other tokens
const noise = (id: string) => {
  const s = seedOf(id)
  return (r: number, c: number) => hash(s, r, c)
}
const smooth = (id: string) => {
  const s = seedOf(id)
  return (r: number, c: number) => 0.55 * hash(s, -1, c) + 0.45 * hash(s, r, c)
}

const tok: Axis = { count: N, discrete: true }
const one: Axis = { count: 1, discrete: true }
const num = (count: number): Axis => ({ count })
const mat = (id: string, sym: string, name: string, rows: Axis, cols: Axis, value = smooth(id)): Mat => ({
  id,
  sym,
  name,
  rows,
  cols,
  value,
})
const weight = (id: string, sym: string, name: string, rows: number, cols: number) =>
  mat(id, sym, name, num(rows), num(cols), noise(id))

// the matrices, in the order BERT meets them
const M = {
  eSum: mat("e_sum", "e_{\\text{sum}}", "sum of the embeddings", tok, num(D)),
  normWeights: weight("normWeights", "W_{\\text{LN}}", "LayerNorm weights", 2, D),
  hidden: mat("hidden", "H_0", "normalized embeddings", tok, num(D)),
  ids: {
    ...mat("ids", "\\text{ids}", "the token ids", tok, one, (r) => IDS[r] / VOCAB),
    example: `“${TEXT}” splits into ${TOKENS.map((t) => `“${t}”`).join(", ")}, so the ids are ${IDS.join(", ")}.`,
  },
  Etok: weight("Etok", "E_{\\text{tok}}", "token embedding table", VOCAB, D),
  eTok: mat("eTok", "e_{\\text{tok}}", "token embeddings", tok, num(D)),
  posIds: {
    ...mat("posIds", "\\text{pos}", "the positions", tok, one, (r) => r / POS),
    example: `${TOKENS.map((t) => `“${t}”`).join(", ")} sit at positions ${TOKENS.map((_, i) => i).join(", ")}.`,
  },
  Epos: weight("Epos", "E_{\\text{pos}}", "position embedding table", POS, D),
  ePos: mat("ePos", "e_{\\text{pos}}", "position embeddings", tok, num(D)),
  segIds: {
    ...mat("segIds", "\\text{seg}", "the segments", tok, one, () => 0),
    example: "There's only one sentence, so all four tokens are in sentence A, segment 0.",
  },
  Eseg: weight("Eseg", "E_{\\text{seg}}", "segment embedding table", SEG, D),
  eSeg: mat("eSeg", "e_{\\text{seg}}", "segment embeddings", tok, num(D)),
}

// world length of `count` rows or columns of an axis
export const len = (axis: Axis, count: number) => (axis.discrete ? count * TOKEN : count / UNIT)
const span = (r: Range) => r[1] - r[0]
const fmt = (n: number) => n.toLocaleString("en-US")
const shapeOf = (r: Range, c: Range) => `${fmt(span(r))} × ${fmt(span(c))}`
// a length written beside the edge it measures, a little out from it
const dim = (at: V3, n: number, side: Side): Sign => ({ at, text: fmt(n), side })
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

// a block of `m` and how it's drawn in this step
type Use = { m: Mat; r?: Range; c?: Range; color: string; role: Role; sym?: string }
const full = (a: Axis): Range => [0, a.count]

// a table looked up by id, drawn as one flat plane: rows back from the front edge, columns left to right, its middle
// at depth cz. The ids sit right above the plane's middle, named on their left, and the output right under it, joined by one straight line
// through the middle. The ids and output keep their original scale while the table uses WEIGHT_SCALE.
const DROP = 4 // from the table up to the ids, and down to the output
// a texture can't be much over 16,384 texels a side, so the plane is drawn as pieces this many rows long, flush
const PIECE_ROWS = 8192
function lookup(x0: number, p: { ids: Use; table: Use; out: Use; per: number; cz: number }) {
  const { ids, table, out, cz } = p
  const rows = table.m.rows.count
  const per = p.per
  const width = table.m.cols.count * WEIGHT_SCALE
  const depth = rows * WEIGHT_SCALE
  const z0 = cz + depth / 2 // the table's front edge
  const n = ids.m.rows.count
  const h = n * per // the ids' and the output's depth, a row per token
  const plates: Plate[] = []
  const traces: Trace[] = []
  const signs: Sign[] = []
  for (let r0 = 0; r0 < rows; r0 += PIECE_ROWS) {
    const sg: Range = [r0, Math.min(rows, r0 + PIECE_ROWS)]
    plates.push({
      mat: table.m,
      role: table.role,
      color: table.color,
      r: sg,
      c: full(table.m.cols),
      origin: [x0, 0, z0 - r0 * WEIGHT_SCALE],
      colVec: [width, 0, 0],
      rowVec: [0, 0, -span(sg) * WEIGHT_SCALE],
      seams: { first: r0 > 0, last: sg[1] < rows },
      ...(r0 === 0 && {
        label: { at: [x0 + width + 0.3, 0, z0 - depth / 4], side: "right" as Side, sym: table.sym ?? table.m.sym },
      }),
    })
  }
  // the ids: a strip of n cells, one per token, front to back, right above the middle of the table
  const cx = x0 + width / 2
  const iz = cz + h / 2
  plates.push({
    mat: ids.m,
    role: ids.role,
    color: ids.color,
    r: full(ids.m.rows),
    c: full(ids.m.cols),
    origin: [cx - per / 2, DROP, iz],
    colVec: [per, 0, 0],
    rowVec: [0, 0, -h],
    // its name above it and its length to its right: seen from the front-left the table runs down to the right below
    // it, and labels to its left would sit on the table
    label: { at: [cx - 0.4, DROP, cz], side: "left", sym: ids.sym ?? ids.m.sym },
    dims: [dim([cx + 0.4, DROP, cz], n, "right")],
  })
  // the output, right under the middle of the table, flat like it, a row per token
  const outWidth = out.m.cols.count * per
  const left = cx - outWidth / 2
  const oz = iz
  plates.push({
    mat: out.m,
    role: out.role,
    color: out.color,
    r: full(out.m.rows),
    c: full(out.m.cols),
    origin: [left, -DROP, oz],
    colVec: [outWidth, 0, 0],
    rowVec: [0, 0, -h],
    // its name under its width, not to its right, where the table passes
    label: { at: [cx, -DROP - 2.2, oz], side: "below", sym: out.sym ?? out.m.sym },
    dims: [
      dim([left - 0.15, -DROP, oz - h / 2], n, "left"),
      dim([cx, -DROP - 0.15, oz], out.m.cols.count, "below"),
    ],
  })
  // one straight line through the middle of the table: in from the ids above, out to the output below
  const mid: V3 = [cx, 0, cz]
  traces.push({ points: [[cx, DROP, cz], mid], color: ids.color }, { points: [mid, [cx, -DROP, cz]], color: out.color })
  return { plates, traces, signs, min: [x0, -DROP, z0 - depth] as V3, max: [x0 + width, DROP, z0] as V3 }
}

// the three embedding lookups side by side: token, position and segment. Learned planes share a larger cell size.
const LOOKUP_DEPTH = 48
const EMBEDDING_SCALE = LOOKUP_DEPTH / VOCAB
const WEIGHT_SCALE = EMBEDDING_SCALE * 1.5
const LOOKUP_GAP = 12 // between one table and the next, so the long token table seen slanting doesn't cross the others
function embeddings(x0: number, parts: { ids: Mat; table: Mat; out: Mat; color: string }[]): Built {
  const per = EMBEDDING_SCALE
  let x = x0
  const built = parts.map((q) => {
    const b = lookup(x, { ids: IN(q.ids), table: W(q.table, q.color), out: OUT(q.out), per, cz: -LOOKUP_DEPTH / 2 })
    x = b.max[0] + LOOKUP_GAP
    return b
  })
  return {
    plates: built.flatMap((b) => b.plates),
    traces: built.flatMap((b) => b.traces),
    signs: built.flatMap((b) => b.signs),
    min: [0, 1, 2].map((a) => Math.min(...built.map((b) => b.min[a]))) as V3,
    max: [0, 1, 2].map((a) => Math.max(...built.map((b) => b.max[a]))) as V3,
  }
}

const IN = (m: Mat, extra: Partial<Use> = {}): Use => ({ m, color: EMBED, role: "input", ...extra })
const OUT = (m: Mat, extra: Partial<Use> = {}): Use => ({ m, color: SCORE, role: "output", ...extra })
const W = (m: Mat, color: string, extra: Partial<Use> = {}): Use => ({ m, color, role: "weight", ...extra })

type Built = {
  plates: Plate[]
  traces?: Trace[]
  signs?: Sign[]
  blocks?: Block[]
  min: V3
  max: V3
  view?: View
  gap?: number
}
type Spec = Omit<Station, "plates" | "traces" | "signs" | "blocks" | "min" | "max" | "view"> & {
  build: (x0: number) => Built
}

function embeddingNorm(): Built {
  const z = -LOOKUP_DEPTH / 2
  const weightWidth = D * WEIGHT_SCALE
  const point = (x: number, y: number): V3 => [x, y, z]
  const plate = ({ m, role, color }: Use, y: number, x = 0): Plate => {
    const scale = role === "weight" ? WEIGHT_SCALE : EMBEDDING_SCALE
    const width = m.cols.count * scale
    const depth = m.rows.count * scale
    return {
      mat: m, role, color, r: full(m.rows), c: full(m.cols),
      origin: [x - width / 2, y, z + depth / 2],
      colVec: [width, 0, 0],
      rowVec: [0, 0, -depth],
      label: { at: point(x + width / 2 + 0.3, y), side: "right", sym: m.sym },
      dims: m === M.eSum ? [
        dim(point(x - width / 2 - 0.15, y), m.rows.count, "left"),
        dim([x, y - 0.15, z + depth / 2], m.cols.count, "below"),
      ] : undefined,
    }
  }
  const plus = point(0, -4.5)
  const norm = point(0, -18)
  return {
    view: "box",
    min: point(-weightWidth / 2, -26),
    max: point(weightWidth / 2, 3),
    plates: [
      plate({ m: M.eSum, role: "act", color: WEIGHT }, -12),
      plate(W(M.normWeights, QUERY), norm[1]),
      plate(OUT(M.hidden), -23),
    ],
    signs: [
      { at: plus, text: "⊕", big: true },
    ],
    traces: [
      { points: [plus, point(0, -12)], color: SCORE },
      { points: [point(0, -12), norm], color: EMBED },
      { points: [norm, point(0, -23)], color: SCORE },
    ],
  }
}

const TOKENIZE_DROP = 6 // from the raw sentence down to its array of tokens

const SPECS: Spec[] = [
  {
    id: "text",
    title: "Raw text",
    text: `The input is the sentence “${TEXT}”. It's split into an array of ${N} tokens, and each token gets three numbers: its id, its position and its segment.`,
    formula: `\\text{“${TEXT}”}`,
    shapes: `\\text{${N} tokens: ${TOKENS.join(", ")}}`,
    // at the lookups' depth, a little over the middle one's ids, so it sits right above the ids, pos and seg: the
    // sentence, and under it the array of tokens it's split into
    build: () => {
      const z = -LOOKUP_DEPTH / 2
      return {
        plates: [],
        signs: [
          { at: [0, 0, z], text: `“${TEXT}”`, big: true },
          { at: [0, -TOKENIZE_DROP, z], text: `[${TOKENS.map((t) => `“${t}”`).join(", ")}]`, big: true },
        ],
        min: [-8, -TOKENIZE_DROP - 1, z],
        max: [8, 1, z],
        view: "front",
        gap: 5,
      }
    },
  },
  {
    id: "embed",
    title: "Token, position and segment embeddings",
    text: "Each token gets three rows of 768 numbers, one from each of three tables: its token's row, from a row for each of the 30,522 tokens BERT knows; its position's row, from a row for each position 0 to 511; and its sentence's row, from one row each for sentence A and B. Attention on its own doesn't see word order, which is why the positions get rows.",
    // a line per table, so the formula fits the sidebar
    formula:
      "\\begin{aligned} e_{\\text{tok}} &= E_{\\text{tok}}[\\text{ids}] \\\\ e_{\\text{pos}} &= E_{\\text{pos}}[\\text{pos}] \\\\ e_{\\text{seg}} &= E_{\\text{seg}}[\\text{seg}] \\end{aligned}",
    shapes:
      "\\begin{aligned} [4] \\text{ into } [30{,}522 \\times 768] &\\to [4 \\times 768] \\\\ [4] \\text{ into } [512 \\times 768] &\\to [4 \\times 768] \\\\ [4] \\text{ into } [2 \\times 768] &\\to [4 \\times 768] \\end{aligned}",
    note: { to: "/notes/embeddings", text: "Embeddings" },
    weights: "Embeddings",
    build: (x0) =>
      embeddings(x0, [
        { ids: M.ids, table: M.Etok, out: M.eTok, color: QUERY },
        { ids: M.posIds, table: M.Epos, out: M.ePos, color: KEY },
        { ids: M.segIds, table: M.Eseg, out: M.eSeg, color: VALUE },
      ]),
  },
  {
    id: "embedding-norm",
    sharedInputs: [M.eTok, M.ePos, M.eSeg],
    title: "Add embeddings and apply LayerNorm",
    text: "Add the three embeddings element by element. LayerNorm normalizes each token’s 768 numbers independently. The two rows of the weights matrix hold the learned scale (γ) and shift (β) shared by all four tokens.",
    formula: String.raw`\begin{aligned} e_{\text{sum}} &= e_{\text{tok}} + e_{\text{pos}} + e_{\text{seg}} \\ H_0 &= \operatorname{LayerNorm}(e_{\text{sum}};\gamma,\beta) \end{aligned}`,
    shapes: String.raw`\begin{aligned}e_{\text{sum}},H_0 &: 4 \times 768 \\ W_{\text{LN}} &: 2 \times 768\end{aligned}`,
    build: embeddingNorm,
  },
]

// move a built step by d: its plates, labels, lines, signs, blocks and extent
function shift(b: Built, d: V3): Built {
  const m = (v: V3) => add(v, d)
  return {
    ...b,
    plates: b.plates.map((p) => ({
      ...p,
      origin: m(p.origin),
      label: p.label && { ...p.label, at: m(p.label.at) },
      dims: p.dims?.map((g) => ({ ...g, at: m(g.at) })),
    })),
    traces: b.traces?.map((t) => ({ ...t, points: t.points.map(m) })),
    signs: b.signs?.map((g) => ({ ...g, at: m(g.at) })),
    blocks: b.blocks?.map((k) => ({ ...k, min: m(k.min), max: m(k.max) })),
    min: m(b.min),
    max: m(b.max),
  }
}

// stack the steps top to bottom, each one centred left to right, its top STATION_GAP below the last one's bottom
export const STATIONS: Station[] = (() => {
  let y = 0
  return SPECS.map(({ build, ...rest }) => {
    const at = build(0)
    const built = shift(at, [-(at.min[0] + at.max[0]) / 2, y - at.max[1], 0])
    y = built.min[1] - (built.gap ?? STATION_GAP)
    return {
      ...rest,
      view: built.view ?? "box",
      plates: built.plates,
      traces: built.traces ?? [],
      signs: built.signs ?? [],
      blocks: built.blocks ?? [],
      min: built.min,
      max: built.max,
    }
  })
})()

// the scene's extent, for the overview
export const SCENE_MIN: V3 = [0, 1, 2].map((a) => Math.min(...STATIONS.map((s) => s.min[a]))) as V3
export const SCENE_MAX: V3 = [0, 1, 2].map((a) => Math.max(...STATIONS.map((s) => s.max[a]))) as V3

// where each matrix in a step comes from, or goes next: an input's earlier step, or an output's later one
export type Link = { mat: Mat; role: Role; color: string; params?: number; from?: number; to?: number }
const madeIn = (id: string) =>
  STATIONS.findIndex((s) => s.plates.some((p) => p.mat.id === id && (p.role === "output" || p.role === "act")))
const usedAfter = (id: string, i: number) =>
  STATIONS.findIndex((s, j) => j > i && (s.sharedInputs?.some((m) => m.id === id) || s.plates.some((p) => p.mat.id === id && p.role === "input")))
// the matrices of step i, once each, in the order they're drawn
export function linksOf(i: number): Link[] {
  const seen = new Map<string, Link>()
  for (const mat of STATIONS[i].sharedInputs ?? []) {
    seen.set(mat.id, { mat, role: "input", color: EMBED, from: madeIn(mat.id) })
  }
  for (const p of STATIONS[i].plates) {
    if (seen.has(p.mat.id)) continue
    const l: Link = { mat: p.mat, role: p.role, color: p.color }
    if (p.role === "weight") l.params = p.mat.rows.count * p.mat.cols.count
    if (p.role === "input") {
      const f = madeIn(p.mat.id)
      if (f >= 0 && f !== i) l.from = f
    } else if (p.role !== "weight") {
      const t = usedAfter(p.mat.id, i)
      if (t >= 0) l.to = t
    }
    seen.set(p.mat.id, l)
  }
  return [...seen.values()]
}
export const plateCenter = (p: Plate): V3 =>
  add(p.origin, add(p.colVec.map((v) => v / 2) as V3, p.rowVec.map((v) => v / 2) as V3))

// the raw text's dashed lines: from the sentence down to its array of tokens, and from the array down to each
// lookup's ids: the token ids, positions and segments
const TEXT_STEP = STATIONS.findIndex((s) => s.id === "text")
const EMBED_STEP = STATIONS.findIndex((s) => s.id === "embed")
// Connect the original lookup outputs after both steps have been placed in world coordinates.
const norm = STATIONS.find((s) => s.id === "embedding-norm")!
for (const mat of norm.sharedInputs!) {
  const output = STATIONS[EMBED_STEP].plates.find((p) => p.mat === mat)!
  norm.traces.push({ points: [plateCenter(output), norm.signs[0].at], color: EMBED })
}

const [SENTENCE, ARRAY] = STATIONS[TEXT_STEP].signs.map((g) => g.at)
export const TEXT_LINKS = {
  from: TEXT_STEP,
  to: EMBED_STEP,
  lines: [
    { start: SENTENCE, end: ARRAY },
    ...["ids", "posIds", "segIds"].map((id) => ({
      start: ARRAY,
      end: plateCenter(STATIONS[EMBED_STEP].plates.find((p) => p.mat.id === id)!),
    })),
  ],
}

export const shape = (m: Mat) => shapeOf(full(m.rows), full(m.cols))
export { add as addV3 }

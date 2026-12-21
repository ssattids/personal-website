// The 3D BERT explorer's model: every matrix BERT-base multiplies on its way from token ids to the pooled vector,
// and where each one sits in the scene. Shapes are to scale: one world unit is 64 numbers, so a head's 64-wide
// query is one unit, the 768-wide hidden size twelve, and the input's P = 512 tokens eight. Only heads are counted, not
// scaled: each is a slice HEAD_DEPTH deep.
//
// Attention out and the feed-forward network stand facing the camera: the weights, their bias right under them and
// the output under that, with the input's line coming into the middle of the weights' top. The pooler is a matrix
// product drawn as a box: the left matrix on the left wall, the right matrix on the ceiling, the product just under
// the box. The two share the box's depth, the inner dimension, so each output cell sits under the end of the line
// through the box where its row and its column meet.

// the colours: data brown (DATA, below); weights in the parameters note's colours, as each step sets them, except the
// query, key and value weights, purple, orange and blue as in the attention note, and attention out's, pink
export const EMBED = "oklch(0.74 0.15 150)"
export const QUERY = "oklch(0.7 0.17 300)"
export const KEY = "oklch(0.74 0.16 55)"
export const VALUE = "oklch(0.7 0.14 240)"
export const SCORE = "oklch(0.72 0.17 350)"
export const WEIGHT = "oklch(0.85 0.16 95)"
// every matrix of data flowing through the network, and the lines carrying it, brown; weights keep their own colours
export const DATA = "oklch(0.6 0.08 60)"
// the embedding tables, red: a colour of their own, apart from the data's brown and the other weights' colours
export const TABLE = "oklch(0.64 0.2 25)"
// the feed-forward network teal, as in the parameters note; the pooler green, not the parameters note's orange, which
// the key weights have here
export const FFN = "oklch(0.78 0.12 190)"
export const POOL = "oklch(0.74 0.15 150)"
// LayerNorm's γ and β, grey as in the parameters note
export const NORM = "oklch(0.7 0 0)"

export const UNIT = 64 // numbers per world unit
const HEAD_DEPTH = 0.5 // world units per head, front to back
const STATION_GAP = 9 // between one step and the next

// The input, as BERT-base-uncased's tokenizer gives it when it pads to the longest input BERT reads, P = 512 tokens:
// [CLS] in front, [SEP] after the sentence, then [PAD] the rest of the way. Every token matrix has P rows.
const TEXT = "my dog is great"
const P = 512
const WORDS = ["[CLS]", "my", "dog", "is", "great", "[SEP]"]
const WORD_IDS = [101, 2026, 3899, 2003, 2307, 102]
const PADS = P - WORDS.length
const idOf = (r: number) => (r < WORD_IDS.length ? WORD_IDS[r] : 0) // [PAD]'s id is 0
const D = 768
const HEADS = 12
const HEAD_DIM = D / HEADS
// queries purple, keys orange and values blue, as in the attention note; each one's bias takes its weights' colour
const PROJECTIONS = [
  { symbol: "Q", name: "query", color: QUERY },
  { symbol: "K", name: "key", color: KEY },
  { symbol: "V", name: "value", color: VALUE },
]
const PER_HEAD = PROJECTIONS.length * (D * HEAD_DIM + HEAD_DIM)
// one encoder layer's parameters: Q, K and V for every head, attention out, feed-forward up and down, two LayerNorms
const LAYER_PARAMS = HEADS * PER_HEAD + (D * D + D) + (D * 4 * D + 4 * D) + (4 * D * D + D) + 2 * (2 * D)
const FF = 4 * D // the feed-forward network's width, 3,072
const VOCAB = 30522
const SEG = 2

export type V3 = [number, number, number]
export type Range = [number, number]
// an axis of a matrix, drawn to scale: `count` numbers long, 1/64 of a unit each
export type Axis = { count: number }
export type Mat = {
  id: string
  heads?: number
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
  // Stacked heads extend equally in front of and behind the plane.
  depth?: number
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
// a see-through grey plane where the drawing changes scale, flat at min's height, its lines written off its front-left corner
export type ScalePlane = { min: V3; max: V3; lines: string[] }
// `big` is for text that's the subject of its step, like the raw sentence; `input` is for text that is the input
// itself, the raw sentence and its tokens, not a label on the drawing, so it shows whatever text or matrices are on
export type Sign = { at: V3; text: string; side?: Side; big?: boolean; input?: boolean }

// how the camera looks at a step: from the left, to see a box's wall and ceiling, or square on, for flat steps
export type View = "box" | "front" | "product"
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
  planes: ScalePlane[]
  joins: { mat: Mat; to: V3 }[]
  min: V3
  max: V3
  note?: { to: string; text: string }
  // the heading over the step's learned matrices in the sidebar, if not "Weights"
  weights?: string
  sharedInputs?: Mat[]
  heads?: number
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

const num = (count: number): Axis => ({ count })
const tok = num(P)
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

// a bias: one row of numbers, to scale like any other, so a thin strip next to its weights
const vector = (id: string, sym: string, name: string, cols: number) => mat(id, sym, name, num(1), num(cols), noise(id))
// a LayerNorm's scale γ and shift β, two rows of numbers, to scale like a bias
const pair = (id: string, sym: string, name: string) => mat(id, sym, name, num(2), num(D), noise(id))

// the matrices, in the order BERT meets them
// a lookup's output: the rows its ids pick from the table, so every [PAD] token gets the same row
const picked = (table: Mat, rowOf: (r: number) => number) => (r: number, c: number) => table.value(rowOf(r), c)
const Etok = weight("Etok", "E_{\\text{tok}}", "token embedding table", VOCAB, D)
const Epos = weight("Epos", "E_{\\text{pos}}", "position embedding table", P, D)
const Eseg = weight("Eseg", "E_{\\text{seg}}", "segment embedding table", SEG, D)

const M = {
  eSum: mat("e_sum", "e_{\\text{sum}}", "sum of the embeddings", tok, num(D)),
  // two rows, the scale γ and the shift β, to scale like a bias; named as in the parameters note
  normWeights: mat("normWeights", "\\gamma_1, \\beta_1", "LayerNorm scale and shift", num(2), num(D), noise("normWeights")),
  xIn: mat("xIn", "X_{\\text{in}}", "the layer's input, the normalized embeddings", tok, num(D)),
  ids: {
    ...mat("ids", "\\text{ids}", "the token ids", tok, num(1), (r) => idOf(r) / VOCAB),
    example: `${WORDS.join(", ")} have ids ${WORD_IDS.join(", ")}; the ${PADS} [PAD] tokens after them are all 0.`,
  },
  Etok,
  eTok: mat("eTok", "e_{\\text{tok}}", "token embeddings", tok, num(D), picked(Etok, idOf)),
  posIds: {
    ...mat("posIds", "\\text{pos}", "the positions", tok, num(1), (r) => r / P),
    example: `The ${P} tokens sit at positions 0 to ${P - 1}, [CLS] at 0, “my” at 1 and so on, so they pick every row.`,
  },
  Epos,
  ePos: mat("ePos", "e_{\\text{pos}}", "position embeddings", tok, num(D), picked(Epos, (r) => r)),
  segIds: {
    ...mat("segIds", "\\text{seg}", "the segments", tok, num(1), () => 0),
    example: `There's only one sentence, so all ${P} tokens are in sentence A, segment 0.`,
  },
  Eseg,
  eSeg: mat("eSeg", "e_{\\text{seg}}", "segment embeddings", tok, num(D), picked(Eseg, () => 0)),
  // the rest of the first encoder layer, named as in the parameters note where it names them
  heads: mat("heads", "Z", "the 12 heads' outputs, joined end to end", tok, num(D)),
  Wo: weight("Wo", "W_O", "attention out weights", D, D),
  bo: vector("bo", "b_O", "attention out bias", D),
  attn: mat("attn", "A", "attention's output", tok, num(D)),
  sum1: mat("sum1", "S_1", "the layer's input plus attention's output", tok, num(D)),
  norm1: pair("norm1", "\\gamma_2, \\beta_2", "LayerNorm scale and shift, after attention"),
  xMid: mat("xMid", "X_{\\text{mid}}", "halfway through the layer, normalized after attention", tok, num(D)),
  W1: weight("W1", "W_1", "feed-forward up weights", D, FF),
  b1: vector("b1", "b_1", "feed-forward up bias", FF),
  gelu: mat("gelu", "H", "the feed-forward network's hidden layer, after the GELU", tok, num(FF)),
  W2: weight("W2", "W_2", "feed-forward down weights", FF, D),
  b2: vector("b2", "b_2", "feed-forward down bias", D),
  ffn: mat("ffn", "U", "the feed-forward network's output", tok, num(D)),
  sum2: mat("sum2", "S_2", "the halfway vectors plus the feed-forward output", tok, num(D)),
  norm2: pair("norm2", "\\gamma_3, \\beta_3", "LayerNorm scale and shift, after the feed-forward network"),
  xOut: mat("xOut", "X_{\\text{out}}", "the first layer's output", tok, num(D)),
  // the pooler reads one token's vector: [CLS]'s, the first row, after all 12 layers
  cls: mat("cls", "x_{\\text{[CLS]}}", "the [CLS] token's vector out of the last layer, layer 12", num(1), num(D)),
  Wpool: weight("Wpool", "W_{\\text{pool}}", "pooler weights", D, D),
  bpool: vector("bpool", "b_{\\text{pool}}", "pooler bias", D),
  pooled: mat("pooled", "p", "the pooled vector", num(1), num(D)),
}

// world length of `count` rows or columns
const len = (count: number) => count / UNIT
const span = (r: Range) => r[1] - r[0]
const fmt = (n: number) => n.toLocaleString("en-US")
const shapeOf = (r: Range, c: Range) => `${fmt(span(r))} × ${fmt(span(c))}`
// a length written beside the edge it measures, a little out from it
const dim = (at: V3, n: number, side: Side): Sign => ({ at, text: fmt(n), side })
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

// a block of `m` and how it's drawn in this step
type Use = { m: Mat; r?: Range; c?: Range; color: string; role: Role; sym?: string }
const full = (a: Axis): Range => [0, a.count]

// Two scales. The embedding tables are far too long for the note's scale of 64 numbers a unit: the token table alone
// would be 477 units deep. So the tables, and the ids that pick their rows, are drawn at TABLE_SCALE, 512 numbers a
// unit. Everything from the tables' outputs on is back at the note's scale (`len`: 64 numbers a unit, a token half a
// unit), 8 times bigger. A grey plane between the tables and their outputs marks the change.
const TABLE_UNIT = 512 // numbers per world unit, above the scale plane
const TABLE_SCALE = 1 / TABLE_UNIT
const ZOOM = TABLE_UNIT / UNIT
const LOOKUP_DEPTH = VOCAB * TABLE_SCALE // the token table's depth; every step sits at its middle depth
const MID_Z = -LOOKUP_DEPTH / 2
// a matrix's width and height at the note's scale
const sizeOf = (m: Mat): [number, number] => [len(m.cols.count), len(m.rows.count)]

// a matrix at the note's scale, standing up to face the camera at the lookups' middle depth: rows down, columns
// across, its top edge's middle at (x, y). Named on its right; its height on its left and its width under it, a
// quarter of the way in, clear of a line leaving its middle.
function standing({ m, role, color, sym }: Use, x: number, y: number): Plate {
  const [w, h] = sizeOf(m)
  const left = x - w / 2
  return {
    mat: m,
    role,
    color,
    r: full(m.rows),
    c: full(m.cols),
    origin: [left, y, MID_Z],
    colVec: [w, 0, 0],
    rowVec: [0, -h, 0],
    label: { at: [left + w + 0.3, y - h / 2, MID_Z], side: "right", sym: sym ?? m.sym },
    dims: [dim([left - 0.15, y - h / 2, MID_Z], m.rows.count, "left"), dim([left + w / 4, y - h - 0.15, MID_Z], m.cols.count, "below")],
  }
}

// a table looked up by id, drawn as one flat plane at TABLE_SCALE: rows back from the front edge, columns left to
// right, its middle at depth MID_Z. The ids sit right above the plane's middle, named on their left; one straight line
// runs from them down through the middle, past the scale plane, to the output, which stands at the note's scale.
const DROP = 4 // from the table up to the ids
// The scale plane sits SCALE_Y under the tables. Seen from a little above, its front edge looks about 3 units lower
// than its middle, so the outputs start OUT_DROP down, clear of it.
const SCALE_Y = -2.5
const OUT_DROP = 7
// a texture can't be much over 16,384 texels a side, so the plane is drawn as pieces this many rows long, flush
const PIECE_ROWS = 8192
function lookup(cx: number, p: { ids: Use; table: Use; out: Use }) {
  const { ids, table, out } = p
  const rows = table.m.rows.count
  const width = table.m.cols.count * TABLE_SCALE
  const depth = rows * TABLE_SCALE
  const x0 = cx - width / 2
  const z0 = MID_Z + depth / 2 // the table's front edge
  const n = ids.m.rows.count
  const h = n * TABLE_SCALE // the ids' depth, a row per token
  const plates: Plate[] = []
  const traces: Trace[] = []
  for (let r0 = 0; r0 < rows; r0 += PIECE_ROWS) {
    const sg: Range = [r0, Math.min(rows, r0 + PIECE_ROWS)]
    plates.push({
      mat: table.m,
      role: table.role,
      color: table.color,
      r: sg,
      c: full(table.m.cols),
      origin: [x0, 0, z0 - r0 * TABLE_SCALE],
      colVec: [width, 0, 0],
      rowVec: [0, 0, -span(sg) * TABLE_SCALE],
      seams: { first: r0 > 0, last: sg[1] < rows },
      ...(r0 === 0 && {
        label: { at: [x0 + width + 0.3, 0, z0 - depth / 4], side: "right" as Side, sym: table.sym ?? table.m.sym },
      }),
    })
  }
  // the ids: a strip of n cells, one per token, front to back, right above the middle of the table, at the table's scale
  plates.push({
    mat: ids.m,
    role: ids.role,
    color: ids.color,
    r: full(ids.m.rows),
    c: full(ids.m.cols),
    origin: [cx - TABLE_SCALE / 2, DROP, MID_Z + h / 2],
    colVec: [TABLE_SCALE, 0, 0],
    rowVec: [0, 0, -h],
    // its name above it and its length to its right: seen from the front-left the table runs down to the right below
    // it, and labels to its left would sit on the table
    label: { at: [cx - 0.4, DROP, MID_Z], side: "left", sym: ids.sym ?? ids.m.sym },
    dims: [dim([cx + 0.4, DROP, MID_Z], n, "right")],
  })
  const output = standing(out, cx, -OUT_DROP)
  plates.push(output)
  const [w, oh] = sizeOf(out.m)
  // one straight line through the middle of the table: in from the ids above, out to the output below
  const mid: V3 = [cx, 0, MID_Z]
  traces.push({ points: [[cx, DROP, MID_Z], mid], color: ids.color }, { points: [mid, [cx, -OUT_DROP, MID_Z]], color: out.color })
  return {
    plates,
    traces,
    min: [Math.min(x0, cx - w / 2), -OUT_DROP - oh, z0 - depth] as V3,
    max: [Math.max(x0 + width, cx + w / 2), DROP, z0] as V3,
  }
}

// the three embedding lookups side by side: token, position and segment, their outputs LOOKUP_PITCH apart, which
// leaves room between the 12-unit-wide outputs for their names and sizes
const LOOKUP_PITCH = 24
function embeddings(parts: { ids: Mat; table: Mat; out: Mat; color: string }[]): Built {
  const built = parts.map((q, k) =>
    lookup((k - (parts.length - 1) / 2) * LOOKUP_PITCH, { ids: IN(q.ids), table: W(q.table, q.color), out: OUT(q.out) }),
  )
  const lo = [0, 1, 2].map((a) => Math.min(...built.map((b) => b.min[a]))) as V3
  const hi = [0, 1, 2].map((a) => Math.max(...built.map((b) => b.max[a]))) as V3
  // the scale plane: under every table and a little past their ends, its two scales written off its front-left corner
  const plane: ScalePlane = {
    min: [lo[0] - 1, SCALE_Y, lo[2] - 1],
    max: [hi[0] + 1, SCALE_Y, hi[2] + 1],
    lines: [`↑ ${TABLE_UNIT} numbers a unit`, `scale ×${ZOOM}`, `↓ ${UNIT} numbers a unit`],
  }
  return {
    plates: built.flatMap((b) => b.plates),
    traces: built.flatMap((b) => b.traces),
    planes: [plane],
    min: [plane.min[0], lo[1], plane.min[2]],
    max: [plane.max[0], hi[1], plane.max[2]],
  }
}

const IN = (m: Mat, extra: Partial<Use> = {}): Use => ({ m, color: DATA, role: "input", ...extra })
const OUT = (m: Mat, extra: Partial<Use> = {}): Use => ({ m, color: DATA, role: "output", ...extra })
const W = (m: Mat, color: string, extra: Partial<Use> = {}): Use => ({ m, color, role: "weight", ...extra })

type Built = {
  plates: Plate[]
  traces?: Trace[]
  signs?: Sign[]
  blocks?: Block[]
  planes?: ScalePlane[]
  // matrices made in an earlier step and used here without being drawn again: a line runs from each to `to`
  joins?: { mat: Mat; to: V3 }[]
  min: V3
  max: V3
  view?: View
  gap?: number
}
type Spec = Omit<Station, "plates" | "traces" | "signs" | "blocks" | "planes" | "joins" | "min" | "max" | "view"> & {
  build: () => Built
}

// The gaps every step keeps, so weights and the outputs they make sit the same distance apart throughout: from
// weights down to their bias, right under them like one more row; from the weights, or their bias, down to the output;
// and from ⊕ down to the sum. Nothing is written in the first two, so they can be tight.
const BIAS_GAP = 0.8
const OUT_GAP = 1.5
const ADD_GAP = 3
// A LayerNorm's γ and β sit halfway between the sum going in and the normalized vectors coming out, the gap above them
// the same as the gap under. The sum and the output stay as far apart as a step's gap and OUT_GAP put them.
const NORM_GAP = (STATION_GAP + OUT_GAP) / 2

// X_in comes in from step 4 at the top. Under it, one solid per weight tensor: columns run across, rows down and heads front to
// back, each head counted, HEAD_DEPTH deep. Each slice reads all of X_in, so its 768 rows are shared by all
// heads. All at the note's scale.
function projections(): Built {
  const z = MID_Z
  // far enough apart that the 6-deep stacks, seen from the front-left, don't overlap, with room for their names
  const pitch = 7
  const point = (x: number, y: number): V3 => [x, y, z]
  // X_in isn't drawn again: its line runs from step 4 down to the fork over the three stacks
  const fork = 0
  const weightY = fork - 1.5
  const height = len(D)
  const biasY = weightY - height - BIAS_GAP
  const resultY = biasY - len(1) - OUT_GAP
  const plates: Plate[] = []
  const traces: Trace[] = [{ points: [point(-pitch, fork), point(pitch, fork)], color: DATA }]
  PROJECTIONS.forEach(({ symbol, name, color }, i) => {
    const x = (i - 1) * pitch
    const stack = ({ m, role, color, sym }: Use, y: number) => {
      const [w, h] = sizeOf(m)
      plates.push({
        mat: { ...m, heads: HEADS },
        role,
        color,
        r: full(m.rows),
        c: full(m.cols),
        origin: point(x - w / 2, y),
        colVec: [w, 0, 0],
        rowVec: [0, -h, 0],
        depth: HEADS * HEAD_DEPTH,
        label: { at: point(x + w / 2 + 0.1, y - h / 2), side: "right", sym: sym ?? m.sym },
      })
    }
    const projection = weight("W_" + symbol, "W_" + symbol, name + " weights", D, HEAD_DIM)
    const bias = mat("b_" + symbol, "b_" + symbol, name + " bias", num(1), num(HEAD_DIM), noise("b_" + symbol))
    stack(W(projection, color), weightY)
    stack(W(bias, color, { sym: "+" + bias.sym }), biasY)
    stack(OUT(mat(symbol, symbol, name + " vectors", tok, num(HEAD_DIM))), resultY)
    traces.push(
      { points: [point(x, fork), point(x, weightY)], color: DATA },
      { points: [point(x, weightY - height), point(x, resultY)], color: DATA },
    )
  })
  const halfDepth = (HEADS * HEAD_DEPTH) / 2
  return {
    plates,
    traces,
    joins: [{ mat: M.xIn, to: point(0, fork) }],
    min: [-pitch - 0.5, resultY - len(P), z - halfDepth],
    max: [pitch + 0.5, 0, z + halfDepth],
  }
}

// A matrix product drawn as a box, as "Reading a box" describes, at the note's scale: the left matrix x on the left
// wall, its rows down and its columns running back; the right matrix w on the ceiling, its rows running back and its
// columns across. The two share the box's depth, the inner length, so the lines along a row and a column meet on the
// front face, over that cell of the output; the bright lines trace one such cell. As in the other steps, the bias, if
// any, is a row BIAS_GAP under the box's front face, added to every token, and the product stands OUT_GAP under that,
// with a line pointing down to it from the box. The box's front top-left corner is at x = 0, y = 0, and the box is
// centred on the lookups' middle depth.
function product(x: Use, w: Use, out: Use, bias?: Use): Built {
  const [ow, oh] = sizeOf(out.m)
  const k = w.m.rows.count
  const depth = len(k)
  const front = MID_Z + depth / 2
  const back = front - depth
  const bh = bias ? sizeOf(bias.m)[1] : 0
  const biasY = -oh - BIAS_GAP // the bias's top
  const drop = (bias ? -biasY + bh : oh) + OUT_GAP // the output's top
  const plates: Plate[] = [
    {
      mat: x.m,
      role: x.role,
      color: x.color,
      r: full(x.m.rows),
      c: full(x.m.cols),
      origin: [0, 0, back],
      colVec: [0, 0, depth],
      rowVec: [0, -oh, 0],
      label: { at: [-0.3, -oh / 2, MID_Z], side: "left", sym: x.sym ?? x.m.sym },
      // its length under its front quarter, clear of its name
      dims: [dim([0, -oh - 0.15, back + depth * 0.8], k, "below")],
    },
    {
      mat: w.m,
      role: w.role,
      color: w.color,
      r: full(w.m.rows),
      c: full(w.m.cols),
      origin: [0, 0, back],
      colVec: [ow, 0, 0],
      rowVec: [0, 0, depth],
      label: { at: [ow / 2, 0.2, back], side: "above", sym: w.sym ?? w.m.sym },
      dims: [dim([ow + 0.3, 0, MID_Z], k, "right"), dim([ow / 2, 0.15, front], w.m.cols.count, "above")],
    },
    {
      mat: out.m,
      role: out.role,
      color: out.color,
      r: full(out.m.rows),
      c: full(out.m.cols),
      origin: [0, -drop, front],
      colVec: [ow, 0, 0],
      rowVec: [0, -oh, 0],
      label: { at: [ow + 0.3, -drop - oh / 2, front], side: "right", sym: out.sym ?? out.m.sym },
      dims: [dim([-0.15, -drop - oh / 2, front], out.m.rows.count, "left")],
    },
  ]
  if (bias) {
    plates.push({
      mat: bias.m,
      role: bias.role,
      color: bias.color,
      r: full(bias.m.rows),
      c: full(bias.m.cols),
      origin: [0, biasY, front],
      colVec: [ow, 0, 0],
      rowVec: [0, -bh, 0],
      label: { at: [ow + 0.3, biasY - bh / 2, front], side: "right", sym: "+" + (bias.sym ?? bias.m.sym) },
      dims: [dim([-0.15, biasY - bh / 2, front], bias.m.rows.count, "left")],
    })
  }
  // one cell: a row of x a third of the way down the wall and a column of w a third of the way across the ceiling meet
  // on the front face; and the box points down at the output, from the middle of its bottom edge to the middle of the
  // output's top
  const row = Math.floor(out.m.rows.count / 3)
  const col = Math.floor(out.m.cols.count / 3)
  const ry = -len(row) - len(1) / 2
  const cx = len(col) + len(1) / 2
  const traces: Trace[] = [
    { points: [[0, ry, back], [0, ry, front]], color: x.color },
    { points: [[cx, 0, back], [cx, 0, front]], color: w.color },
    { points: [[0, ry, front], [cx, ry, front]], color: out.color },
    { points: [[cx, 0, front], [cx, ry, front]], color: out.color },
    { points: [[ow / 2, -oh, front], [ow / 2, -drop, front]], color: out.color },
  ]
  // Seen from above, the box's back edge looks higher than its front and its front lower, by about half of half its
  // depth each way; the step keeps that much room above and below, so deep boxes don't cover their neighbours.
  const lean = (depth / 2) * 0.5
  return {
    view: "product",
    plates,
    traces,
    min: [0, -drop - oh - lean, back],
    max: [ow, lean, front],
  }
}

// Weights applied to every token, standing like step 5's weights: w facing the camera, its rows down and its columns
// across; its bias b, if any, BIAS_GAP under it, like one more row; and the output outGap under that, as wide as w.
// The input isn't drawn again: its line, from where it was made, lands on the middle of w's top, and a line runs from
// w's bottom down to the output. Attention out's input, the heads' outputs, isn't drawn at all; its line comes from V.
function linear(w: Use, b: Use | undefined, out: Use, input?: Mat, outGap = OUT_GAP): Built {
  const point = (x: number, y: number): V3 => [x, y, MID_Z]
  const [ww, wh] = sizeOf(w.m)
  const biasY = -wh - BIAS_GAP
  const bh = b ? sizeOf(b.m)[1] : 0
  const outY = (b ? biasY - bh : -wh) - outGap
  const [, oh] = sizeOf(out.m)
  const left = -ww / 2
  // each one's rows on its left; w's columns above it, a quarter of the way in, clear of the line coming in; the
  // output's columns under it; b's columns, the same as w's, aren't labelled again
  const weights = {
    ...standing(w, 0, 0),
    dims: [dim(point(left - 0.15, -wh / 2), w.m.rows.count, "left"), dim(point(left + ww / 4, 0.15), w.m.cols.count, "above")],
  }
  const bias = b && {
    ...standing({ ...b, sym: "+" + (b.sym ?? b.m.sym) }, 0, biasY),
    dims: [dim(point(left - 0.15, biasY - bh / 2), b.m.rows.count, "left")],
  }
  return {
    plates: [weights, ...(bias ? [bias] : []), standing(out, 0, outY)],
    joins: input && [{ mat: input, to: point(0, 0) }],
    traces: [{ points: [point(0, -wh), point(0, outY)], color: DATA }],
    min: point(left, outY - oh),
    max: point(-left, 0),
  }
}

// An add: the inputs aren't drawn again, their lines run from where they were made into ⊕, a residual coming round
// from an earlier step on the left; their sum stands under it. Every add is followed by a LayerNorm, which starts
// NORM_GAP under the sum, so the LayerNorm's γ and β sit halfway between the sum and what comes out.
function addition(inputs: Mat[], sum: Mat): Built {
  const point = (x: number, y: number): V3 => [x, y, MID_Z]
  const plus = point(0, 0)
  const sumY = -ADD_GAP
  const [w, sumH] = sizeOf(sum)
  return {
    gap: NORM_GAP,
    plates: [standing(OUT(sum), 0, sumY)],
    signs: [{ at: plus, text: "⊕", big: true }],
    joins: inputs.map((m) => ({ mat: m, to: plus })),
    traces: [{ points: [plus, point(0, sumY)], color: DATA }],
    min: point(-w / 2, sumY - sumH),
    max: point(w / 2, 0),
  }
}

// A LayerNorm, standing like attention out: the sum isn't drawn again, its line runs from the add above into γ and β,
// grey, and the normalized vectors stand under them, `outGap` down
const layerNorm = (input: Mat, weights: Mat, out: Mat, outGap = OUT_GAP) =>
  linear(W(weights, NORM), undefined, OUT(out), input, outGap)

// The pooler: layers 2 to 12, each the same as layer 1 with weights of its own, drawn as one box with nothing in it;
// then the [CLS] token's final vector into W_pool, and the pooled vector out.
const LAYERS = 12
const LAYERS_H = 5 // the box standing for layers 2 to 12
function pooler(): Built {
  const box = product(IN(M.cls), W(M.Wpool, POOL), OUT(M.pooled), W(M.bpool, POOL))
  const [ow] = sizeOf(M.pooled)
  const top = 2 + LAYERS_H + 4 // the layers' box sits this far above the pooler's
  const moved = shift(box, [0, -top, 0])
  const block: Block = {
    min: [0, -2 - LAYERS_H, MID_Z - 1],
    max: [ow, -2, MID_Z + 1],
    label: `layers 2 to ${LAYERS}`,
  }
  const mid = (block.min[0] + block.max[0]) / 2
  return {
    ...moved,
    blocks: [block],
    traces: [
      ...(moved.traces ?? []),
      // into the layers' box from above, and out of it down onto the wall, where the [CLS] token's vector comes in
      { points: [[mid, 0, MID_Z], [mid, block.max[1], MID_Z]], color: DATA },
      { points: [[mid, block.min[1], MID_Z], [0, -top, MID_Z]], color: DATA },
    ],
    min: [0, moved.min[1], moved.min[2]],
    max: [ow, 0, moved.max[2]],
  }
}

const TOKENIZE_DROP = 6 // from the raw sentence down to its array of tokens

const SPECS: Spec[] = [
  {
    id: "text",
    title: "Raw text",
    text: `The input is the sentence “${TEXT}”. The tokenizer splits it into ${WORDS.length - 2} tokens, puts [CLS] in front and [SEP] after, and pads it with [PAD] up to ${P} tokens, the longest input BERT reads. Attention is told to skip the [PAD] tokens. Each token gets three numbers: its id, its position and its segment.`,
    formula: `\\text{“${TEXT}”}`,
    shapes: String.raw`\begin{aligned} &\text{${WORDS.join(", ")}} \\ &+ ${PADS} \times \text{[PAD]} = ${P} \text{ tokens} \end{aligned}`,
    // at the lookups' depth, a little over the middle one's ids, so it sits right above the ids, pos and seg: the
    // sentence, and under it the array of tokens it's split into
    build: () => {
      const z = MID_Z
      return {
        plates: [],
        signs: [
          { at: [0, 0, z], text: `“${TEXT}”`, big: true, input: true },
          { at: [0, -TOKENIZE_DROP, z], text: `[${[...WORDS, "[PAD]"].map((t) => `“${t}”`).join(", ")}, …, “[PAD]”]`, big: true, input: true },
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
      "\\begin{aligned} [512] \\text{ into } [30{,}522 \\times 768] &\\to [512 \\times 768] \\\\ [512] \\text{ into } [512 \\times 768] &\\to [512 \\times 768] \\\\ [512] \\text{ into } [2 \\times 768] &\\to [512 \\times 768] \\end{aligned}",
    note: { to: "/notes/embeddings", text: "Embeddings" },
    weights: "Embeddings",
    build: () =>
      embeddings([
        { ids: M.ids, table: M.Etok, out: M.eTok, color: TABLE },
        { ids: M.posIds, table: M.Epos, out: M.ePos, color: TABLE },
        { ids: M.segIds, table: M.Eseg, out: M.eSeg, color: TABLE },
      ]),
  },
  {
    id: "add-embeddings",
    title: "Add the embeddings",
    text: `Add each token's three rows element by element, giving one row of ${D} numbers per token. The add has no weights, so it adds no parameters.`,
    formula: String.raw`e_{\text{sum}} = e_{\text{tok}} + e_{\text{pos}} + e_{\text{seg}}`,
    shapes: String.raw`e_{\text{tok}}, e_{\text{pos}}, e_{\text{seg}}, e_{\text{sum}} : 512 \times 768`,
    build: () => addition([M.eTok, M.ePos, M.eSeg], M.eSum),
  },
  {
    id: "embedding-norm",
    title: "LayerNorm on the embeddings",
    text: `LayerNorm rescales each token's ${D} numbers to mean 0 and variance 1, which keeps training stable, then applies a learned scale γ₁ and shift β₁, one of each for every one of the ${D} numbers, shared by all ${P} tokens: ${fmt(2 * D)} parameters.`,
    formula: String.raw`X_{\text{in}} = \operatorname{LayerNorm}(e_{\text{sum}};\gamma_1,\beta_1)`,
    shapes: String.raw`\begin{aligned} e_{\text{sum}}, X_{\text{in}} &: 512 \times 768 \\ \gamma_1, \beta_1 &: 2 \times 768 \end{aligned}`,
    build: () => layerNorm(M.eSum, M.normWeights, M.xIn, NORM_GAP),
  },
  {
    id: "qkv",
    title: "Project queries, keys and values",
    heads: HEADS,
    text: `Each weight block stacks ${HEADS} slices, one per head. Each slice maps all ${D} numbers of a token in the layer's input to a ${HEAD_DIM}-number query, key or value. Each head adds its own bias for each projection. That’s ${fmt(PER_HEAD)} parameters per head and ${fmt(HEADS * PER_HEAD)} for all ${HEADS} heads.`,
    formula: String.raw`\begin{aligned}Q &= X_{\text{in}} W_Q + b_Q \\ K &= X_{\text{in}} W_K + b_K \\ V &= X_{\text{in}} W_V + b_V\end{aligned}`,
    shapes: String.raw`\begin{aligned} X_{\text{in}} &: 512 \times 768 \\ W_Q,W_K,W_V &: 768 \times 64 \\ b_Q,b_K,b_V &: 1 \times 64 \\ Q,K,V &: 512 \times 64 \end{aligned}`,
    note: { to: "/notes/attention", text: "Attention, visually explained" },
    build: projections,
  },
  {
    id: "attn-out",
    title: "Attention out",
    text: `Attention itself, each head weighing its values by how well its queries match its keys, gives each head ${HEAD_DIM} numbers per token; the ${HEADS} heads' outputs join end to end into Z, ${D} per token. The heads each work alone, so attention out mixes their outputs together, letting what one found combine with what the others found. Attention out's weights map the ${D} joined numbers to ${D}, with a ${D}-number bias: ${fmt(D * D + D)} parameters.`,
    formula: String.raw`A = Z W_O + b_O`,
    shapes: String.raw`\begin{aligned} Z, A &: 512 \times 768 \\ W_O &: 768 \times 768 \\ b_O &: 1 \times 768 \end{aligned}`,
    // pink, the attention note's colour for attention's output, which these weights make
    build: () => linear(W(M.Wo, SCORE), W(M.bo, SCORE), OUT(M.attn)),
  },
  {
    id: "add-1",
    title: "Add attention's output",
    text: "The residual add adds two things: each token's vector coming into the layer and attention's output for that token. It has no weights, so it adds no parameters.",
    formula: String.raw`S_1 = X_{\text{in}} + A`,
    shapes: String.raw`X_{\text{in}}, A, S_1 : 512 \times 768`,
    build: () => addition([M.xIn, M.attn], M.sum1),
  },
  {
    id: "norm-1",
    title: "LayerNorm after attention",
    text: `LayerNorm rescales each token's sum to mean 0 and variance 1, which keeps training stable. It has its own γ₂ and β₂ for each of the ${D} numbers: ${fmt(2 * D)} parameters.`,
    formula: String.raw`X_{\text{mid}} = \operatorname{LayerNorm}(S_1;\gamma_2,\beta_2)`,
    shapes: String.raw`\begin{aligned} S_1, X_{\text{mid}} &: 512 \times 768 \\ \gamma_2, \beta_2 &: 2 \times 768 \end{aligned}`,
    build: () => layerNorm(M.sum1, M.norm1, M.xMid, NORM_GAP),
  },
  {
    id: "ffn-up",
    title: "Feed-forward up",
    text: `Attention shares information between tokens; the feed-forward network then works on each token alone, first widening it to make room for many features. W₁ maps each token's ${D} numbers to ${fmt(FF)}, with a ${fmt(FF)}-number bias: ${fmt(D * FF + FF)} parameters. A GELU follows.`,
    formula: String.raw`H = \operatorname{GELU}(X_{\text{mid}} W_1 + b_1)`,
    shapes: String.raw`\begin{aligned} X_{\text{mid}} &: 512 \times 768 \\ W_1 &: 768 \times 3{,}072 \\ b_1 &: 1 \times 3{,}072 \\ H &: 512 \times 3{,}072 \end{aligned}`,
    build: () => linear(W(M.W1, FFN), W(M.b1, FFN), OUT(M.gelu), M.xMid),
  },
  {
    id: "ffn-down",
    title: "Feed-forward down",
    text: `After the GELU, feed-forward down brings each token back to ${D} numbers, so it can be added onto the token's vector. W₂ maps the ${fmt(FF)} numbers back to ${D}, with a ${D}-number bias: ${fmt(FF * D + D)} parameters.`,
    formula: String.raw`U = H W_2 + b_2`,
    shapes: String.raw`\begin{aligned} H &: 512 \times 3{,}072 \\ W_2 &: 3{,}072 \times 768 \\ b_2 &: 1 \times 768 \\ U &: 512 \times 768 \end{aligned}`,
    build: () => linear(W(M.W2, FFN), W(M.b2, FFN), OUT(M.ffn), M.gelu),
  },
  {
    id: "add-2",
    title: "Add the feed-forward output",
    text: "As after attention, the add adds two things: each token's vector going into the feed-forward network and the network's output for that token. Again it has no weights.",
    formula: String.raw`S_2 = X_{\text{mid}} + U`,
    shapes: String.raw`X_{\text{mid}}, U, S_2 : 512 \times 768`,
    build: () => addition([M.xMid, M.ffn], M.sum2),
  },
  {
    id: "norm-2",
    title: "LayerNorm after the feed-forward network",
    text: `LayerNorm rescales each token's sum again, ready for the next layer, with its own γ₃ and β₃: ${fmt(2 * D)} parameters. That's one encoder layer: attention, the feed-forward network and an add & LayerNorm after each, ${fmt(LAYER_PARAMS)} parameters.`,
    formula: String.raw`X_{\text{out}} = \operatorname{LayerNorm}(S_2;\gamma_3,\beta_3)`,
    shapes: String.raw`\begin{aligned} S_2, X_{\text{out}} &: 512 \times 768 \\ \gamma_3, \beta_3 &: 2 \times 768 \end{aligned}`,
    build: () => layerNorm(M.sum2, M.norm2, M.xOut, NORM_GAP),
  },
  {
    id: "pooler",
    title: "Pooler",
    text: `BERT stacks ${LAYERS} layers, each the same shape as this one with weights of its own: ${LAYERS} × ${fmt(LAYER_PARAMS)} = ${fmt(LAYERS * LAYER_PARAMS)} parameters. Tasks about the whole input, like classifying a review, need one vector for it; the pooler makes it from the final vector of the [CLS] token BERT puts at the start of every input, the first of the ${P}. The pooler's weights map ${D} numbers to ${D}, with a ${D}-number bias: ${fmt(D * D + D)} parameters. A tanh follows, which squashes each number into −1 to 1.`,
    formula: String.raw`p = \tanh(x_{\text{[CLS]}} W_{\text{pool}} + b_{\text{pool}})`,
    shapes: String.raw`\begin{aligned} x_{\text{[CLS]}}, p &: 1 \times 768 \\ W_{\text{pool}} &: 768 \times 768 \\ b_{\text{pool}} &: 1 \times 768 \end{aligned}`,
    build: pooler,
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
    planes: b.planes?.map((k) => ({ ...k, min: m(k.min), max: m(k.max) })),
    joins: b.joins?.map((k) => ({ ...k, to: m(k.to) })),
    min: m(b.min),
    max: m(b.max),
  }
}

// stack the steps top to bottom, each one centred left to right, its top STATION_GAP below the last one's bottom
export const STATIONS: Station[] = (() => {
  let y = 0
  return SPECS.map(({ build, ...rest }) => {
    const at = build()
    const built = shift(at, [-(at.min[0] + at.max[0]) / 2, y - at.max[1], 0])
    y = built.min[1] - (built.gap ?? STATION_GAP)
    return {
      ...rest,
      view: built.view ?? "box",
      plates: built.plates,
      traces: built.traces ?? [],
      signs: built.signs ?? [],
      blocks: built.blocks ?? [],
      planes: built.planes ?? [],
      joins: built.joins ?? [],
      // a joined matrix is one of the step's inputs, listed in the sidebar and lit with the step
      sharedInputs: rest.sharedInputs ?? built.joins?.map((k) => k.mat),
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
    seen.set(mat.id, { mat, role: "input", color: DATA, from: madeIn(mat.id) })
  }
  for (const p of STATIONS[i].plates) {
    if (seen.has(p.mat.id)) continue
    const l: Link = { mat: p.mat, role: p.role, color: p.color }
    if (p.role === "weight") l.params = p.mat.rows.count * p.mat.cols.count * (p.mat.heads ?? 1)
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
// An output used again in a later step is drawn once, where it's made. A line runs from the middle of its bottom edge
// to where the later step uses it: the top of a box's wall, or a join's point. Drawn with the later step. A residual
// skips steps: its line goes round the left of the steps between, clear of them.
const bottomOf = (p: Plate) => add(add(p.origin, p.colVec.map((v) => v / 2) as V3), p.rowVec)
const topOf = (p: Plate) => add(p.origin, p.colVec.map((v) => v / 2) as V3)
const ROUND = 4 // how far left of the steps between a residual's line runs
const connect = (i: number, id: string, to: V3) => {
  const j = STATIONS.findIndex((t, k) => k < i && t.plates.some((q) => q.mat.id === id && q.role === "output"))
  if (j < 0) return
  const from = bottomOf(STATIONS[j].plates.find((q) => q.mat.id === id && q.role === "output")!)
  if (j === i - 1) {
    STATIONS[i].traces.push({ points: [from, to], color: DATA })
    return
  }
  const between = STATIONS.slice(j + 1, i)
  const x = Math.min(to[0], ...between.map((t) => t.min[0])) - ROUND
  STATIONS[i].traces.push({ points: [from, [x, from[1] - 1.5, MID_Z], [x, to[1] + 2.5, MID_Z], to], color: DATA })
}
STATIONS.forEach((s, i) => {
  for (const p of s.plates.filter((q) => q.role === "input")) connect(i, p.mat.id, topOf(p))
  for (const k of s.joins) connect(i, k.mat.id, k.to)
})

// Attention itself isn't drawn. Q and K only score how much each token attends to each other one; what attention
// passes on is V, weighed by those scores, so the line into attention out comes out of V and lands on the middle of
// W_O's top.
const QKV = STATIONS.find((s) => s.id === "qkv")!
const ATTN_OUT = STATIONS.find((s) => s.id === "attn-out")!
const zTop = topOf(ATTN_OUT.plates.find((p) => p.mat.id === "Wo")!)
const vBottom = bottomOf(QKV.plates.find((p) => p.mat.id === "V")!)
ATTN_OUT.traces.push({ points: [vBottom, zTop], color: DATA })
ATTN_OUT.signs.push({
  at: [(vBottom[0] + zTop[0]) / 2 + 0.4, (vBottom[1] + zTop[1]) / 2, MID_Z],
  text: "attention, each head",
  side: "right",
})
// and the first layer's output X_out on into layers 2 to 12
const POOLER = STATIONS.find((s) => s.id === "pooler")!
const layerOut = STATIONS.flatMap((s) => s.plates).find((p) => p.mat.id === "xOut" && p.role === "output")!
const layersTop: V3 = [(POOLER.blocks[0].min[0] + POOLER.blocks[0].max[0]) / 2, POOLER.max[1], MID_Z]
POOLER.traces.push({ points: [bottomOf(layerOut), layersTop], color: DATA })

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

export const shape = (m: Mat) => shapeOf(full(m.rows), full(m.cols)) + (m.heads ? ` × ${m.heads}` : "")
export { add as addV3 }

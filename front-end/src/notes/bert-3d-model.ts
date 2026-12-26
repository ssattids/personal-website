// The 3D BERT explorer's model: every matrix BERT-base multiplies on its way from token ids to the pooled vector,
// and where each one sits in the scene. Shapes are to scale: one world unit is 64 numbers, so a head's 64-wide
// query is one unit, the 768-wide hidden size twelve, and the input's P = 512 tokens eight. Only heads are counted, not
// scaled: each is a slice HEAD_DEPTH deep.
//
// BERT stacks 12 encoder layers, each the same shape with weights of its own, and all 12 are drawn, each in a yellow
// frame. Drawn to scale one under the next they'd make a column 50 times taller than wide, too thin to see whole, so
// they stand side by side, left to right, the data snaking from the foot of one to the top of the next. Layer 1 is
// taken a step at a time; layers 2 to 12, drawn the same way, are one step, which lists each kind of matrix once for
// all 11.
//
// Attention out, the feed-forward network and the pooler stand facing the camera: the weights, their bias right under
// them and the output under that, with the input's line coming into the middle of the weights' top.

// the colours: data brown (DATA, below); weights in the parameters note's colours, as each step sets them, except the
// query, key and value weights, purple, orange and blue as in the attention note, and attention out's, pink
export const EMBED = "oklch(0.74 0.15 150)"
export const QUERY = "oklch(0.7 0.17 300)"
export const KEY = "oklch(0.74 0.16 55)"
export const VALUE = "oklch(0.7 0.14 240)"
export const SCORE = "oklch(0.72 0.17 350)"
// the encoder layers' frames, yellow, as the parameters note draws its encoder layers
export const LAYER = "oklch(0.85 0.16 95)"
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
export const LAYERS = 12
// the parameters outside the layers: the three embedding tables and their LayerNorm, and the pooler
const EMBEDDING_PARAMS = (VOCAB + P + SEG) * D + 2 * D
const POOLER_PARAMS = D * D + D

export type V3 = [number, number, number]
export type Range = [number, number]
// an axis of a matrix, drawn to scale: `count` numbers long, 1/64 of a unit each
export type Axis = { count: number }
type Value = (r: number, c: number) => number
export type Mat = {
  id: string
  heads?: number
  sym: string
  name: string
  rows: Axis
  cols: Axis
  value: Value
  // a short sentence giving the matrix's real values, where they're worth reading, like the token ids
  example?: string
  // a one-hot matrix's 1 in each row
  hot?: (r: number) => number
  // a matrix of layers 2 to 12: its numbers are layer 1's matrix `of`, rolled `by` rows and columns, wrapping round. So
  // each layer has numbers of its own, while the scene makes each texture once, for layer 1, and draws it rolled
  roll?: { of: Mat; by: [number, number] }
  // an encoder layer's matrix: the layer, the matrix's key among the layer's, the same in every layer, and its symbol
  // for any layer ℓ
  layer?: { n: number; key: string; sym: string }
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
// a line carrying data from where it's made to where it's used; with no colour of its own, a bright line marking the
// part of a matrix a step reads, as the pooler reads the [CLS] row
export type Trace = { points: V3[]; color?: string }
// a thin yellow outline round one encoder layer, flat at the lookups' middle depth
export type Frame = { layer: number; min: V3; max: V3 }
// a see-through grey plane where the drawing changes scale, flat at min's height, its lines written off its front-left corner
export type ScalePlane = { min: V3; max: V3; lines: string[] }
// `big` is for text that's the subject of its step, like the raw sentence; `input` is for text that is the input
// itself, the raw sentence and its tokens, not a label on the drawing, so it shows whatever text or matrices are on
export type Sign = { at: V3; text: string; side?: Side; big?: boolean; input?: boolean }

// how the camera looks at a step: square on, a little from the right and above, or straight on for the raw text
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
  plates: Plate[]
  traces: Trace[]
  signs: Sign[]
  planes: ScalePlane[]
  joins: { mat: Mat; to: V3 }[]
  min: V3
  max: V3
  note?: { to: string; text: string }
  // the heading over the step's learned matrices in the sidebar, if not "Weights"
  weights?: string
  sharedInputs?: Mat[]
  // matrices made in an earlier step that the step reads only part of, marking that part: listed as its inputs, but
  // left as faint as their own step, so the part stands out
  reads?: Mat[]
  heads?: number
  // the encoder layers the step draws, of 1 to 12
  layers?: number[]
  // whether the step draws whole layers at once, as the step for layers 2 to 12 does. It lists each kind of matrix
  // once for all its layers, and picking one picks it in every layer. Its matrices are named only once picked, and the
  // camera fits it on its own, without the steps around it
  whole?: boolean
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

// the matrices, in the order BERT meets them
// a lookup's output: the rows its ids pick from the table, so every [PAD] token gets the same row
const picked = (table: Mat, rowOf: (r: number) => number) => (r: number, c: number) => table.value(rowOf(r), c)
const Etok = weight("Etok", "E_{\\text{tok}}", "token embedding table", VOCAB, D)
const Epos = weight("Epos", "E_{\\text{pos}}", "position embedding table", P, D)
const Eseg = weight("Eseg", "E_{\\text{seg}}", "segment embedding table", SEG, D)

const M = {
  eSum: mat("e_sum", "e_{\\text{sum}}", "sum of the embeddings", tok, num(D)),
  // two rows, the scale γ and the shift β, to scale like a bias; named as in the parameters note
  normWeights: mat("normWeights", "\\gamma, \\beta", "LayerNorm scale and shift", num(2), num(D), noise("normWeights")),
  xIn: mat("xIn", "X_{\\text{in}}", "layer 1's input, the normalized embeddings", tok, num(D)),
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
  // the pooler reads one token's vector: [CLS]'s, the first row of the last layer's output
  cls: mat("cls", "x_{\\text{[CLS]}}", "the [CLS] token's vector: the first row of layer 12's output", num(1), num(D)),
  Wpool: weight("Wpool", "W_{\\text{pool}}", "pooler weights", D, D),
  bpool: vector("bpool", "b_{\\text{pool}}", "pooler bias", D),
  pooled: mat("pooled", "p", "the pooled vector: one for the whole input, which a task's classifier reads", num(1), num(D)),
}

// a symbol in encoder layer n, the layer's number its superscript, so the 12 layers' matrices can't be mixed up; or in
// any layer, ℓ
const inLayer = (sym: string, n: number | string) => `${sym}^{(${n})}`
type Sym = (layer: number | string) => string
const frac = (x: number) => x - Math.floor(x)
// how far layer n's matrices roll layer 1's: rows and columns by fractions of them that differ from layer to layer, so
// no two layers' cells line up. A stack of heads rolls by whole heads, so each head stays one slice
function rollOf(n: number, rows: number, cols: number, heads?: number): [number, number] {
  const r = Math.round(frac(n * 0.618034) * rows) % rows
  const along = frac(n * 0.754878)
  const c = heads ? (Math.round(along * heads) % heads) * cols : Math.round(along * cols) % cols
  return [r, c]
}

// layer 1's matrices, by key, which the later layers' are drawn from
const FIRST = new Map<string, Mat>()
// One encoder layer's matrices, named as in the parameters note, with the layer's number. Layer 1's numbers are its
// own noise; a later layer's are layer 1's rolled.
function makeLayer(n: number) {
  const m = (key: string, sym: Sym, name: string, rows: Axis, cols: Axis, weights: boolean, heads?: number): Mat => {
    const id = `${key}-l${n}`
    const layer = { n, key, sym: sym("\\ell") }
    const own: Mat = { id, sym: sym(n), name, rows, cols, heads, layer, value: (weights ? noise : smooth)(id) }
    if (n === 1) {
      FIRST.set(key, own)
      return own
    }
    const of = FIRST.get(key)!
    const by = rollOf(n, rows.count, cols.count, heads)
    const width = cols.count * (heads ?? 1) // a stack's heads lie side by side, a row of all of them
    const value: Value = (r, c) => of.value((r + by[0]) % rows.count, (c + by[1]) % width)
    return { ...own, value, roll: { of, by } }
  }
  // a symbol in this layer, or in any layer ℓ
  const up = (sym: string): Sym => (l) => inLayer(sym, l)
  // a LayerNorm's scale γ and shift β, two rows of numbers, to scale like a bias
  const pair = (key: string, k: number, name: string) =>
    m(key, (l) => `${inLayer(`\\gamma_${k}`, l)}, ${inLayer(`\\beta_${k}`, l)}`, name, num(2), num(D), true)
  return {
    n,
    // each head's queries, keys and values: weights, bias and output, a slice per head
    proj: PROJECTIONS.map(({ symbol, name, color }) => ({
      color,
      W: m("W_" + symbol, up("W_" + symbol), name + " weights", num(D), num(HEAD_DIM), true, HEADS),
      b: m("b_" + symbol, up("b_" + symbol), name + " bias", num(1), num(HEAD_DIM), true, HEADS),
      out: m(symbol, up(symbol), name + " vectors", tok, num(HEAD_DIM), false, HEADS),
    })),
    Wo: m("Wo", up("W_O"), "attention out weights", num(D), num(D), true),
    bo: m("bo", up("b_O"), "attention out bias", num(1), num(D), true),
    attn: m("attn", up("A"), "attention's output", tok, num(D), false),
    sum1: m("sum1", up("S_1"), "the layer's input plus attention's output", tok, num(D), false),
    norm1: pair("norm1", 1, "LayerNorm scale and shift, after attention"),
    xMid: m("xMid", up("X_{\\text{mid}}"), "halfway through the layer, normalized after attention", tok, num(D), false),
    W1: m("W1", up("W_1"), "feed-forward up weights", num(D), num(FF), true),
    b1: m("b1", up("b_1"), "feed-forward up bias", num(1), num(FF), true),
    gelu: m("gelu", up("H"), "the feed-forward network's hidden layer, after the GELU", tok, num(FF), false),
    W2: m("W2", up("W_2"), "feed-forward down weights", num(FF), num(D), true),
    b2: m("b2", up("b_2"), "feed-forward down bias", num(1), num(D), true),
    ffn: m("ffn", up("U"), "the feed-forward network's output", tok, num(D), false),
    sum2: m("sum2", up("S_2"), "the halfway vectors plus the feed-forward output", tok, num(D), false),
    norm2: pair("norm2", 2, "LayerNorm scale and shift, after the feed-forward network"),
    xOut: m("xOut", up("X_{\\text{out}}"), `layer ${n}'s output`, tok, num(D), false),
  }
}
type Layer = ReturnType<typeof makeLayer>
// all 12, layer 1 first, since the others are drawn from it
const LAYER_MATS: Layer[] = Array.from({ length: LAYERS }, (_, k) => makeLayer(k + 1))

// world length of `count` rows or columns
const len = (count: number) => count / UNIT
const span = (r: Range) => r[1] - r[0]
const fmt = (n: number) => n.toLocaleString("en-US")
const shapeOf = (r: Range, c: Range) => `${fmt(span(r))} × ${fmt(span(c))}`
// A step's formulas, with each line of shapes written from the matrices themselves, so the symbols and sizes can't
// disagree with the drawing. The matrices on a line share a shape.
const texNum = (n: number) => fmt(n).replace(/,/g, "{,}")
const shapeLine = (...ms: Mat[]) =>
  `${ms.map((m) => m.sym).join(", ")} &: ${texNum(ms[0].rows.count)} \\times ${texNum(ms[0].cols.count)}`
const aligned = (...lines: string[]) => `\\begin{aligned} ${lines.join(" \\\\ ")} \\end{aligned}`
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
  planes?: ScalePlane[]
  // matrices made in an earlier step and used here without being drawn again: a line runs from each to `to`
  joins?: { mat: Mat; to: V3 }[]
  min: V3
  max: V3
  view?: View
  gap?: number
  // the encoder layer the piece is part of; a piece of a later layer than the last piece's starts a new column
  layer?: number
}
// A piece of a step's drawing: one operation, built about the origin. A step draws one piece; a step for one of layers
// 2 to 12 draws the whole layer's eight, stacked as layer 1's eight steps are.
type Piece = () => Built
type Spec = Omit<
  Station,
  "plates" | "traces" | "signs" | "planes" | "joins" | "sharedInputs" | "reads" | "min" | "max" | "view"
> & {
  pieces: Piece[]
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

// The layer's input comes in at the top: X_in from step 4 into layer 1, the layer before's output into the others.
// Under it, one solid per weight tensor: columns run across, rows down and heads front to back, each head counted,
// HEAD_DEPTH deep. Each slice reads all of the input, so its 768 rows are shared by all heads. All at the note's scale.
function projections(layer: Layer, input: Mat): Built {
  const z = MID_Z
  // far enough apart that the 6-deep stacks, seen from the front-left, don't overlap, with room for their names
  const pitch = 7
  const point = (x: number, y: number): V3 => [x, y, z]
  // the input isn't drawn again: its line runs from where it was made down to the fork over the three stacks
  const fork = 0
  const weightY = fork - 1.5
  const height = len(D)
  const biasY = weightY - height - BIAS_GAP
  const resultY = biasY - len(1) - OUT_GAP
  const plates: Plate[] = []
  const traces: Trace[] = [{ points: [point(-pitch, fork), point(pitch, fork)], color: DATA }]
  layer.proj.forEach(({ W: weights, b: bias, out, color }, i) => {
    const x = (i - 1) * pitch
    const stack = ({ m, role, color, sym }: Use, y: number) => {
      const [w, h] = sizeOf(m)
      plates.push({
        mat: m,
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
    stack(W(weights, color), weightY)
    stack(W(bias, color, { sym: "+" + bias.sym }), biasY)
    stack(OUT(out), resultY)
    traces.push(
      { points: [point(x, fork), point(x, weightY)], color: DATA },
      { points: [point(x, weightY - height), point(x, resultY)], color: DATA },
    )
  })
  const halfDepth = (HEADS * HEAD_DEPTH) / 2
  return {
    plates,
    traces,
    joins: [{ mat: input, to: point(0, fork) }],
    min: [-pitch - 0.5, resultY - len(P), z - halfDepth],
    max: [pitch + 0.5, 0, z + halfDepth],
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

// An encoder layer's eight pieces, in order, reading `input`: queries, keys and values; attention out; the add and
// LayerNorm after it; feed-forward up and down; and the add and LayerNorm after them, which make the layer's output
function layerPieces(L: Layer, input: Mat): Piece[] {
  const pieces: Piece[] = [
    () => projections(L, input),
    // pink, the attention note's colour for attention's output, which these weights make
    () => linear(W(L.Wo, SCORE), W(L.bo, SCORE), OUT(L.attn)),
    () => addition([input, L.attn], L.sum1),
    () => layerNorm(L.sum1, L.norm1, L.xMid, NORM_GAP),
    () => linear(W(L.W1, FFN), W(L.b1, FFN), OUT(L.gelu), L.xMid),
    () => linear(W(L.W2, FFN), W(L.b2, FFN), OUT(L.ffn), L.gelu),
    () => addition([L.xMid, L.ffn], L.sum2),
    () => layerNorm(L.sum2, L.norm2, L.xOut, NORM_GAP),
  ]
  return pieces.map((piece) => () => ({ ...piece(), layer: L.n }))
}
// In a step that draws a whole layer, what's made and used inside the layer is an activation; only what the layer hands
// on, `out`, is an output
const activations = (b: Built, out: Mat): Built => ({
  ...b,
  plates: b.plates.map((p) => (p.role === "output" && p.mat !== out ? { ...p, role: "act" } : p)),
})

// The pooler, standing like attention out and the feed-forward network: W_pool, its bias right under it, and the
// pooled vector p under that, with tanh written on the line between the bias and p. What comes in, the [CLS] row of
// the last layer's output, is marked where it lies once the pieces are placed (below).
const TANH_GAP = 4 // from the pooler's bias down to p: room for tanh between them, and for their names, a row each
function pooler(): Built {
  const built = linear(W(M.Wpool, POOL), W(M.bpool, POOL), OUT(M.pooled), undefined, TANH_GAP)
  const [, bias, out] = built.plates
  const between = (bias.origin[1] + bias.rowVec[1] + out.origin[1]) / 2
  return { ...built, signs: [{ at: [0.4, between, MID_Z], text: "tanh", side: "right" }] }
}

const [L1] = LAYER_MATS
const LAST_LAYER = LAYER_MATS[LAYERS - 1]
// layer 1's eight pieces, a step each
const FIRST_PIECES = layerPieces(L1, M.xIn)
// the per-head projections' matrices of layer 1, side by side: W_Q, W_K, W_V, and so on
const firstProj = (k: "W" | "b" | "out") => L1.proj.map((p) => p[k])

// One step for layers 2 to 12: each drawn whole, as steps 5 to 12 draw layer 1, in a column of its own, reading the
// layer before's output and handing its own to the next, the last one's to the pooler. The data passes from one to the
// next inside the step, so only layer 12's output is an output; the rest are activations.
const LATER = LAYER_MATS.slice(1)
const later: Spec = {
  id: "layers",
  title: `Encoder layers 2 to ${LAYERS}`,
  layers: LATER.map((L) => L.n),
  whole: true,
  weights: `Weights, one of each in all ${LATER.length} layers`,
  text: `Layers 2 to ${LAYERS} each do what layer 1 does in steps 5 to 12, with weights of their own: ${fmt(LAYER_PARAMS)} parameters a layer. One layer can only do so much, so BERT stacks ${LAYERS}, each building on what the one before it found. Each takes the layer before's output, ${P} × ${D}, and gives out the same shape, which is what lets them stack; layer ${LAYERS}'s output is each token's final vector, shaped by the whole input. Each weight below stands for ${LATER.length}, one in each layer: pick one to light them all. Layers 2 to ${LAYERS} hold ${LATER.length} × ${fmt(LAYER_PARAMS)} = ${fmt(LATER.length * LAYER_PARAMS)} parameters, and with layer 1 the ${LAYERS} layers hold ${fmt(LAYERS * LAYER_PARAMS)}.`,
  formula: `${L1.xOut.layer!.sym} = \\operatorname{Layer}^{(\\ell)}\\big(${inLayer("X_{\\text{out}}", "\\ell-1")}\\big), \\quad \\ell = 2, \\dots, ${LAYERS}`,
  shapes: aligned(`${L1.xOut.layer!.sym} &: ${texNum(P)} \\times ${texNum(D)}`),
  pieces: LATER.flatMap((L, k) =>
    layerPieces(L, LAYER_MATS[k].xOut).map((piece) => () => activations(piece(), LAST_LAYER.xOut)),
  ),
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
    pieces: [
      () => {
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
    ],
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
    pieces: [
      () =>
        embeddings([
          { ids: M.ids, table: M.Etok, out: M.eTok, color: TABLE },
          { ids: M.posIds, table: M.Epos, out: M.ePos, color: TABLE },
          { ids: M.segIds, table: M.Eseg, out: M.eSeg, color: TABLE },
        ]),
    ],
  },
  {
    id: "add-embeddings",
    title: "Add the embeddings",
    text: `Add each token's three rows element by element, giving one row of ${D} numbers per token. The add has no weights, so it adds no parameters.`,
    formula: String.raw`e_{\text{sum}} = e_{\text{tok}} + e_{\text{pos}} + e_{\text{seg}}`,
    shapes: String.raw`e_{\text{tok}}, e_{\text{pos}}, e_{\text{seg}}, e_{\text{sum}} : 512 \times 768`,
    pieces: [() => addition([M.eTok, M.ePos, M.eSeg], M.eSum)],
  },
  {
    id: "embedding-norm",
    title: "LayerNorm on the embeddings",
    text: `LayerNorm rescales each token's ${D} numbers to mean 0 and variance 1, which keeps training stable, then applies a learned scale γ and shift β, one of each for every one of the ${D} numbers, shared by all ${P} tokens: ${fmt(2 * D)} parameters.`,
    formula: `${M.xIn.sym} = \\operatorname{LayerNorm}(${M.eSum.sym};${M.normWeights.sym})`,
    shapes: aligned(shapeLine(M.eSum, M.xIn), shapeLine(M.normWeights)),
    pieces: [() => layerNorm(M.eSum, M.normWeights, M.xIn, NORM_GAP)],
  },
  // encoder layer 1, a step at a time
  {
    id: "qkv",
    title: "Project queries, keys and values",
    heads: HEADS,
    layers: [1],
    text: `Encoder layer 1 starts here, and steps 5 to 12 go through it. Each weight block stacks ${HEADS} slices, one per head. Each slice maps all ${D} numbers of a token in the layer's input to a ${HEAD_DIM}-number query, key or value. Each head adds its own bias for each projection. That’s ${fmt(PER_HEAD)} parameters per head and ${fmt(HEADS * PER_HEAD)} for all ${HEADS} heads.`,
    formula: aligned(...L1.proj.map(({ W: w, b, out }) => `${out.sym} &= ${M.xIn.sym} ${w.sym} + ${b.sym}`)),
    shapes: aligned(shapeLine(M.xIn), shapeLine(...firstProj("W")), shapeLine(...firstProj("b")), shapeLine(...firstProj("out"))),
    note: { to: "/notes/attention", text: "Attention, visually explained" },
    pieces: [FIRST_PIECES[0]],
  },
  {
    id: "attn-out",
    title: "Attention out",
    layers: [1],
    text: `Attention itself, each head weighing its values by how well its queries match its keys, gives each head ${HEAD_DIM} numbers per token; the ${HEADS} heads' outputs join end to end into Z, ${D} per token. The heads each work alone, so attention out mixes their outputs together, letting what one found combine with what the others found. Attention out's weights map the ${D} joined numbers to ${D}, with a ${D}-number bias: ${fmt(D * D + D)} parameters.`,
    formula: `${L1.attn.sym} = ${inLayer("Z", 1)} ${L1.Wo.sym} + ${L1.bo.sym}`,
    // Z, the heads' outputs joined, isn't drawn, so it shares A's line
    shapes: aligned(`${inLayer("Z", 1)}, ${shapeLine(L1.attn)}`, shapeLine(L1.Wo), shapeLine(L1.bo)),
    pieces: [FIRST_PIECES[1]],
  },
  {
    id: "add-1",
    title: "Add attention's output",
    layers: [1],
    text: "The residual add adds two things: each token's vector coming into the layer and attention's output for that token. It has no weights, so it adds no parameters.",
    formula: `${L1.sum1.sym} = ${M.xIn.sym} + ${L1.attn.sym}`,
    shapes: aligned(shapeLine(M.xIn, L1.attn, L1.sum1)),
    pieces: [FIRST_PIECES[2]],
  },
  {
    id: "norm-1",
    title: "LayerNorm after attention",
    layers: [1],
    text: `LayerNorm rescales each token's sum to mean 0 and variance 1, which keeps training stable. It has its own γ₁ and β₁ for each of the ${D} numbers: ${fmt(2 * D)} parameters.`,
    formula: `${L1.xMid.sym} = \\operatorname{LayerNorm}(${L1.sum1.sym};${L1.norm1.sym})`,
    shapes: aligned(shapeLine(L1.sum1, L1.xMid), shapeLine(L1.norm1)),
    pieces: [FIRST_PIECES[3]],
  },
  {
    id: "ffn-up",
    title: "Feed-forward up",
    layers: [1],
    text: `Attention shares information between tokens; the feed-forward network then works on each token alone, first widening it to make room for many features. W₁ maps each token's ${D} numbers to ${fmt(FF)}, with a ${fmt(FF)}-number bias: ${fmt(D * FF + FF)} parameters. A GELU follows.`,
    formula: `${L1.gelu.sym} = \\operatorname{GELU}(${L1.xMid.sym} ${L1.W1.sym} + ${L1.b1.sym})`,
    shapes: aligned(shapeLine(L1.xMid), shapeLine(L1.W1), shapeLine(L1.b1), shapeLine(L1.gelu)),
    pieces: [FIRST_PIECES[4]],
  },
  {
    id: "ffn-down",
    title: "Feed-forward down",
    layers: [1],
    text: `After the GELU, feed-forward down brings each token back to ${D} numbers, so it can be added onto the token's vector. W₂ maps the ${fmt(FF)} numbers back to ${D}, with a ${D}-number bias: ${fmt(FF * D + D)} parameters.`,
    formula: `${L1.ffn.sym} = ${L1.gelu.sym} ${L1.W2.sym} + ${L1.b2.sym}`,
    shapes: aligned(shapeLine(L1.gelu), shapeLine(L1.W2), shapeLine(L1.b2), shapeLine(L1.ffn)),
    pieces: [FIRST_PIECES[5]],
  },
  {
    id: "add-2",
    title: "Add the feed-forward output",
    layers: [1],
    text: "As after attention, the add adds two things: each token's vector going into the feed-forward network and the network's output for that token. Again it has no weights.",
    formula: `${L1.sum2.sym} = ${L1.xMid.sym} + ${L1.ffn.sym}`,
    shapes: aligned(shapeLine(L1.xMid, L1.ffn, L1.sum2)),
    pieces: [FIRST_PIECES[6]],
  },
  {
    id: "norm-2",
    title: "LayerNorm after the feed-forward network",
    layers: [1],
    text: `LayerNorm rescales each token's sum again, ready for the next layer, with its own γ₂ and β₂: ${fmt(2 * D)} parameters. That's one encoder layer: attention, the feed-forward network and an add & LayerNorm after each, ${fmt(LAYER_PARAMS)} parameters. Layers 2 to ${LAYERS} repeat it, each with weights of its own.`,
    formula: `${L1.xOut.sym} = \\operatorname{LayerNorm}(${L1.sum2.sym};${L1.norm2.sym})`,
    shapes: aligned(shapeLine(L1.sum2, L1.xOut), shapeLine(L1.norm2)),
    pieces: [FIRST_PIECES[7]],
  },
  // layers 2 to 12, in one step
  later,
  {
    id: "pooler",
    title: "Pooler",
    text: `Tasks about the whole input, like classifying a review, need one vector for it. The pooler reads just one row of layer ${LAYERS}'s output, the one marked with a bright line: the [CLS] token's, the first of the ${P}. The other ${P - 1} rows stay as BERT's vector for each token. BERT was pre-trained to tell from this row whether the input's second sentence follows its first, so it learned to gather a summary of the whole input there. The pooler's weights map the row's ${D} numbers to ${D}, and its bias adds ${D} more: ${fmt(POOLER_PARAMS)} parameters. Then tanh squashes each number into −1 to 1, giving the pooled vector p. That makes ${fmt(EMBEDDING_PARAMS + LAYERS * LAYER_PARAMS + POOLER_PARAMS)} parameters in all: ${fmt(EMBEDDING_PARAMS)} in the embeddings, ${fmt(LAYERS * LAYER_PARAMS)} in the ${LAYERS} layers and ${fmt(POOLER_PARAMS)} in the pooler.`,
    // the row it reads, indexed from 0 as the positions are, then the pooler itself
    formula: aligned(
      `${M.cls.sym} &= ${LAST_LAYER.xOut.sym}[0]`,
      `${M.pooled.sym} &= \\tanh(${M.cls.sym} ${M.Wpool.sym} + ${M.bpool.sym})`,
    ),
    shapes: aligned(shapeLine(LAST_LAYER.xOut), shapeLine(M.cls, M.pooled), shapeLine(M.Wpool), shapeLine(M.bpool)),
    pieces: [pooler],
  },
]

// move a built piece by d: its plates, labels, lines, signs and extent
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
    planes: b.planes?.map((k) => ({ ...k, min: m(k.min), max: m(k.max) })),
    joins: b.joins?.map((k) => ({ ...k, to: m(k.to) })),
    min: m(b.min),
    max: m(b.max),
  }
}

// The layers' columns: from one layer's middle to the left and right edges of its frame, which runs round its pieces,
// and the residuals ROUND left of them, FRAME_PAD out; and from one layer's middle to the next one's
const ROUND = 4 // how far left of the pieces between a residual's line runs
const FRAME_PAD = 2.5
const COLUMN_GAP = 12 // between one layer's frame and the next one's
const WIDEST = len(FF) // H and W_1, the widest pieces
const FRAME_LEFT = WIDEST / 2 + ROUND + FRAME_PAD
const FRAME_RIGHT = WIDEST / 2 + FRAME_PAD
const COLUMN_PITCH = FRAME_LEFT + FRAME_RIGHT + COLUMN_GAP

// Every piece, stacked top to bottom, each one centred left to right on its column, its top its gap below the last
// one's bottom. Layer 1 hangs under the embeddings; each later layer starts a column to the right of the last, as high
// as layer 1 starts; the pooler hangs under layer 12.
// `reads`: matrices made earlier that a piece reads part of, along a line of its own
type Placed = Built & { traces: Trace[]; signs: Sign[]; reads: Mat[] }
const PIECES: Placed[] = (() => {
  let x = 0
  let y = 0
  let top = 0 // where layer 1 starts, and so every layer
  let layer = 0 // the last piece's layer
  return SPECS.flatMap(({ pieces }) => pieces).map((build) => {
    const at = build()
    if (at.layer === 1 && layer !== 1) top = y
    if (at.layer && at.layer > 1 && at.layer !== layer) {
      x += COLUMN_PITCH
      y = top
    }
    layer = at.layer ?? layer
    const placed = shift(at, [x - (at.min[0] + at.max[0]) / 2, y - at.max[1], 0])
    y = placed.min[1] - (placed.gap ?? STATION_GAP)
    return { ...placed, traces: placed.traces ?? [], signs: placed.signs ?? [], reads: [] }
  })
})()

// An output used again later is drawn once, where it's made. A line runs from the middle of its bottom edge to where a
// later piece uses it: the top of a box's wall, or a join's point. Drawn with the later piece. A residual skips pieces:
// its line goes round the left of the pieces between, clear of them.
//
// A layer's output is used by the next layer, at the top of the next column. Its line drops under its own column's
// frame, crosses to the middle of the gap, climbs it and comes over to land above the next column, as high over its
// fork as X_in sits over layer 1's. From there it runs on as X_in's does: down to the fork, and round to the first add.
const made = (p: Plate) => p.role === "output" || p.role === "act"
const bottomOf = (p: Plate) => add(add(p.origin, p.colVec.map((v) => v / 2) as V3), p.rowVec)
const topOf = (p: Plate) => add(p.origin, p.colVec.map((v) => v / 2) as V3)
const UNDER = FRAME_PAD + 1.5 // how far under its column a layer's output line crosses to the gap
const landed = new Map<string, V3>()
PIECES.forEach((piece, k) => {
  const uses: [string, V3][] = [
    ...piece.plates.filter((q) => q.role === "input").map((q): [string, V3] => [q.mat.id, topOf(q)]),
    ...(piece.joins ?? []).map((g): [string, V3] => [g.mat.id, g.to]),
  ]
  for (const [id, to] of uses) {
    const j = PIECES.findIndex((t, i) => i < k && t.plates.some((q) => q.mat.id === id && made(q)))
    if (j < 0) continue
    let from = bottomOf(PIECES[j].plates.find((q) => q.mat.id === id && made(q))!)
    // made lower down, in the column to the left: over to the next column first, once
    if (to[1] > from[1]) {
      let land = landed.get(id)
      if (!land) {
        land = [to[0], to[1] + STATION_GAP, MID_Z]
        const gap = to[0] - FRAME_LEFT - COLUMN_GAP / 2
        const under = from[1] - UNDER
        piece.traces.push({
          points: [from, [from[0], under, MID_Z], [gap, under, MID_Z], [gap, land[1], MID_Z], land],
          color: DATA,
        })
        landed.set(id, land)
      }
      from = land
    }
    if (j === k - 1) {
      piece.traces.push({ points: [from, to], color: DATA })
      continue
    }
    const x = Math.min(to[0], ...PIECES.slice(j + 1, k).map((t) => t.min[0])) - ROUND
    piece.traces.push({ points: [from, [x, from[1] - 1.5, MID_Z], [x, to[1] + 2.5, MID_Z], to], color: DATA })
  }
})

// Attention itself isn't drawn. Q and K only score how much each token attends to each other one; what attention
// passes on is V, weighed by those scores, so in every layer the line into attention out comes out of V and lands on
// the middle of W_O's top.
const pieceOf = (m: Mat) => PIECES.find((t) => t.plates.some((q) => q.mat === m))!
const plateOf = (m: Mat) => pieceOf(m).plates.find((q) => q.mat === m)!
for (const layer of LAYER_MATS) {
  const v = layer.proj.find((p) => p.color === VALUE)!.out
  const vBottom = bottomOf(plateOf(v))
  const woTop = topOf(plateOf(layer.Wo))
  const piece = pieceOf(layer.Wo)
  piece.traces.push({ points: [vBottom, woTop], color: DATA })
  piece.signs.push({
    at: [(vBottom[0] + woTop[0]) / 2 + 0.4, (vBottom[1] + woTop[1]) / 2, MID_Z],
    text: "attention, each head",
    side: "right",
  })
}

// The pooler reads one row of the last layer's output: [CLS]'s, the first. The row is marked where it lies, with a
// bright line along it, and named x_[CLS] on its left; the rest of the matrix stays as faint as its step. The row's
// line leaves its right end, comes down the right of the matrix and lands on the middle of W_pool's top.
const ROW_OUT = 1.5 // how far right of the matrix the row's line comes down
{
  const out = plateOf(LAST_LAYER.xOut)
  const pool = pieceOf(M.Wpool)
  const [left, top] = out.origin
  const right = left + out.colVec[0]
  const rowY = top - len(1) / 2
  const at = (x: number, y: number): V3 => [x, y, MID_Z]
  pool.plates.push({
    mat: M.cls,
    role: "input",
    color: DATA,
    r: full(M.cls.rows),
    c: full(M.cls.cols),
    origin: out.origin,
    colVec: out.colVec,
    rowVec: [0, -len(1), 0],
    label: { at: at(left - 0.3, rowY), side: "left", sym: M.cls.sym },
  })
  const land = topOf(plateOf(M.Wpool))
  const turn = (bottomOf(out)[1] + land[1]) / 2 // halfway down from the matrix to W_pool
  pool.traces.push(
    { points: [at(left, rowY), at(right, rowY)] },
    { points: [at(right, rowY), at(right + ROW_OUT, rowY), at(right + ROW_OUT, turn), at(land[0], turn), land], color: DATA },
  )
  pool.signs.push({ at: at(land[0] + 0.4, (turn + land[1]) / 2), text: "only the [CLS] row", side: "right" })
  pool.reads.push(LAST_LAYER.xOut)
}

// the box round some boxes
const bounds = (boxes: { min: V3; max: V3 }[]): [V3, V3] => [
  [0, 1, 2].map((a) => Math.min(...boxes.map((b) => b.min[a]))) as V3,
  [0, 1, 2].map((a) => Math.max(...boxes.map((b) => b.max[a]))) as V3,
]
// each step: its pieces, the next ones in order, drawn together
export const STATIONS: Station[] = (() => {
  let next = 0
  return SPECS.map(({ pieces, ...spec }): Station => {
    const mine = PIECES.slice(next, (next += pieces.length))
    const madeHere = new Set(mine.flatMap((p) => p.plates.filter(made).map((q) => q.mat.id)))
    const joins = mine.flatMap((p) => p.joins ?? [])
    const [min, max] = bounds(mine)
    return {
      ...spec,
      view: mine[0].view ?? "box",
      plates: mine.flatMap((p) => p.plates),
      traces: mine.flatMap((p) => p.traces),
      signs: mine.flatMap((p) => p.signs),
      planes: mine.flatMap((p) => p.planes ?? []),
      joins,
      // a joined matrix made in an earlier step is one of the step's inputs, listed in the sidebar and lit with the step
      sharedInputs: joins.map((g) => g.mat).filter((m) => !madeHere.has(m.id)),
      reads: mine.flatMap((p) => p.reads),
      min,
      max,
    }
  })
})()

// each encoder layer's frame: round its pieces and the residuals left of them, a little out from both
export const FRAMES: Frame[] = LAYER_MATS.map(({ n }) => {
  const [lo, hi] = bounds(PIECES.filter((p) => p.layer === n))
  const x = (lo[0] + hi[0]) / 2
  return {
    layer: n,
    min: [x - FRAME_LEFT, lo[1] - FRAME_PAD, MID_Z],
    max: [x + FRAME_RIGHT, hi[1] + FRAME_PAD, MID_Z],
  }
})

// the scene's extent, for the overview
export const [SCENE_MIN, SCENE_MAX] = bounds([...STATIONS, ...FRAMES])

// where each matrix in a step comes from, or goes next: an input's earlier step, or an output's later one. In a step of
// whole layers, a weight or activation stands for one in each of `layers` layers, and `params` counts them all
export type Link = { mat: Mat; role: Role; color: string; params?: number; from?: number; to?: number; layers?: number }
// The id a step lists a matrix under: its own, or, in a step of whole layers, its kind's, the same in every layer, for
// weights and activations. The layers' input and output stay themselves.
export const listedId = (s: Station, p: Plate) =>
  s.whole && p.mat.layer && (p.role === "weight" || p.role === "act") ? `${p.mat.layer.key}-${p.role}-every-layer` : p.mat.id
const madeIn = (id: string) => STATIONS.findIndex((s) => s.plates.some((p) => p.mat.id === id && made(p)))
const usedAfter = (id: string, i: number) =>
  STATIONS.findIndex(
    (s, j) =>
      j > i &&
      ([...(s.sharedInputs ?? []), ...(s.reads ?? [])].some((m) => m.id === id) ||
        s.plates.some((p) => p.mat.id === id && p.role === "input")),
  )
// the matrices of step i, once each, in the order they're drawn; in a step of whole layers, each kind once
export function linksOf(i: number): Link[] {
  const s = STATIONS[i]
  const seen = new Map<string, Link>()
  for (const mat of [...(s.sharedInputs ?? []), ...(s.reads ?? [])]) {
    seen.set(mat.id, { mat, role: "input", color: DATA, from: madeIn(mat.id) })
  }
  for (const p of s.plates) {
    const id = listedId(s, p)
    const params = p.role === "weight" ? p.mat.rows.count * p.mat.cols.count * (p.mat.heads ?? 1) : undefined
    const known = seen.get(id)
    if (known) {
      // one more layer's copy of a kind already listed
      if (known.layers) {
        known.layers++
        if (params) known.params! += params
      }
      continue
    }
    if (id !== p.mat.id) {
      seen.set(id, { mat: { ...p.mat, id, sym: p.mat.layer!.sym }, role: p.role, color: p.color, params, layers: 1 })
      continue
    }
    const l: Link = { mat: p.mat, role: p.role, color: p.color, params }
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

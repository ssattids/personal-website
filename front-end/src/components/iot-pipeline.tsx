import { motion, useReducedMotion } from "motion/react"

import { Chip } from "@/components/chip"
import { STREAM_PERIOD, streamTransition } from "@/lib/stream"

// Data streams out of a data center along three wires into an ML chip, whose scatter plots stream on to the software on a computer
// screen. One wire leaves the top of the racks, a little left of centre, one
// the side of the cooling units, and one the front edge of the floor, a little
// right; each bends into a pin. Data leaves as a glowing streak sweeping down
// every wire at once, at the same speed, so all three glow alike.
const LANE = 56
// width of the plots riding the wire out of the chip
const ITEM = 7
// the glowing streak on the data center's wires: length in px, speed in px/s,
// and the pause before the next one
const STREAK = 18
const STREAK_SPEED = 44
const STREAK_PAUSE = 0.4
// heights in px: the whole visual, the data center drawing, the chip
const H = 48
const DC_H = 40
const CHIP = 32
// the chip's pins, as fractions of its height
const PIN_TOP = 0.3
const PIN_MIDDLE = 0.5
const PIN_BOTTOM = 0.7
// where the wires run above and below the data center, px from the top
const ABOVE = 3
const BELOW = H - 3
// how far before the chip each wire bends towards its pin
const BEND = 16
// each plot's points as [x, y] fractions of its axes
const PLOTS = [
  [[0.15, 0.7], [0.45, 0.4], [0.8, 0.15]],
  [[0.2, 0.25], [0.5, 0.6], [0.8, 0.35]],
  [[0.15, 0.2], [0.5, 0.45], [0.75, 0.75]],
]
// the app on the screen: a sidebar beside a dashboard of cards, two small
// stat cards over a wide one with a line chart; the chart's points are
// [x, y] fractions of the card
const TREND = [[0, 0.75], [0.25, 0.55], [0.5, 0.65], [0.75, 0.3], [1, 0.2]]

// The three wires as SVG paths in px, from their spot on the data center to the
// chip's pins.
function wirePaths() {
  const vb = dataCenterBox()
  const scale = DC_H / vb.h
  const dcTop = (H - DC_H) / 2
  const toPx = ([x, y]: number[]) => [(x - vb.x) * scale, (y - vb.y) * scale + dcTop]
  const chipX = vb.w * scale + LANE
  const chipTop = (H - CHIP) / 2
  const [tx, ty] = toPx(WIRE_TOP)
  // the middle wire runs straight across, leaving the cooling unit's side at
  // the height of its pin
  const [mx] = toPx(WIRE_MIDDLE)
  const [bx, by] = toPx(WIRE_BOTTOM)
  const pinTop = chipTop + PIN_TOP * CHIP
  const pinMiddle = chipTop + PIN_MIDDLE * CHIP
  const pinBottom = chipTop + PIN_BOTTOM * CHIP
  const end = chipX - 3
  const wires = [
    [[tx, ty], [tx, ABOVE], [chipX - BEND, ABOVE], [chipX - BEND, pinTop], [end, pinTop]],
    [[mx, pinMiddle], [end, pinMiddle]],
    [[bx, by], [bx, BELOW], [chipX - BEND, BELOW], [chipX - BEND, pinBottom], [end, pinBottom]],
  ]
  return {
    chipX,
    paths: wires.map((pts) => {
      const length = pts.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - pts[i][0], y - pts[i][1]), 0)
      return { d: `M ${pts.map((p) => p.join(" ")).join(" L ")}`, length }
    }),
  }
}

export function IotPipeline() {
  const reduce = useReducedMotion()
  const { chipX, paths } = wirePaths()
  // every streak runs the longest wire's length, so all three start together and
  // move at the same speed; on a shorter wire it just runs off the end
  const longest = Math.max(...paths.map((p) => p.length))
  const streak = {
    fill: "none",
    strokeDasharray: `${STREAK} ${longest + STREAK}`,
    initial: { strokeDashoffset: STREAK },
    animate: { strokeDashoffset: [STREAK, -longest] },
    transition: {
      duration: (longest + STREAK) / STREAK_SPEED,
      repeat: Infinity,
      ease: "linear" as const,
      repeatDelay: STREAK_PAUSE,
    },
  }

  return (
    <div className="flex items-center" style={{ height: H }} aria-hidden>
      <div className="relative h-full shrink-0" style={{ width: chipX }}>
        <div className="absolute left-0" style={{ top: (H - DC_H) / 2 }}>
          <DataCenter />
        </div>
        <svg className="absolute inset-0 overflow-visible" width={chipX} height={H}>
          {paths.map(({ d }) => (
            <path key={d} d={d} className="fill-none stroke-muted-foreground/25" strokeWidth={1} />
          ))}
        </svg>
        {!reduce && (
          <svg className="pointer-events-none absolute inset-0 overflow-visible" width={chipX} height={H}>
            <defs>
              {/* in user space: a flat wire has no height for a bounding-box region */}
              <filter id="iot-glow" filterUnits="userSpaceOnUse" x={-10} y={-10} width={chipX + 20} height={H + 20}>
                <feGaussianBlur stdDeviation="1.2" />
              </filter>
            </defs>
            {paths.map(({ d }) => (
              <g key={d}>
                <motion.path d={d} {...streak} className="stroke-foreground/70" strokeWidth={3} filter="url(#iot-glow)" />
                <motion.path d={d} {...streak} className="stroke-foreground" strokeWidth={1} />
              </g>
            ))}
          </svg>
        )}
      </div>

      <Chip label="ML" pins={[PIN_TOP, PIN_MIDDLE, PIN_BOTTOM]} />

      <div className="relative h-full overflow-hidden" style={{ width: LANE }}>
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-muted-foreground/25" />
        {!reduce &&
          PLOTS.map((points, k) => (
            <motion.div
              key={k}
              className="absolute left-0 border-b border-l border-muted-foreground bg-background"
              style={{ width: ITEM, height: ITEM, top: "50%", y: "-50%" }}
              initial={{ x: -ITEM }}
              animate={{ x: [-ITEM, LANE] }}
              transition={streamTransition((k * STREAM_PERIOD) / PLOTS.length + 0.4)}
            >
              {points.map(([px, py], i) => (
                <span
                  key={i}
                  className="absolute size-[2px] -translate-x-1/2 translate-y-1/2 rounded-full bg-foreground/80"
                  style={{ left: `${px * 100}%`, bottom: `${py * 100}%` }}
                />
              ))}
            </motion.div>
          ))}
      </div>

      {/* the software on more than one device: a desktop, with a phone standing
          in front of its bottom-right corner showing the same app */}
      <div className="relative flex flex-col items-center pr-[8px]">
        <div className="flex h-8 w-10 flex-col overflow-hidden rounded-[4px] border border-muted-foreground/60">
          <div className="flex h-[5px] shrink-0 items-center gap-[2px] border-b border-muted-foreground/30 px-[3px]">
            {[0, 1, 2].map((d) => (
              <span key={d} className="size-[2px] rounded-full bg-muted-foreground/60" />
            ))}
          </div>
          <div className="flex min-h-0 flex-1">
            <div className="w-1.5 border-r border-muted-foreground/30 bg-muted-foreground/15" />
            <div className="flex min-h-0 flex-1 flex-col gap-[2px] p-[2px]">
              <div className="flex flex-1 gap-[2px]">
                {[0.7, 0.45].map((w) => (
                  <div key={w} className="flex flex-1 flex-col justify-end gap-px rounded-[1px] border border-muted-foreground/40 p-px">
                    <span className="h-[2px] rounded-[0.5px] bg-foreground/60" style={{ width: `${w * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="min-h-0 flex-[1.4] rounded-[1px] border border-muted-foreground/40 p-px">
                <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="size-full overflow-visible">
                  <polyline
                    points={TREND.map((p) => p.join(",")).join(" ")}
                    className="fill-none stroke-foreground/60"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
        <span className="h-[4px] w-[2px] bg-muted-foreground/60" />
        <span className="h-px w-4 rounded-full bg-muted-foreground/60" />

        <div className="absolute right-0 bottom-0 flex h-[22px] w-[13px] flex-col gap-px rounded-[2.5px] border border-muted-foreground/60 bg-background p-px">
          <span className="mx-auto mb-px h-px w-[4px] shrink-0 rounded-full bg-muted-foreground/60" />
          <div className="flex h-[5px] shrink-0 flex-col justify-end rounded-[1px] border border-muted-foreground/40 p-px">
            <span className="h-px w-3/4 bg-foreground/60" />
          </div>
          <div className="min-h-0 flex-1 rounded-[1px] border border-muted-foreground/40 p-px">
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="size-full overflow-visible">
              <polyline
                points={TREND.map((p) => p.join(",")).join(" ")}
                className="fill-none stroke-foreground/60"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}

// The data center: rows of racks standing on a floor, drawn in isometric
// projection. Each row is one box whose front face is split into racks, each
// rack with a few server units and a green status light. Cooling units with
// a fan stand beside the first row, fed by a liquid cooling pipe overhead.
const RACKS = 3
const ROWS_Y = [0, 1.8, 3.6]
const RACK_H = 2
const SERVERS = 4
const FLOOR = { x0: -0.4, x1: RACKS + 1.9, y0: -0.4, y1: 5 }
// cooling units: x span, their y starts, height; the pipe runs at PIPE_Z
const COOLER = { x0: RACKS + 0.8, x1: RACKS + 1.6, depth: 0.7, h: 1.6 }
const COOLERS_Y = [0, 1]
const PIPE_Z = 2.6
const PIPE_X = (COOLER.x0 + COOLER.x1) / 2
const FAN_R = 0.27
const S = 5
const COS = Math.cos(Math.PI / 6)

// isometric screen point of (x along a row, y across rows, z up)
function iso(x: number, y: number, z = 0) {
  return [(x - y) * COS * S, ((x + y) / 2 - z) * S]
}

function poly(...pts: [number, number, number][]) {
  return pts.map((p) => iso(...p).join(",")).join(" ")
}

const PIPE: [number, number, number][] = [
  [FLOOR.x0 + 0.2, FLOOR.y0 + 0.2, PIPE_Z],
  [PIPE_X, FLOOR.y0 + 0.2, PIPE_Z],
  [PIPE_X, COOLERS_Y[COOLERS_Y.length - 1] + COOLER.depth / 2, PIPE_Z],
]

const MIN_X = iso(FLOOR.x0, FLOOR.y1)[0]
const MAX_X = iso(FLOOR.x1, FLOOR.y0)[0]
const MIN_Y = iso(...PIPE[0])[1]
const MAX_Y = iso(FLOOR.x1, FLOOR.y1)[1]

// where the wires leave the drawing: the top of the back row near its left
// end, the side of the back cooling unit, and the floor's front edge past the
// last row
const WIRE_TOP = iso(0, 0.6, RACK_H)
const WIRE_MIDDLE = iso(COOLER.x1, COOLERS_Y[0] + COOLER.depth / 2, COOLER.h / 2)
const WIRE_BOTTOM = iso(FLOOR.x1, 3.8)

function dataCenterBox() {
  return { x: MIN_X - 0.5, y: MIN_Y - 0.5, w: MAX_X - MIN_X + 1, h: MAX_Y - MIN_Y + 1 }
}

function DataCenter() {
  const vb = dataCenterBox()
  return (
    <svg
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      className="shrink-0"
      style={{ height: DC_H }}
      strokeLinejoin="round"
    >
      <polygon
        points={poly([FLOOR.x0, FLOOR.y0, 0], [FLOOR.x1, FLOOR.y0, 0], [FLOOR.x1, FLOOR.y1, 0], [FLOOR.x0, FLOOR.y1, 0])}
        className="fill-muted-foreground/10 stroke-muted-foreground/40"
        strokeWidth={0.5}
      />
      {ROWS_Y.map((y) => {
        const front = y + 1
        return (
          <g key={y} strokeWidth={0.5} className="stroke-muted-foreground">
            <polygon
              points={poly([0, y, RACK_H], [RACKS, y, RACK_H], [RACKS, front, RACK_H], [0, front, RACK_H])}
              className="fill-muted-foreground/40"
            />
            <polygon
              points={poly([RACKS, y, 0], [RACKS, front, 0], [RACKS, front, RACK_H], [RACKS, y, RACK_H])}
              className="fill-muted-foreground/60"
            />
            <polygon
              points={poly([0, front, 0], [RACKS, front, 0], [RACKS, front, RACK_H], [0, front, RACK_H])}
              className="fill-background"
            />
            {Array.from({ length: RACKS }, (_, r) => (
              <g key={r}>
                {r > 0 && <polyline points={poly([r, front, 0], [r, front, RACK_H])} className="fill-none" />}
                {Array.from({ length: SERVERS }, (_, u) => {
                  const z = ((u + 0.5) / SERVERS) * RACK_H
                  return (
                    <polyline
                      key={u}
                      points={poly([r + 0.2, front, z], [r + 0.8, front, z])}
                      className="fill-none stroke-muted-foreground/70"
                      strokeWidth={0.6}
                    />
                  )
                })}
                <polyline
                  points={poly([r + 0.2, front, RACK_H * 0.88], [r + 0.4, front, RACK_H * 0.88])}
                  className="fill-none stroke-green-400"
                  strokeWidth={0.8}
                />
              </g>
            ))}
          </g>
        )
      })}
      {COOLERS_Y.map((y) => {
        const { x0, x1, h } = COOLER
        const front = y + COOLER.depth
        const cx = (x0 + x1) / 2
        const fan = Array.from({ length: 16 }, (_, i): [number, number, number] => {
          const a = (i / 16) * 2 * Math.PI
          return [cx + FAN_R * Math.cos(a), front, h * 0.62 + FAN_R * Math.sin(a)]
        })
        return (
          <g key={y} strokeWidth={0.5} className="stroke-muted-foreground">
            <polygon points={poly([x0, y, h], [x1, y, h], [x1, front, h], [x0, front, h])} className="fill-muted-foreground/40" />
            <polygon points={poly([x1, y, 0], [x1, front, 0], [x1, front, h], [x1, y, h])} className="fill-muted-foreground/60" />
            <polygon points={poly([x0, front, 0], [x1, front, 0], [x1, front, h], [x0, front, h])} className="fill-background" />
            <polygon points={poly(...fan)} className="fill-none stroke-sky-400" strokeWidth={0.6} />
            {[0.15, 0.25].map((f) => (
              <polyline
                key={f}
                points={poly([x0 + 0.15, front, h * f], [x1 - 0.15, front, h * f])}
                className="fill-none stroke-muted-foreground/70"
                strokeWidth={0.6}
              />
            ))}
            <polyline points={poly([cx, y + COOLER.depth / 2, h], [cx, y + COOLER.depth / 2, PIPE_Z])} className="fill-none stroke-sky-400" strokeWidth={0.8} />
          </g>
        )
      })}
      <polyline points={poly(...PIPE)} className="fill-none stroke-sky-400" strokeWidth={0.8} strokeLinecap="round" />
    </svg>
  )
}

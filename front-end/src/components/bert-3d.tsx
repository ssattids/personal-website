import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type Ref,
  type RefObject,
} from "react"
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { Html, Line, OrbitControls } from "@react-three/drei"
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  EdgesGeometry,
  FrontSide,
  type LineBasicMaterial,
  type Mesh,
  LinearMipmapLinearFilter,
  NearestFilter,
  PerspectiveCamera,
  Quaternion,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Color,
} from "three"

import { toThree } from "@/components/embedding-space-3d"
import { Locator, LocatorPath, LocatorScope } from "@/components/locator"
import { Tex } from "@/components/tex"
import { useTheme } from "@/components/theme-provider"
import { cn } from "@/lib/utils"
import {
  FRAMES,
  LAYER,
  TEXT_LINKS,
  SCENE_MAX,
  SCENE_MIN,
  STATIONS,
  linksOf,
  listedId,
  plateCenter,
  shape,
  type Frame,
  type Plate,
  type ScalePlane,
  type Side,
  type V3,
} from "@/notes/bert-3d-model"

const FOV = 35
const SCRUB_MS = 200
const FLY_MS = 900
// the camera looks at every step, and the overview, from the same angle: nearly straight on, a little to the right
// and above, azimuth 7° and elevation 6°
const AZIMUTH = (7 * Math.PI) / 180
const ELEVATION = (6 * Math.PI) / 180
const VIEW_DIR = new Vector3(
  Math.cos(ELEVATION) * Math.sin(AZIMUTH),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.cos(AZIMUTH),
)
// Look across the head axis as well as the broad face of the projection weights.
const STACK_DIR = new Vector3(0.65, 0.3, 1).normalize()
// how strongly a matrix is drawn: in the step on show, in the step on show but not the matrix picked, in the overview
const LIT = 1
const SIDELINED = 0.4
const OVERVIEW = 0.8
// the other steps fade well back, so the one on show stands out, a little more with each step away
const FADE = [LIT, 0.25, 0.18, 0.12]
const strengthOf = (active: number, i: number, picked: boolean) =>
  i === active ? (picked ? LIT : SIDELINED) : FADE[Math.min(Math.abs(i - active), FADE.length - 1)]

// how strongly the lines and labels of a step not on show are drawn
const FAINT = 0.2
const FRAME_LIT = 0.7 // a lit frame's outline
const FAINT_LABEL = 0.25 // how strongly a faint label is drawn, as Label's `faint` draws it
const FRAME_LABEL_FLOOR = 0.85 // the smallest a frame's name gets, as a share of its own size
const FRAME_NAME_PX = 80 // a frame's whole name, "encoder 12", at its own size, with a little to spare
const GRID_CELL = 4 // the scale plane's grid: about this many units a cell
const PLANE_LABEL_ROOM = 16 // world units kept clear left of a step with a scale plane, for its label

// how many steps above and below the one on show the camera keeps in view
const NEIGHBOURS = 1

// which matrices are on show, each kind on its own: the learned weights, and the activations, the data made on the way
// through
export type Show = { weights: boolean; activations: boolean }
// which text the scene writes, each on its own: the names, with the signs and notes, and the sizes
export type Labels = { names: boolean; sizes: boolean }

export type Zoom = { n: number; factor: number }
// a pan button's press: n counts presses, so the same direction twice still moves; dx and dy are -1, 0 or 1, on screen
export type Pan = { n: number; dx: number; dy: number }
const PAN_STEP = 0.08 // how far each pan press moves the camera, as a share of its distance from what it looks at
// a matrix followed from one step to another by its "made in" or "used in" link
export type Trail = { mat: string; from: number; to: number }
// the parts of drei's OrbitControls the camera rig drives
type Controls = {
  target: Vector3
  update: () => void
  addEventListener: (type: "start" | "change", fn: () => void) => void
  removeEventListener: (type: "start" | "change", fn: () => void) => void
}

// The explorer's 3D scene. `active` is the step on show, or null for the overview of every step; `focus` names the
// matrix picked in it. Clicking a matrix calls onSelect with its step and its id.
export default function Bert3D({
  active,
  focus,
  trail,
  zoom,
  pan,
  turnBack,
  refit,
  inset = 0,
  show = { weights: true, activations: true },
  labels = { names: true, sizes: true },
  onSelect,
}: {
  active: number | null
  focus: string | null
  trail: Trail | null
  zoom: Zoom
  pan: Pan
  // presses of the two reset buttons: one turns the camera back to the angles the view opened at, where it is; the
  // other puts it back where the view opened, angles, zoom and all
  turnBack: number
  refit: number
  // how many pixels of the canvas's left side something covers, like the sidebar: the scene centres in the rest
  inset?: number
  // the kinds of matrix on show, and their labels
  show?: Show
  labels?: Labels
  onSelect: (step: number | null, mat?: string) => void
}) {
  const overlay = useRef<HTMLDivElement>(null)
  const angles = useRef<HTMLSpanElement>(null)
  const zoomed = useRef<HTMLSpanElement>(null)
  // the distance the camera was last fitted at, for a step: zoom 1×
  const fit = useRef(0)
  // the distance step 1 is fitted at, where the labels are their own size
  const textAt = useRef(0)
  return (
    <div className="relative isolate size-full">
      <Canvas frameloop="demand" camera={{ fov: FOV, near: 0.1, far: 4000 }} dpr={[1, 2]} className="touch-none">
        <Overlay value={overlay}>
          <Scene active={active} focus={focus} trail={trail} show={show} labels={labels} onSelect={onSelect} />
        </Overlay>
        <Rig
          active={active}
          trail={trail}
          zoom={zoom}
          pan={pan}
          turnBack={turnBack}
          refit={refit}
          inset={inset}
          onFit={(d, d1) => {
            fit.current = d
            textAt.current = d1
          }}
        />
        <TextScale overlay={overlay} textAt={textAt} />
        <OrbitControls makeDefault enableZoom={false} enableDamping={false} rotateSpeed={0.6} screenSpacePanning />
        <WatchAngles
          onChange={(text, distance) => {
            if (angles.current) angles.current.textContent = text
            if (zoomed.current)
              zoomed.current.textContent = `zoom ${(fit.current ? fit.current / distance : 1).toFixed(2)}×`
          }}
        />
      </Canvas>
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {/* the camera's angles and zoom, at the bottom right */}
      <div className="pointer-events-none absolute right-2 bottom-2 flex items-center gap-2 rounded-md border bg-card/90 px-2 py-1 font-mono text-[11px] text-muted-foreground">
        <Locator name="viewing-angles" className="pointer-events-auto">
          <span ref={angles} />
        </Locator>
        <span aria-hidden>·</span>
        <Locator name="zoom-level" className="pointer-events-auto">
          <span ref={zoomed} />
        </Locator>
      </div>
    </div>
  )
}

// reports the camera's angles around what it looks at, in whole degrees, and its distance from it, as it moves:
// azimuth, turned left of straight on (negative) or right; elevation, up from level. They're written straight to the
// page, so turning doesn't re-render the scene
function WatchAngles({ onChange }: { onChange: (text: string, distance: number) => void }) {
  const { camera } = useThree()
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  useEffect(() => {
    if (!controls) return
    const read = () => {
      const v = camera.position.clone().sub(controls.target)
      const d = v.clone().normalize()
      const deg = (r: number) => Math.round((r * 180) / Math.PI)
      onChange(`azimuth ${deg(Math.atan2(d.x, d.z))}° · elevation ${deg(Math.asin(d.y))}°`, v.length())
    }
    read()
    controls.addEventListener("change", read)
    return () => controls.removeEventListener("change", read)
  }, [controls, camera, onChange])
  return null
}

// the labels and buttons pinned in the scene all go in one overlay over the canvas. Left to itself, drei's Html finds
// its container only after its first render, makes its React root twice, and the first step change then throws
const Overlay = createContext<RefObject<HTMLDivElement | null>>({ current: null })

// The labels are part of the scene: they grow and shrink with it as the camera comes nearer or goes further. They're
// their own size at `textAt`, the distance step 1 is fitted at, so step 1 always reads the same. The scale goes on the
// overlay as --text-scale, which every label takes; until the camera is first placed it's unset, and the labels hidden.
// Rendered after the Rig, so each frame reads the camera where the Rig has just put it.
function TextScale({ overlay, textAt }: { overlay: RefObject<HTMLDivElement | null>; textAt: RefObject<number> }) {
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  useFrame(({ camera }) => {
    const el = overlay.current
    if (!el || !controls || !textAt.current) return
    const scale = String(textAt.current / camera.position.distanceTo(controls.target))
    if (el.style.getPropertyValue("--text-scale") !== scale) el.style.setProperty("--text-scale", scale)
  })
  return null
}

// `locate` wraps what's pinned in a Locator of that name, under the explorer's own. Html renders in its own React root,
// which the Locator context doesn't reach, so the id around the scene is read here and handed on by hand. `place`
// classes a box around the Locator, to shift it beside its point: shifted inside, the Locator's id would sit astray.
// What's pinned is scaled by --text-scale about its point, the box's top left; with a `floor`, never smaller than that,
// though still hidden until the camera is placed and --text-scale set
function Pin({
  locate,
  place,
  floor,
  children,
  ...props
}: ComponentProps<typeof Html> & { locate?: string; place?: string; floor?: number }) {
  const overlay = useContext(Overlay)
  return (
    <LocatorPath>
      {(path) => {
        const inner = locate ? (
          <LocatorScope path={path}>
            {/* the overlay lets the pointer through to the scene; a Locator takes it, so hovering shows its id */}
            <Locator name={locate} className="pointer-events-auto">
              {children}
            </Locator>
          </LocatorScope>
        ) : (
          children
        )
        return (
          <Html portal={overlay as RefObject<HTMLElement>} {...props}>
            <div
              style={{
                transform: floor
                  ? `scale(max(var(--text-scale, 0), min(var(--text-scale, 0) * 1000, ${floor})))`
                  : "scale(var(--text-scale, 0))",
                transformOrigin: "0 0",
              }}
            >
              {place ? <div className={place}>{inner}</div> : inner}
            </div>
          </Html>
        )
      }}
    </LocatorPath>
  )
}

// the nearest the camera can sit, looking at `centre` from along `dir`, with every corner of the box on screen
const FILL = 0.88 // how much of the screen's half-width and half-height the box may take
function fitDistance(min: V3, max: V3, centre: Vector3, dir: Vector3, aspect: number) {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 10000)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (k) => new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]),
  )
  const fits = (d: number) => {
    cam.position.copy(centre).addScaledVector(dir, d)
    cam.lookAt(centre)
    cam.updateMatrixWorld()
    return corners.every((c) => {
      const v = c.clone().project(cam)
      return v.z < 1 && Math.abs(v.x) <= FILL && Math.abs(v.y) <= FILL
    })
  }
  let lo = 1
  let hi = 8000
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) hi = mid
    else lo = mid
  }
  return hi
}

// how the camera looks at a step, or the overview: the heads' stacks are solid, seen from the front right and above and
// fitted on their own; the rest are seen nearly straight on
function viewOf(active: number | null) {
  const solid = active !== null && !!STATIONS[active].heads
  const dir = solid ? STACK_DIR : VIEW_DIR
  return { solid, dir }
}

// each scale plane's grid, as pairs of points, one pair a line: its outline and the lines across it, the cells as near
// GRID_CELL square as divide it evenly
const GRIDS = new Map(
  STATIONS.flatMap((s) =>
    s.planes.map((g): [ScalePlane, V3[]] => {
      const [x0, y, z0] = g.min
      const [x1, , z1] = g.max
      const nx = Math.max(1, Math.round((x1 - x0) / GRID_CELL))
      const nz = Math.max(1, Math.round((z1 - z0) / GRID_CELL))
      const across = Array.from({ length: nx + 1 }, (_, i): V3[] => {
        const x = x0 + ((x1 - x0) * i) / nx
        return [[x, y, z0], [x, y, z1]]
      })
      const deep = Array.from({ length: nz + 1 }, (_, j): V3[] => {
        const z = z0 + ((z1 - z0) * j) / nz
        return [[x0, y, z], [x1, y, z]]
      })
      return [g, [...across, ...deep].flat()]
    }),
  ),
)

// where the camera looks at a step, or the overview, from, on a canvas of this aspect: the point it looks at, the way
// to it and how far off
function fitOf(active: number | null, trail: Trail | null, aspect: number) {
  let [min, max] = active === null ? [SCENE_MIN, SCENE_MAX] : [STATIONS[active].min, STATIONS[active].max]
  const grow = (c: V3) => {
    min = min.map((v, a) => Math.min(v, c[a])) as V3
    max = max.map((v, a) => Math.max(v, c[a])) as V3
  }
  // Multi-head projections already include the shared input in their bounds.
  // Fit those tightly so the depth of the weight blocks stays visible.
  // a solid step is fitted on its own; a flat one keeps its neighbours in view, but not a whole layer, which is far
  // taller than a step. A whole layer is fitted on its own, frame and all
  const { solid, dir } = viewOf(active)
  if (active !== null && !solid) {
    const s = STATIONS[active]
    const near = s.whole ? [] : STATIONS.slice(Math.max(0, active - NEIGHBOURS), active + NEIGHBOURS + 1)
    for (const t of near.filter((t) => !t.whole)) {
      grow(t.min)
      grow(t.max)
    }
    for (const f of s.whole ? FRAMES.filter((f) => s.layers?.includes(f.layer)) : []) {
      grow(f.min)
      grow(f.max)
    }
    // and every matrix it reads, where that was made, with the lines bringing them in: an add's residual comes from
    // three steps up, round the left of the steps between
    const reads = linksOf(active).flatMap((l) =>
      l.role === "input" && l.from !== undefined && l.from >= 0
        ? STATIONS[l.from].plates.filter((p) => p.mat.id === l.mat.id)
        : [],
    )
    reads.flatMap(corners).forEach(grow)
    STATIONS[active].traces.flatMap((t) => t.points).forEach(grow)
  }
  // a followed matrix keeps its plates in the step it left on screen too
  if (active !== null && trail?.to === active) trailPlates(trail, trail.from).flatMap(corners).forEach(grow)
  // room either side for the labels beside the matrices
  const pad = active === null ? 0 : solid ? 1.4 + 0.08 * (max[0] - min[0]) : 3 + 0.08 * (max[0] - min[0])
  // and room on the left for a scale plane's label, written off its front-left corner
  const room = active !== null && STATIONS[active].planes.length ? PLANE_LABEL_ROOM : 0
  const lo: V3 = [min[0] - pad - room, min[1] - 1, min[2]]
  const hi: V3 = [max[0] + pad, max[1] + 1, max[2]]
  const centre = new Vector3(...lo).add(new Vector3(...hi)).multiplyScalar(0.5)
  return { centre, dir, dist: fitDistance(lo, hi, centre, dir, aspect) }
}

// flies the camera to the step on show, or back to the overview, and dollies it in and out for the zoom buttons
function Rig({
  active,
  trail,
  zoom,
  pan,
  turnBack,
  refit,
  inset,
  onFit,
}: {
  active: number | null
  trail: Trail | null
  zoom: Zoom
  pan: Pan
  turnBack: number
  refit: number
  inset: number
  // told the distance each step is fitted at, and the distance step 1 would be fitted at
  onFit: (distance: number, step1: number) => void
}) {
  const { camera, size, invalidate } = useThree()
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  // `orbit` swings the camera round what it looks at, rather than straight across, so turning doesn't pull it in
  const fly = useRef<{
    t0: number
    ms: number
    scrub: boolean
    orbit: boolean
    fromP: Vector3
    fromT: Vector3
    toP: Vector3
    toT: Vector3
  } | null>(null)
  const placed = useRef(false)

  const start = (toP: Vector3, toT: Vector3, scrub = false, orbit = false) => {
    if (!controls) return
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    fly.current = {
      t0: performance.now(),
      scrub,
      orbit,
      ms: reduce || !placed.current ? 0 : scrub ? SCRUB_MS : FLY_MS,
      fromP: camera.position.clone(),
      fromT: controls.target.clone(),
      toP,
      toT,
    }
    placed.current = true
    invalidate()
  }

  useEffect(() => {
    // fitted to the part of the canvas left uncovered
    const aspect = Math.max(size.width - inset, 1) / size.height
    const { centre, dir, dist } = fitOf(active, trail, aspect)
    onFit(dist, fitOf(0, null, aspect).dist)
    start(centre.clone().addScaledVector(dir, dist), centre)
    // only a new step, or the reset button, re-fits the camera; a resize keeps wherever the reader turned it
  }, [active, trail, controls, refit])

  // Accumulate quick presses at the pending destination, but glide from the visible pose.
  const scrubFrom = (target: Vector3) => {
    const f = fly.current
    return f?.scrub ? { position: f.toP, target: f.toT } : { position: camera.position, target }
  }

  useLayoutEffect(() => {
    if (!zoom.n || !controls) return
    const { position, target } = scrubFrom(controls.target)
    start(position.clone().sub(target).multiplyScalar(zoom.factor).add(target), target.clone(), true)
  }, [zoom.n])

  // back to the angles the view opened at, swung round what the camera looks at now, at the same distance: the step
  // and the zoom stay as they are
  useLayoutEffect(() => {
    if (!turnBack || !controls) return
    const { position, target } = scrubFrom(controls.target)
    const dist = position.distanceTo(target)
    start(target.clone().addScaledVector(viewOf(active).dir, dist), target.clone(), false, true)
  }, [turnBack])

  useLayoutEffect(() => {
    if (!pan.n || !controls) return
    const { position, target } = scrubFrom(controls.target)
    const step = position.distanceTo(target) * PAN_STEP
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    const delta = right.multiplyScalar(pan.dx * step).addScaledVector(up, pan.dy * step)
    start(position.clone().add(delta), target.clone().add(delta), true)
  }, [pan.n])

  // dragging takes over from a flight
  useEffect(() => {
    if (!controls) return
    const stop = () => (fly.current = null)
    controls.addEventListener("start", stop)
    return () => controls.removeEventListener("start", stop)
  }, [controls])

  // the picture slides right by half the covered width, so its middle is the uncovered part's middle; it eases there
  // as the sidebar slides in or out
  const shift = useRef(inset / 2)
  useEffect(() => invalidate(), [inset, invalidate])
  useFrame(() => {
    const to = inset / 2
    shift.current = Math.abs(to - shift.current) < 0.5 ? to : shift.current + (to - shift.current) * 0.2
    if (shift.current !== to) invalidate()
    const v = (camera as PerspectiveCamera).view
    if (!v || v.offsetX !== -shift.current || v.fullWidth !== size.width || v.fullHeight !== size.height)
      (camera as PerspectiveCamera).setViewOffset(size.width, size.height, -shift.current, 0, size.width, size.height)
  })

  useFrame(() => {
    const f = fly.current
    if (!f || !controls) return
    const t = f.ms ? Math.min((performance.now() - f.t0) / f.ms, 1) : 1
    const e = f.scrub ? 1 - (1 - t) ** 3 : t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    controls.target.lerpVectors(f.fromT, f.toT, e)
    if (f.orbit) {
      const from = f.fromP.clone().sub(f.fromT)
      const to = f.toP.clone().sub(f.toT)
      const dist = from.length() + (to.length() - from.length()) * e
      const turn = new Quaternion().setFromUnitVectors(from.clone().normalize(), to.normalize())
      const dir = from.normalize().applyQuaternion(new Quaternion().slerp(turn, e))
      camera.position.copy(controls.target).addScaledVector(dir, dist)
    } else camera.position.lerpVectors(f.fromP, f.toP, e)
    controls.update()
    if (t < 1) invalidate()
    else fly.current = null
  })
  return null
}

// the plates of a followed matrix in one of its two steps
const trailPlates = (t: Trail, i: number) => STATIONS[i].plates.filter((p) => p.mat.id === t.mat)
const corners = (p: Plate): V3[] => [
  p.origin,
  add(p.origin, p.colVec),
  add(p.origin, p.rowVec),
  add(add(p.origin, p.colVec), p.rowVec),
]

// Coming into a step of whole layers, the data passes through them in turn: each layer lights as it's reached, the
// last as the camera arrives. Each plate and frame dims itself until its layer's moment, frame by frame, so the scene
// doesn't draw again for each layer. The moment layer n is reached, or nothing with reduced motion or outside such a
// step
function sweepOf(active: number | null) {
  const layers = active !== null && STATIONS[active].whole ? STATIONS[active].layers : undefined
  if (!layers || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => undefined
  const t0 = performance.now()
  const each = FLY_MS / layers.length
  return (n: number) => (layers.includes(n) ? t0 + layers.indexOf(n) * each : undefined)
}
const SWEEP_DIM = FADE[1] // how strongly a layer the sweep hasn't reached yet is drawn

function Scene({
  active,
  focus,
  trail,
  show,
  labels,
  onSelect,
}: {
  active: number | null
  focus: string | null
  trail: Trail | null
  show: Show
  labels: Labels
  onSelect: (step: number | null, mat?: string) => void
}) {
  const { theme } = useTheme()
  const { invalidate } = useThree()
  // three.js can't read oklch() or var(), so resolve each colour once per theme
  const palette = useMemo(() => {
    const css = new Set<string>(["var(--foreground)", "var(--muted-foreground)", LAYER])
    STATIONS.forEach((s) => s.plates.forEach((p) => css.add(p.color)))
    return new Map([...css].map((c) => [c, toThree(c)]))
  }, [theme])
  const col = (c: string) => palette.get(c)!
  // every texture, made once and shared by every plate drawing it, and freed when the scene goes
  const textures = useMemo(() => new Map<string, DataTexture>(), [])
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures])
  const ink = col("var(--foreground)")
  const muted = col("var(--muted-foreground)")
  // the sweep starts each time a step of whole layers comes on show
  const reachedAt = useMemo(() => sweepOf(active), [active])
  useLayoutEffect(() => invalidate(), [active, focus, trail, theme, show, labels, invalidate])
  const { names, sizes } = labels
  // The lines and the scale plane join the two kinds of matrix, so they show whenever both kinds do, labels or not:
  // they're part of the drawing. The signs and notes sit on the lines, so they go with them, and with the names; the
  // raw sentence and its tokens are the input itself, not signs on the drawing, so they always show.
  const both = show.weights && show.activations
  const lines = both
  const signs = lines && names
  // the followed matrix's plates in the step it came from, lit and labelled as if that step were on show
  const destination = trail && active === trail.to ? trailPlates(trail, trail.to) : []
  const left = trail && destination.length ? trailPlates(trail, trail.from) : []
  const shared = active === null ? undefined : STATIONS[active].sharedInputs
  const strengthOfPlate = (i: number, p: Plate) => {
    if (active === null) return OVERVIEW
    if (left.includes(p) || (shared?.includes(p.mat) && (!focus || focus === p.mat.id))) return LIT
    return strengthOf(active, i, !focus || listedId(STATIONS[i], p) === focus)
  }
  // the matrix under the pointer, handed to its Locator without drawing the scene again
  const hover = useRef<ShowLocator>(null)
  const pick = (i: number, id?: string) => (e: ThreeEvent<MouseEvent>) => {
    // a drag that turns the camera ends in a click too; only a still click picks
    if (e.delta > 4) return
    e.stopPropagation()
    onSelect(i, id)
  }

  return (
    <>
      {STATIONS.map((s, i) => {
        const on = active === i
        // in the overview no step is faint
        const faint = active !== null && !on
        const shown = (p: Plate) => (p.role === "weight" ? show.weights : show.activations)
        const plates = s.plates.filter(shown)
        return (
          <group key={s.id}>
            {/* keyed by place in the whole list, not the filtered one, so each matrix keeps its own mesh as the other
                kind hides and shows: a mesh handed another matrix keeps the old one's position and scale */}
            {s.plates.map((p, k) => shown(p) && (
              <PlateMesh
                key={k}
                plate={p}
                textures={textures}
                dimUntil={on && p.mat.layer ? reachedAt(p.mat.layer.n) : undefined}
                color={col(p.color)}
                strength={strengthOfPlate(i, p)}
                picked={on && focus !== null && listedId(s, p) === focus}
                onClick={pick(i, listedId(s, p))}
                onHover={(over) => hover.current?.(over ? { step: s.id, plate: p } : null)}
              />
            ))}

            {/* where the drawing changes scale: a flat grey grid, every line dashed, so it can't be taken for a matrix,
                and the two scales written off its front-left corner, clear of the long token table */}
            {both &&
              s.planes.map((g, k) => {
                const [x0, y] = g.min
                const [, , z1] = g.max
                return (
                  <group key={k}>
                    <Line
                      points={GRIDS.get(g)!}
                      segments
                      dashed
                      dashSize={0.6}
                      gapSize={0.4}
                      color={muted}
                      transparent
                      opacity={faint ? FAINT : 0.7}
                      lineWidth={1}
                    />
                    {names && (
                      <Label at={[x0 - 0.6, y, z1]} side="left" locate={`${s.id} › scale-plane`} faint={faint}>
                        {g.lines.map((l) => (
                          <span key={l} className="block text-right text-muted-foreground">
                            {l}
                          </span>
                        ))}
                      </Label>
                    )}
                  </group>
                )
              })}

            {/* every step's lines and labels, always: the step on show's at full strength, the others faint */}
            {lines &&
              s.traces.map((t, k) => (
                <Line
                  key={k}
                  points={t.points}
                  color={t.color ? col(t.color) : ink}
                  lineWidth={t.color ? 1.5 : 2}
                  transparent
                  opacity={faint ? FAINT : 1}
                />
              ))}
            {/* a stack of heads is named only while it's on show, and whole layers only where a matrix is picked, in
                every layer: their many names would crowd the steps around them, and each other */}
            {plates
              .filter((p) => (on ? !s.whole || listedId(s, p) === focus : !(s.heads || s.whole)))
              .map((p, k) => (
                <PlateLabels
                  key={k}
                  plate={p}
                  step={s.id}
                  names={names}
                  sizes={sizes}
                  faint={faint && !shared?.includes(p.mat)}
                  onPick={() => onSelect(i, listedId(s, p))}
                />
              ))}
            {names && s.heads && !on && (
              <Label at={[0, s.min[1], s.min[2]]} locate={s.id} faint={faint}>
                Q, K, V · {s.heads} heads
              </Label>
            )}
            {s.signs.map(
              (g, k) =>
                (signs || g.input) && (
                  <Label
                    key={k}
                    at={g.at}
                    side={g.side ?? "centre"}
                    locate={`${s.id} › sign-${k + 1}`}
                    big={g.big}
                    faint={faint}
                  >
                    {g.text === "⊕" ? (
                      <span className="grid size-3 place-items-center rounded-full border border-current bg-card text-[10px] leading-none">+</span>
                    ) : (
                      <span className={g.big ? "text-foreground" : "text-muted-foreground"}>{g.text}</span>
                    )}
                  </Label>
                ),
            )}
          </group>
        )
      })}
      {lines && <TextLinks ink={muted} active={active} />}
      {/* the encoder frames are labels too: they go with the names */}
      {names &&
        FRAMES.map((f) => (
          <LayerFrame
            key={f.layer}
            frame={f}
            color={col(LAYER)}
            lit={active === null || !!STATIONS[active].layers?.includes(f.layer)}
            dimUntil={reachedAt(f.layer)}
          />
        ))}
      <MatrixLocator ref={hover} />

      {/* what the step on show reads part of, named where it was made, though its step may name nothing */}
      {active !== null &&
        STATIONS.flatMap((t) =>
          t.plates
            .filter((p) => STATIONS[active].reads?.includes(p.mat))
            .map((p) => (
              <PlateLabels
                key={`${t.id} ${p.mat.id}`}
                plate={p}
                step={t.id}
                names={names}
                sizes={sizes}
                onPick={() => onSelect(active, p.mat.id)}
              />
            )),
        )}

      {/* the followed matrix where it was, labelled, and a dashed line in its colour from there to where it is now */}
      {left.map((p, k) => (
        <PlateLabels key={k} plate={p} step={STATIONS[trail!.from].id} names={names} sizes={sizes} />
      ))}
      {lines && trail && left.length > 0 && (
        <Line
          points={[plateCenter(left[0]), plateCenter(destination[0])]}
          color={col(left[0].color)}
          lineWidth={2}
          dashed
          dashSize={0.5}
          gapSize={0.3}
        />
      )}
    </>
  )
}

// Every matrix in the scene, data or weights, has a Locator of its own, `step › matrix`. A matrix is drawn on the
// canvas, not in the page, so its Locator can't be hovered itself: the one the pointer is on shows its id just over the
// middle of its top edge, clear of the matrix, so it doesn't come up under the pointer and take it off the matrix. The
// id stays a moment after the pointer leaves the matrix, long enough to reach it and click it, and for as long as the
// pointer is on it. It sits over the labels.
type Hovered = { step: string; plate: Plate }
const topEdgeMiddle = (p: Plate) => add(p.origin, p.colVec.map((v) => v / 2) as V3)
// shows the Locator of the matrix the pointer came onto, or, given null, hides it a moment later
type ShowLocator = (h: Hovered | null) => void
const LOCATOR_STAYS_MS = 500
function MatrixLocator({ ref }: { ref: Ref<ShowLocator> }) {
  const overlay = useContext(Overlay)
  const { invalidate } = useThree()
  const [hovered, setHovered] = useState<Hovered | null>(null)
  const leaving = useRef<number>(undefined)
  const show: ShowLocator = (h) => {
    clearTimeout(leaving.current)
    if (h) setHovered(h)
    else leaving.current = window.setTimeout(() => setHovered(null), LOCATOR_STAYS_MS)
  }
  useImperativeHandle(ref, () => show)
  useEffect(() => () => clearTimeout(leaving.current), [])
  // the pinned id is placed on the next frame
  useEffect(() => invalidate(), [hovered, invalidate])
  if (!hovered) return null
  return (
    <LocatorPath>
      {(path) => (
        <Html
          portal={overlay as RefObject<HTMLElement>}
          position={topEdgeMiddle(hovered.plate)}
          zIndexRange={[50, 40]}
          style={{ pointerEvents: "none" }}
        >
          {/* the Locator's id sits on its box's top edge: a box this tall, standing on the point, holds it clear */}
          <div
            className="pointer-events-auto -translate-y-full"
            onPointerEnter={() => clearTimeout(leaving.current)}
            onPointerLeave={() => show(null)}
          >
            <LocatorScope path={path}>
              <Locator name={`${hovered.step} › ${hovered.plate.mat.id}`} open>
                <span className="block h-5 w-0" />
              </Locator>
            </LocatorScope>
          </div>
        </Html>
      )}
    </LocatorPath>
  )
}

// An encoder layer's frame: a thin yellow outline, the colour the parameters note draws encoder layers in, named just
// over its top left corner as the parameters note names them, and drawn only with the names. Lit in the overview and
// with any of the layer's steps, faint otherwise. Its name shrinks with the scene only so far, so a far-off view still names all 12. Where the
// columns are too thin on screen for "encoder 12" to fit before the next one's name, it's just the number: the same
// for all 12, from how far apart the frames are on screen on average, though the nearer ones look a little wider.
const firstLeft = new Vector3()
const lastLeft = new Vector3()
function LayerFrame({
  frame,
  color,
  lit,
  dimUntil,
}: {
  frame: Frame
  color: Color
  lit: boolean
  // until when it's faint, as the sweep comes to its layer
  dimUntil?: number
}) {
  const [x0, y0, z] = frame.min
  const [x1, y1] = frame.max
  const overlay = useContext(Overlay)
  const outline = useRef<ComponentRef<typeof Line>>(null)
  const name = useRef<HTMLSpanElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  useFrame(({ camera, size, invalidate }) => {
    // faint, or lit, frame by frame, so the name keeps time with the sweep: the names are drawn in a React root of their
    // own, which comes round to a change later than the scene does
    const waiting = dimUntil !== undefined && performance.now() < dimUntil
    const on = lit && !waiting
    if (outline.current) outline.current.material.opacity = on ? FRAME_LIT : FAINT
    const opacity = on ? "" : String(FAINT_LABEL)
    if (name.current && name.current.style.opacity !== opacity) name.current.style.opacity = opacity
    if (waiting) invalidate()
    const el = word.current
    if (!el) return
    firstLeft.set(FRAMES[0].min[0], y1, z).project(camera)
    lastLeft.set(FRAMES[FRAMES.length - 1].min[0], y1, z).project(camera)
    const room = (Math.abs(lastLeft.x - firstLeft.x) * size.width) / 2 / (FRAMES.length - 1)
    const scale = Math.max(Number(overlay.current?.style.getPropertyValue("--text-scale")) || 0, FRAME_LABEL_FLOOR)
    const display = FRAME_NAME_PX * scale < room ? "" : "none"
    if (el.style.display !== display) el.style.display = display
  })
  return (
    <>
      <Line
        ref={outline}
        points={[[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]]}
        color={color}
        transparent
        opacity={lit ? FRAME_LIT : FAINT}
        lineWidth={1}
      />
      <Label at={[x0, y1 + 1.2, z]} side="right" locate={`encoder-${frame.layer}`} floor={FRAME_LABEL_FLOOR}>
        <span ref={name} style={{ color: LAYER }}>
          <span ref={word}>encoder </span>
          {frame.layer}
        </span>
      </Label>
    </>
  )
}

// dashed lines from the raw sentence down to the ids, positions and segments it becomes
function TextLinks({ ink, active }: { ink: Color; active: number | null }) {
  const lit = active === null || active === TEXT_LINKS.from || active === TEXT_LINKS.to
  return TEXT_LINKS.lines.map((l, k) => (
    <Line
      key={k}
      points={[l.start, l.end]}
      color={ink}
      transparent
      opacity={lit ? 0.8 : FAINT}
      lineWidth={1.5}
      dashed
      dashSize={0.8}
      gapSize={0.5}
    />
  ))
}

// with `names`, a matrix's name, and with `sizes`, the length of each edge written beside it, located as
// `step › matrix-name` and `step › matrix-size-k`; the matrix itself is `step › matrix`, by MatrixLocator. A stack of
// heads' weights has its shape written under its name instead, or on its own without the name.
function PlateLabels({
  plate,
  step,
  names = true,
  sizes = true,
  faint,
  onPick,
}: {
  plate: Plate
  step: string
  names?: boolean
  sizes?: boolean
  faint?: boolean
  // picks the matrix from its name
  onPick?: () => void
}) {
  const name = `${step} › ${plate.mat.id}`
  const stackShape = sizes && plate.depth && plate.role === "weight" && plate.mat.rows.count > 1
  return (
    <>
      {plate.label && (names || stackShape) && (
        <Label at={plate.label.at} side={plate.label.side} locate={`${name}-name`} faint={faint} onPick={onPick}>
          {names && <Tex className="text-foreground">{plate.label.sym}</Tex>}
          {stackShape && (
            <span className="hidden text-[10px] text-muted-foreground lg:block">
              {shape(plate.mat)}
            </span>
          )}
        </Label>
      )}
      {sizes &&
        plate.dims?.map((d, k) => (
          <Label key={k} at={d.at} side={d.side ?? "centre"} locate={`${name}-size-${k + 1}`} faint={faint}>
            <span className="text-muted-foreground">{d.text}</span>
          </Label>
        ))}
    </>
  )
}

// a label pinned beside a point in the scene, in plain DOM so it stays crisp and follows the theme
// `big` sets the text large, for what a step is about, like the raw sentence; `faint` fades it, for a step not on show
function Label({
  at,
  side = "below",
  locate,
  big,
  faint,
  floor,
  onPick,
  children,
}: {
  at: V3
  side?: Side | "centre"
  locate?: string
  big?: boolean
  faint?: boolean
  floor?: number
  // clicking the label picks what it names; the other labels let the pointer through to the scene
  onPick?: () => void
  children: React.ReactNode
}) {
  const shift = {
    centre: "-translate-x-1/2 -translate-y-1/2",
    left: "-translate-x-full -translate-y-1/2",
    right: "-translate-y-1/2",
    above: "-translate-x-1/2 -translate-y-full",
    below: "-translate-x-1/2",
  }[side]
  return (
    <Pin
      position={at}
      zIndexRange={[20, 0]}
      style={{ pointerEvents: "none" }}
      locate={locate}
      place={cn("w-max", shift)}
      floor={floor}
    >
      <div
        onClick={onPick}
        className={cn(
          "w-max rounded bg-card/80 px-1 leading-snug [&_.katex]:text-[1.05em]",
          big ? "px-1.5 py-0.5 text-[13px] font-medium" : "font-mono text-[11px]",
          faint && "opacity-25",
          onPick && "pointer-events-auto cursor-pointer hover:bg-muted",
        )}
      >
        {children}
      </div>
    </Pin>
  )
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
// a matrix's cells: each one's value shades its colour, as the attention note's cells are shaded; 0 is a gap. A matrix
// of layers 2 to 12 reads layer 1's texture, rolled: the texture wraps round
const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 roll;
  uniform vec3 color;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    float t = texture2D(map, vUv + roll).r;
    float a = t < 0.002 ? 0.0 : 0.12 + 0.8 * t;
    gl_FragColor = vec4(color, a * strength);
    #include <colorspace_fragment>
  }
`

// The texture packs the head slices side by side. On the thin faces, depth
// picks the slice. A later layer's stack rolls by whole heads, so each slice still reads one head.
const STACK_VERTEX = /* glsl */ `
  varying vec3 cell;
  varying float light;
  void main() {
    cell = vec3(position.x, -position.y, -position.z) + 0.5;
    light = 0.25 + 0.65 * abs(normal.z) + 0.75 * abs(normal.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const STACK_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 roll;
  uniform vec3 color;
  uniform float strength;
  uniform float heads;
  varying vec3 cell;
  varying float light;
  void main() {
    float h = min(floor(cell.z * heads), heads - 1.0);
    float halfCell = 0.5 * heads / float(textureSize(map, 0).x);
    float x = clamp(cell.x, halfCell, 1.0 - halfCell);
    float t = texture2D(map, vec2((h + x) / heads + roll.x, cell.y + roll.y)).r;
    gl_FragColor = vec4(color * light * (0.5 + 0.65 * t), strength);
    #include <colorspace_fragment>
  }
`

// A stack of heads is one unit box, scaled. Where one head's slice meets the next, a black line runs round the box's
// four long faces, so the heads read apart without being pulled apart. Drawn a hair outside the box, clear of its faces.
const DIVIDER_OUT = 0.502
function headDividers(heads: number) {
  const e = DIVIDER_OUT
  const points: number[] = []
  for (let k = 1; k < heads; k++) {
    const z = 0.5 - k / heads
    const corners = [
      [-e, -e],
      [e, -e],
      [e, e],
      [-e, e],
    ]
    corners.forEach(([x, y], i) => {
      const [x2, y2] = corners[(i + 1) % 4]
      points.push(x, y, z, x2, y2, z)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
  return geometry
}

// A flat plate thinner than PICK_MIN on a side, a row or two of numbers like a bias, x_[CLS] or p, is too thin to point
// at. An unseen band PICK_MIN across, about its middle, takes the pointer for it, a hair in front of it, so the band is
// met before a matrix it lies on, as x_[CLS] lies on the last layer's output. PICK_MIN is the gap between weights and
// their bias, so a bias's band fills half that gap and never reaches its weights. Picked, the band glows faintly, as a hairline
// lit on its own would barely show. A matrix's name picks it too (PlateLabels).
const PICK_MIN = 0.8
const PICK_FRONT = 0.01
const PICK_GLOW = 0.18 // how strongly a picked plate's band is drawn
function pickBand(plate: Plate) {
  if (plate.depth) return undefined
  const w = Math.hypot(...plate.colVec)
  const h = Math.hypot(...plate.rowVec)
  if (w >= PICK_MIN && h >= PICK_MIN) return undefined
  // half of each side, grown to PICK_MIN where it's shorter
  const half = (v: V3, n: number) => v.map((x) => ((x / n) * Math.max(n, PICK_MIN)) / 2) as V3
  const across = half(plate.colVec, w)
  const down = half(plate.rowVec, h)
  const c = add(plateCenter(plate), [0, 0, PICK_FRONT])
  const back = (v: V3): V3 => [-v[0], -v[1], -v[2]]
  const corners = [
    add(add(c, back(across)), back(down)),
    add(add(c, across), back(down)),
    add(add(c, back(across)), down),
    add(add(c, across), down),
  ]
  const band = new BufferGeometry()
  band.setAttribute("position", new BufferAttribute(new Float32Array(corners.flat()), 3))
  band.setIndex([0, 2, 1, 1, 2, 3])
  return band
}

function plateGeometry(plate: Plate) {
  if (plate.depth) {
    const geometry = new BoxGeometry()
    return {
      geometry,
      outline: new EdgesGeometry(geometry),
      dividers: plate.mat.heads && plate.mat.heads > 1 ? headDividers(plate.mat.heads) : undefined,
    }
  }
  const p00 = plate.origin
  const p01 = add(p00, plate.colVec)
  const p10 = add(p00, plate.rowVec)
  const p11 = add(p01, plate.rowVec)
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([...p00, ...p01, ...p10, ...p11]), 3))
  // texture row 0 is the matrix's first row, at the plate's origin
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2))
  geometry.setIndex([0, 2, 1, 1, 2, 3])
  // the outline's four edges, less any edge the plate shares with the next piece of the same matrix
  const edges = [
    plate.seams?.first ? [] : [...p00, ...p01],
    [...p01, ...p11],
    plate.seams?.last ? [] : [...p11, ...p10],
    [...p10, ...p00],
  ].flat()
  const outline = new BufferGeometry()
  outline.setAttribute("position", new BufferAttribute(new Float32Array(edges), 3))
  return { geometry, outline }
}

function PlateMesh({
  plate,
  textures,
  dimUntil,
  color,
  strength,
  picked,
  onClick,
  onHover,
}: {
  plate: Plate
  // the scene's textures, shared between plates
  textures: Map<string, DataTexture>
  // until when it's dimmed, as the sweep comes to its layer
  dimUntil?: number
  color: Color
  strength: number
  // whether it's the matrix picked, or one of the kind picked
  picked: boolean
  onClick: (e: ThreeEvent<MouseEvent>) => void
  // the pointer coming onto the matrix, or leaving it
  onHover: (on: boolean) => void
}) {
  const { invalidate } = useThree()
  const { geometry, outline, dividers, band, material } = useMemo(() => {
    const { geometry, outline, dividers } = plateGeometry(plate)
    const band = pickBand(plate)
    const { texture, roll } = textureOf(plate, textures)
    const material = new ShaderMaterial({
      vertexShader: plate.depth ? STACK_VERTEX : VERTEX,
      fragmentShader: plate.depth ? STACK_FRAGMENT : FRAGMENT,
      uniforms: {
        map: { value: texture },
        roll: { value: roll },
        color: { value: color.clone() },
        strength: { value: strength },
        heads: { value: plate.mat.heads ?? 1 },
      },
      transparent: true,
      depthWrite: !!plate.depth,
      side: plate.depth ? FrontSide : DoubleSide,
    })
    return { geometry, outline, dividers, band, material }
    // the plate never changes; colour and strength are set below
  }, [plate, textures])
  useEffect(
    () => () => {
      geometry.dispose()
      outline.dispose()
      dividers?.dispose()
      band?.dispose()
      // the texture is shared, so the scene frees it
      material.dispose()
    },
    [geometry, outline, dividers, band, material],
  )
  useEffect(() => {
    material.uniforms.color.value.copy(color)
    material.uniforms.strength.value = strength
    invalidate()
  }, [material, color, strength, invalidate])
  // its outline faint on a stack of heads, where it would cross the slices
  const outlineShare = plate.depth && plate.mat.rows.count > 1 ? 0.25 : 0.9
  const mesh = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null)
  const outlineMaterial = useRef<LineBasicMaterial>(null)
  const dividerMaterial = useRef<LineBasicMaterial>(null)
  // the pointer on the plate, or on the band that takes it for a thin one
  const pointer = {
    onClick,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      document.body.style.cursor = "pointer"
      onHover(true)
    },
    onPointerOut: () => {
      document.body.style.cursor = ""
      onHover(false)
    },
  }
  // dimmed until the sweep reaches it, then drawn at its strength
  useFrame(() => {
    if (dimUntil === undefined || !mesh.current) return
    const waiting = performance.now() < dimUntil
    const shown = waiting ? Math.min(strength, SWEEP_DIM) : strength
    mesh.current.material.uniforms.strength.value = shown
    if (outlineMaterial.current) outlineMaterial.current.opacity = shown * outlineShare
    if (dividerMaterial.current) dividerMaterial.current.opacity = shown
    if (waiting) invalidate()
  })

  return (
    <group
      position={plate.depth ? plateCenter(plate) : undefined}
      scale={plate.depth ? [plate.colVec[0], -plate.rowVec[1], plate.depth] : undefined}
    >
      <mesh ref={mesh} geometry={geometry} material={material} {...pointer} />
      {band && (
        <mesh geometry={band} {...pointer}>
          <meshBasicMaterial color={color} transparent opacity={picked ? PICK_GLOW : 0} depthWrite={false} side={DoubleSide} />
        </mesh>
      )}
      <lineSegments geometry={outline}>
        <lineBasicMaterial ref={outlineMaterial} color={color} transparent opacity={strength * outlineShare} />
      </lineSegments>
      {/* the lines between heads */}
      {dividers && (
        <lineSegments geometry={dividers}>
          <lineBasicMaterial ref={dividerMaterial} color="#11100f" transparent opacity={strength} />
        </lineSegments>
      )}
    </group>
  )
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

// A plate's texture, and how far it's rolled, as a share of its width and height. A matrix of layers 2 to 12 draws
// layer 1's texture, rolled by its own rows and columns, so each texture is made once; `made` keeps them, by matrix
// and block.
function textureOf(plate: Plate, made: Map<string, DataTexture>) {
  const { mat, r, c } = plate
  const of = mat.roll?.of ?? mat
  const key = `${of.id} ${r} ${c}`
  let texture = made.get(key)
  if (!texture) {
    texture = cells({ ...plate, mat: of })
    made.set(key, texture)
  }
  const [rows, cols] = mat.roll?.by ?? [0, 0]
  // a stack's heads lie side by side in its texture
  const width = mat.heads ? mat.heads * mat.cols.count : c[1] - c[0]
  return { texture, roll: new Vector2(cols / width, rows / (r[1] - r[0])) }
}

// a plate's cells as a one-channel texture, one texel per number, wrapping round so it can be drawn rolled
function cells({ mat, r, c }: Plate) {
  const axis = ([lo, hi]: [number, number]) => Array.from({ length: hi - lo }, (_, t) => lo + t)
  const ys = axis(r)
  const xs = axis(mat.heads ? [0, mat.heads * mat.cols.count] : c)
  const data = new Uint8Array(xs.length * ys.length)
  ys.forEach((ri, y) => {
    xs.forEach((ci, x) => {
      data[y * xs.length + x] = 1 + Math.round(254 * Math.min(1, Math.max(0, mat.value(ri, ci))))
    })
  })
  const tex = new DataTexture(data, xs.length, ys.length, RedFormat, UnsignedByteType)
  tex.unpackAlignment = 1
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.magFilter = NearestFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

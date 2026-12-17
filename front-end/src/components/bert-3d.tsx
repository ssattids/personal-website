import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type RefObject,
} from "react"
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { Html, Line, OrbitControls } from "@react-three/drei"
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  LinearMipmapLinearFilter,
  NearestFilter,
  PerspectiveCamera,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  type Color,
} from "three"

import { toThree } from "@/components/embedding-space-3d"
import { Locator, LocatorPath, LocatorScope } from "@/components/locator"
import { Tex } from "@/components/tex"
import { useTheme } from "@/components/theme-provider"
import { cn } from "@/lib/utils"
import {
  TEXT_LINKS,
  SCENE_MAX,
  SCENE_MIN,
  STATIONS,
  WEIGHT,
  plateCenter,
  type Plate,
  type Side,
  type V3,
} from "@/notes/bert-3d-model"

const FOV = 35
const FLY_MS = 900
// the camera looks at a step from the front, a little to the left and above, so the left wall and ceiling both show
const VIEW_DIR = new Vector3(-0.45, 0.55, 1).normalize()
// flat steps, like an add and LayerNorm, are seen nearly square on
const FRONT_DIR = new Vector3(-0.12, 0.18, 1).normalize()
// the overview looks down the column of steps from above its top, so the near steps show large and the far ones small
const OVERVIEW_DIR = new Vector3(-0.35, 0.75, 0.6).normalize()
const DISC_TEXELS = 8 // texels per row of a discrete axis; the last is left empty, the gap between tokens
// how strongly a matrix is drawn: in the step on show, in the step on show but not the matrix picked, in the overview
const LIT = 1
const SIDELINED = 0.4
const OVERVIEW = 0.8
// the other steps fade with their distance from the one on show: its neighbours stay nearly as clear, the far ones dim
const FADE = [LIT, 0.7, 0.5, 0.35]
const strengthOf = (active: number, i: number, picked: boolean) =>
  i === active ? (picked ? LIT : SIDELINED) : FADE[Math.min(Math.abs(i - active), FADE.length - 1)]

// how strongly the lines and labels of a step not on show are drawn
const FAINT = 0.35

// how many steps above and below the one on show the camera keeps in view
const NEIGHBOURS = 1

export type Show = "all" | "weights"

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
  addEventListener: (type: "start", fn: () => void) => void
  removeEventListener: (type: "start", fn: () => void) => void
}

// The explorer's 3D scene. `active` is the step on show, or null for the overview of every step; `focus` names the
// matrix picked in it. Clicking a matrix calls onSelect with its step and its id.
export default function Bert3D({
  active,
  focus,
  trail,
  zoom,
  pan,
  inset = 0,
  show = "all",
  onSelect,
}: {
  active: number | null
  focus: string | null
  trail: Trail | null
  zoom: Zoom
  pan: Pan
  // how many pixels of the canvas's left side something covers, like the sidebar: the scene centres in the rest
  inset?: number
  // everything, or only the learned weight matrices and their labels
  show?: Show
  onSelect: (step: number | null, mat?: string) => void
}) {
  const overlay = useRef<HTMLDivElement>(null)
  return (
    <div className="relative isolate size-full">
      <Canvas frameloop="demand" camera={{ fov: FOV, near: 0.1, far: 4000 }} dpr={[1, 2]} className="touch-none">
        <Overlay value={overlay}>
          <Scene active={active} focus={focus} trail={trail} show={show} onSelect={onSelect} />
        </Overlay>
        <Rig active={active} trail={trail} zoom={zoom} pan={pan} inset={inset} />
        <OrbitControls makeDefault enableZoom={false} enableDamping={false} rotateSpeed={0.6} screenSpacePanning />
      </Canvas>
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  )
}

// the labels and buttons pinned in the scene all go in one overlay over the canvas. Left to itself, drei's Html finds
// its container only after its first render, makes its React root twice, and the first step change then throws
const Overlay = createContext<RefObject<HTMLDivElement | null>>({ current: null })
// `locate` wraps what's pinned in a Locator of that name, under the explorer's own. Html renders in its own React root,
// which the Locator context doesn't reach, so the id around the scene is read here and handed on by hand. `place`
// classes a box around the Locator, to shift it beside its point: shifted inside, the Locator's id would sit astray
function Pin({ locate, place, children, ...props }: ComponentProps<typeof Html> & { locate?: string; place?: string }) {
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
            {place ? <div className={place}>{inner}</div> : inner}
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

// flies the camera to the step on show, or back to the overview, and dollies it in and out for the zoom buttons
function Rig({
  active,
  trail,
  zoom,
  pan,
  inset,
}: {
  active: number | null
  trail: Trail | null
  zoom: Zoom
  pan: Pan
  inset: number
}) {
  const { camera, size, invalidate } = useThree()
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  const fly = useRef<{ t0: number; ms: number; fromP: Vector3; fromT: Vector3; toP: Vector3; toT: Vector3 } | null>(
    null,
  )
  const placed = useRef(false)

  const start = (toP: Vector3, toT: Vector3) => {
    if (!controls) return
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    fly.current = {
      t0: performance.now(),
      ms: reduce || !placed.current ? 0 : FLY_MS,
      fromP: camera.position.clone(),
      fromT: controls.target.clone(),
      toP,
      toT,
    }
    placed.current = true
    invalidate()
  }

  useEffect(() => {
    let [min, max] = active === null ? [SCENE_MIN, SCENE_MAX] : [STATIONS[active].min, STATIONS[active].max]
    // the steps either side of the one on show stay in view, so the reader sees where it comes from and leads
    if (active !== null) {
      for (const s of STATIONS.slice(Math.max(0, active - NEIGHBOURS), active + NEIGHBOURS + 1)) {
        min = min.map((v, a) => Math.min(v, s.min[a])) as V3
        max = max.map((v, a) => Math.max(v, s.max[a])) as V3
      }
    }
    // a followed matrix keeps its plates in the step it left on screen too
    if (active !== null && trail?.to === active) {
      for (const c of trailPlates(trail, trail.from).flatMap(corners)) {
        min = min.map((v, a) => Math.min(v, c[a])) as V3
        max = max.map((v, a) => Math.max(v, c[a])) as V3
      }
    }
    // room either side for the labels beside the matrices
    const pad = active === null ? 0 : 3 + 0.08 * (max[0] - min[0])
    const lo: V3 = [min[0] - pad, min[1] - 1, min[2]]
    const hi: V3 = [max[0] + pad, max[1] + 1, max[2]]
    const centre = new Vector3(...lo).add(new Vector3(...hi)).multiplyScalar(0.5)
    const dir = active === null ? OVERVIEW_DIR : STATIONS[active].view === "front" ? FRONT_DIR : VIEW_DIR
    // fitted to the part of the canvas left uncovered
    const dist = fitDistance(lo, hi, centre, dir, Math.max(size.width - inset, 1) / size.height)
    start(centre.clone().addScaledVector(dir, dist), centre)
    // only a new step re-fits the camera; a resize keeps wherever the reader turned it
  }, [active, trail, controls])

  useEffect(() => {
    if (!zoom.n || !controls) return
    const t = controls.target.clone()
    start(t.clone().add(camera.position.clone().sub(t).multiplyScalar(zoom.factor)), t)
  }, [zoom.n])

  // slides the camera and what it looks at together, along the screen's right and up, for the pan buttons
  useEffect(() => {
    if (!pan.n || !controls) return
    const t = controls.target.clone()
    const step = camera.position.distanceTo(t) * PAN_STEP
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(pan.dx * step)
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(pan.dy * step)
    const d = right.add(up)
    start(camera.position.clone().add(d), t.add(d))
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
    const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    camera.position.lerpVectors(f.fromP, f.toP, e)
    controls.target.lerpVectors(f.fromT, f.toT, e)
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

function Scene({
  active,
  focus,
  trail,
  show,
  onSelect,
}: {
  active: number | null
  focus: string | null
  trail: Trail | null
  show: Show
  onSelect: (step: number | null, mat?: string) => void
}) {
  const { theme } = useTheme()
  const { invalidate } = useThree()
  // three.js can't read oklch() or var(), so resolve each colour once per theme
  const palette = useMemo(() => {
    const css = new Set<string>(["var(--foreground)", "var(--muted-foreground)", WEIGHT])
    STATIONS.forEach((s) => s.plates.forEach((p) => css.add(p.color)))
    return new Map([...css].map((c) => [c, toThree(c)]))
  }, [theme])
  const col = (c: string) => palette.get(c)!
  const ink = col("var(--foreground)")
  const muted = col("var(--muted-foreground)")
  useLayoutEffect(() => invalidate(), [active, focus, trail, theme, invalidate])
  // the followed matrix's plates in the step it came from, lit and labelled as if that step were on show
  const left = trail && active === trail.to ? trailPlates(trail, trail.from) : []

  const strengthOfPlate = (i: number, p: Plate) => {
    if (active === null) return OVERVIEW
    if (left.includes(p)) return LIT
    return strengthOf(active, i, !focus || p.mat.id === focus)
  }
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
        const weights = show === "weights"
        const plates = weights ? s.plates.filter((p) => p.role === "weight") : s.plates
        return (
          <group key={s.id}>
            {plates.map((p, k) => (
              <PlateMesh
                key={k}
                plate={p}
                color={col(p.color)}
                strength={strengthOfPlate(i, p)}
                onClick={pick(i, p.mat.id)}
              />
            ))}

            {s.blocks.map((b, k) => (
              <group key={k}>
                <mesh position={b.min.map((v, a) => (v + b.max[a]) / 2) as V3} onClick={pick(i)}>
                  <boxGeometry args={b.max.map((v, a) => v - b.min[a]) as V3} />
                  <meshBasicMaterial
                    color={col(WEIGHT)}
                    transparent
                    opacity={active === null ? 0.25 : 0.25 * strengthOf(active, i, true)}
                    depthWrite={false}
                  />
                </mesh>
                <Label
                  at={[(b.min[0] + b.max[0]) / 2, b.max[1] + 0.3, 0]}
                  side="above"
                  locate={`${s.id} › layer-${b.label}`}
                  faint={faint}
                >
                  <span className="text-muted-foreground">{b.label}</span>
                </Label>
              </group>
            ))}

            {/* every step's lines and labels, always: the step on show's at full strength, the others faint */}
            {!weights &&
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
            {plates.map((p, k) => (
              <PlateLabels key={k} plate={p} step={s.id} faint={faint} />
            ))}
            {!weights &&
              s.signs.map((g, k) => (
                <Label
                  key={k}
                  at={g.at}
                  side={g.side ?? "centre"}
                  locate={`${s.id} › sign-${k + 1}`}
                  big={g.big}
                  faint={faint}
                >
                  <span className={g.big ? "text-foreground" : "text-muted-foreground"}>{g.text}</span>
                </Label>
              ))}
          </group>
        )
      })}
      {show === "all" && <TextLinks ink={muted} active={active} />}

      {/* the followed matrix where it was, labelled, and a dashed line in its colour from there to where it is now */}
      {left.map((p, k) => (
        <PlateLabels key={k} plate={p} step={STATIONS[trail!.from].id} />
      ))}
      {trail && left.length > 0 && (
        <Line
          points={[plateCenter(left[0]), plateCenter(trailPlates(trail, trail.to)[0])]}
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

// dashed lines from the raw sentence down to the ids, positions and segments it becomes
function TextLinks({ ink, active }: { ink: Color; active: number | null }) {
  const lit = active === null || active === TEXT_LINKS.from || active === TEXT_LINKS.to
  return TEXT_LINKS.lines.map((l, k) => (
    <Line
      key={k}
      points={[l.start, l.end]}
      color={ink}
      transparent
      opacity={lit ? 0.8 : 0.25}
      lineWidth={1.5}
      dashed
      dashSize={0.8}
      gapSize={0.5}
    />
  ))
}

// a matrix's name, and the length of each edge written beside it, located as `step › matrix` and `step › matrix-size-k`
function PlateLabels({ plate, step, faint }: { plate: Plate; step: string; faint?: boolean }) {
  const name = `${step} › ${plate.mat.id}`
  return (
    <>
      {plate.label && (
        <Label at={plate.label.at} side={plate.label.side} locate={name} faint={faint}>
          <Tex className="text-foreground">{plate.label.sym}</Tex>
        </Label>
      )}
      {plate.dims?.map((d, k) => (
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
  children,
}: {
  at: V3
  side?: Side | "centre"
  locate?: string
  big?: boolean
  faint?: boolean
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
    >
      <div
        className={cn(
          "w-max rounded bg-card/80 px-1 leading-snug [&_.katex]:text-[1.05em]",
          big ? "px-2 py-1 text-xl font-medium" : "font-mono text-[11px]",
          faint && "opacity-40",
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
// a matrix's cells: each one's value shades its colour, as the attention note's cells are shaded; 0 is a gap
const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 color;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    float t = texture2D(map, vUv).r;
    float a = t < 0.002 ? 0.0 : 0.12 + 0.8 * t;
    gl_FragColor = vec4(color, a * strength);
    #include <colorspace_fragment>
  }
`

function PlateMesh({
  plate,
  color,
  strength,
  onClick,
}: {
  plate: Plate
  color: Color
  strength: number
  onClick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const { invalidate } = useThree()
  const { geometry, outline, material } = useMemo(() => {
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
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { map: { value: cells(plate) }, color: { value: color.clone() }, strength: { value: strength } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    return { geometry, outline, material }
    // the plate never changes; colour and strength are set below
  }, [plate])
  useEffect(
    () => () => {
      geometry.dispose()
      outline.dispose()
      material.uniforms.map.value.dispose()
      material.dispose()
    },
    [geometry, outline, material],
  )
  useEffect(() => {
    material.uniforms.color.value.copy(color)
    material.uniforms.strength.value = strength
    invalidate()
  }, [material, color, strength, invalidate])

  return (
    <group>
      <mesh
        geometry={geometry}
        material={material}
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = "pointer"
        }}
        onPointerOut={() => (document.body.style.cursor = "")}
      />
      <lineSegments geometry={outline}>
        <lineBasicMaterial color={color} transparent opacity={Math.min(1, strength * 0.9)} />
      </lineSegments>
    </group>
  )
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

// a plate's cells as a one-channel texture, one texel per number, DISC_TEXELS per token row with a gap after each
function cells({ mat, r, c }: Plate) {
  const axis = (discrete: boolean | undefined, [lo, hi]: [number, number]) => {
    const n = discrete ? (hi - lo) * DISC_TEXELS : hi - lo
    // the number each texel shows, or -1 for a gap
    return Array.from({ length: n }, (_, t) =>
      discrete ? (t % DISC_TEXELS === DISC_TEXELS - 1 ? -1 : lo + Math.floor(t / DISC_TEXELS)) : lo + t,
    )
  }
  const ys = axis(mat.rows.discrete, r)
  const xs = axis(mat.cols.discrete, c)
  const data = new Uint8Array(xs.length * ys.length)
  ys.forEach((ri, y) => {
    if (ri < 0) return
    xs.forEach((ci, x) => {
      if (ci < 0) return
      data[y * xs.length + x] = 1 + Math.round(254 * Math.min(1, Math.max(0, mat.value(ri, ci))))
    })
  })
  const tex = new DataTexture(data, xs.length, ys.length, RedFormat, UnsignedByteType)
  tex.unpackAlignment = 1
  tex.magFilter = NearestFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// Bakes the site's blurred glows into images, so the browser draws a picture instead of redoing big SVG blur filters
// every time the hero comes back on screen. That redraw was the lag when scrolling back up the homepage.
//
// Each glow is the blurred layers that used to sit inside an SVG, drawn here in Chromium on a transparent background
// with the same filters and blending. The site shows the image in that same SVG, with the same `plus-lighter` blend,
// in the same `box`, so it looks as before.
//
// Run from the repo root, after changing a glow below (it writes front-end/src/assets/glow-*.webp):
//   docker compose -f docker-compose.test.yml run --rm --no-deps \
//     -v "$PWD/e2e/scripts:/repo/e2e/scripts" -v "$PWD/front-end/src/assets:/repo/front-end/src/assets" \
//     e2e node scripts/bake-glows.mjs
// If you change a glow's `box`, change it in its component too.
import { chromium } from "@playwright/test"
import { writeFile } from "node:fs/promises"

const OUT = "/repo/front-end/src/assets"
const QUALITY = 0.9

// An SVG blur of `radius` (CSS blur's), mixed in sRGB as CSS's are. `box` is the shape's extent, [x, y, width,
// height]; the filter reaches 3 radii past it, as far as a blur shows.
function blur(id, radius, [x, y, w, h]) {
  const pad = 3 * radius
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="${x - pad}" y="${y - pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${radius}"/></filter>`
}

// a colour fading out from y1 to y2 (top to bottom)
function fade(id, color, y1, y2) {
  return `<linearGradient id="${id}" x1="975.5" y1="${y1}" x2="976" y2="${y2}" gradientUnits="userSpaceOnUse"><stop stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`
}

const plusLighter = `style="mix-blend-mode: plus-lighter"`

// The horizon ring in glow-hero.tsx: its blurred copy, and six blurred halos above it. Units are the ring SVG's
// (viewBox 0 0 1951 1806).
function ringGlow() {
  const ring = "M975.5 255C1402.88 255 1749 569.029 1749 956C1749 1342.97 1402.88 1657 975.5 1657C548.119 1657 202 1342.97 202 956C202 569.029 548.119 255 975.5 255Z"
  const halo = (top) =>
    `M975.5 ${top}C1398.3 ${top} 1739 ${top + 310.452} 1739 ${top + 691}C1739 ${top + 1071.55} 1398.3 ${top + 1382} 975.5 ${top + 1382}C552.695 ${top + 1382} 212 ${top + 1071.55} 212 ${top + 691}C212 ${top + 310.452} 552.695 ${top} 975.5 ${top}Z`
  // [stroke colour, blur px, halo top, gradient y1, y2]
  const halos = [
    ["#FA9A63", 30, 255, 243, 468.5],
    ["#FA9A63", 30, 255, 243, 328.5],
    ["#CDA63C", 40, 255, 243, 334],
    ["#CDA63C", 50, 255, 243, 361],
    ["#CDA63C", 50, 212, 200, 336.5],
    ["white", 100, 212, 200, 780.5],
  ]
  return [
    blur("ring", 12, [200, 253, 1551, 1406]),
    fade("ring-fade", "#FA9A63", 253, 392),
    `<g ${plusLighter} filter="url(#ring)"><path d="${ring}" stroke="url(#ring-fade)" stroke-width="4"/></g>`,
    ...halos.flatMap(([color, radius, top, y1, y2], n) => [
      blur(`halo${n}`, radius, [200, top - 12, 1551, 1406]),
      fade(`halo${n}-fade`, color, y1, y2),
      `<g opacity="0.4" ${plusLighter} filter="url(#halo${n})"><path d="${halo(top)}" stroke="url(#halo${n}-fade)" stroke-width="24"/></g>`,
    ]),
  ].join("")
}

// The soft light falling from the top edge, TopBeam in panel.tsx: three trapezoids, each blurred. Units are the
// beam SVG's (viewBox 0 0 1424 651).
function beamGlow() {
  // [path, fill, fill opacity, blur radius, the path's extent]
  const beams = [
    ["M611.5 51L495 -188H959L849.5 51H611.5Z", "#FA9A63", 0.1, 300, [495, -188, 464, 239]],
    ["M611.5 219L495 -188H959L849.5 219H611.5Z", "#FFD99F", 1, 200, [495, -188, 464, 407]],
    ["M656.49 43L568 -219H829L768.219 43H656.49Z", "#F6B253", 0.8, 80, [568, -219, 261, 262]],
  ]
  return beams
    .flatMap(([d, fill, fillOpacity, radius, box], n) => [
      blur(`beam${n}`, radius, box),
      `<g ${plusLighter} filter="url(#beam${n})"><path d="${d}" fill="${fill}" fill-opacity="${fillOpacity}"/></g>`,
    ])
    .join("")
}

// `box` is the part of the SVG the image covers, [x, y, width, height], in the SVG's units: everything the glow lights
// up that can show (the beam's panel cuts off what's above its top edge). `scale` is image pixels per unit; the glows
// are so blurred that a quarter or half of a CSS pixel per unit looks the same, even on a Retina screen.
const GLOWS = [
  { file: "glow-ring.webp", scale: 0.5, box: [120, -12, 1712, 808], svg: ringGlow() },
  { file: "glow-beam.webp", scale: 0.25, box: [72, 0, 1312, 680], svg: beamGlow() },
]

const browser = await chromium.launch()
for (const { file, scale, box, svg } of GLOWS) {
  const [x, y, w, h] = box
  const width = w * scale
  const height = h * scale
  if (!Number.isInteger(width) || !Number.isInteger(height)) throw new Error(`${file}: box × scale must be whole pixels`)

  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  await page.setContent(
    `<!doctype html><style>html, body { margin: 0; background: transparent } svg { display: block }</style>` +
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" fill="none">${svg}</svg>`,
  )
  const png = await page.screenshot({ omitBackground: true })

  // encode as WebP, and find where the glow's pixels are, to check that the box holds all of it
  const { webp, lit } = await page.evaluate(
    async ([src, quality]) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext("2d")
      ctx.drawImage(img, 0, 0)
      const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height)
      let [x0, y0, x1, y1] = [width, height, -1, -1]
      for (let py = 0; py < height; py++)
        for (let px = 0; px < width; px++)
          if (data[(py * width + px) * 4 + 3] > 0) {
            x0 = Math.min(x0, px)
            y0 = Math.min(y0, py)
            x1 = Math.max(x1, px)
            y1 = Math.max(y1, py)
          }
      return { webp: canvas.toDataURL("image/webp", quality), lit: [x0, y0, x1 + 1, y1 + 1] }
    },
    [`data:image/png;base64,${png.toString("base64")}`, QUALITY],
  )
  await page.close()

  const bytes = Buffer.from(webp.split(",")[1], "base64")
  await writeFile(`${OUT}/${file}`, bytes)
  // the lit area, back in the SVG's units
  const [lx0, ly0, lx1, ly1] = lit.map((v) => v / scale)
  console.log(`${file}: ${width}×${height} px, ${(bytes.length / 1024).toFixed(1)} KB; lit from (${lx0 + x}, ${ly0 + y}) to (${lx1 + x}, ${ly1 + y})`)
  const [px0, py0, px1, py1] = lit
  if (px0 === 0 || px1 === width || py1 === height || (py0 === 0 && y < 0))
    console.warn(`  warning: the glow reaches the edge of its box, so part of it may be cut off`)
}
await browser.close()

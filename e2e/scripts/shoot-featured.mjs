// Takes the pictures on the notes page's featured cards: each note's main figure, without its controls or caption,
// cropped to the drawing. The cards show each picture whole, on the background it was taken on.
//
// Run from the repo root, after changing one of these figures (it writes front-end/src/assets/featured-*.webp):
//   docker compose -f docker-compose.test.yml run --rm \
//     -v "$PWD/e2e/scripts:/repo/e2e/scripts" -v "$PWD/front-end/src/assets:/repo/front-end/src/assets" \
//     e2e node scripts/shoot-featured.mjs
// Name notes after it to take only theirs, such as `node scripts/shoot-featured.mjs attention`.
// Set BASE_URL to take them from another server, such as the dev server.
import { chromium } from "@playwright/test"
import { writeFile } from "node:fs/promises"

const BASE_URL = process.env.BASE_URL ?? "http://site:8787"
const OUT = "/repo/front-end/src/assets"
const QUALITY = 0.85
// room around the drawing, as a share of its size
const PAD = 0.05
// widest picture kept, in pixels: twice the widest card, for sharp Retina screens
const MAX_WIDTH = 1600

// Each shot opens its note and gets the figure ready, then hands back what to photograph.
const SHOTS = [
  {
    file: "featured-bert-3d.webp",
    note: "bert-3d",
    // the 3D scene's overview of every step, with the matrices' labels but not the explorer's controls
    async prepare(page) {
      // the scene loads once it's near the screen
      await page.getByRole("checkbox", { name: "Activations" }).scrollIntoViewIfNeeded()
      await page.locator("figure canvas").waitFor()
      // sent to the button itself: the sidebar's title lies over it
      await page.getByRole("button", { name: "hide details" }).dispatchEvent("click")
      await page.evaluate(() => {
        const canvas = document.querySelector("figure canvas")
        const box = canvas.closest(".rounded-md")
        for (const child of box.children) if (!child.contains(canvas)) child.style.visibility = "hidden"
        // the readout of angles and zoom
        canvas.closest(".isolate").querySelector(":scope > .bottom-2").style.visibility = "hidden"
      })
      return page.locator("figure canvas").locator("xpath=ancestor::div[contains(@class, 'rounded-md')][1]")
    },
  },
  {
    file: "featured-attention.webp",
    note: "attention",
    // the word-by-word explorer, on its last step, where every row is filled in
    async prepare(page) {
      const figure = page.locator("figure", { hasText: "click a word to make it the query" })
      await figure.scrollIntoViewIfNeeded()
      await figure.getByRole("button", { name: "pause" }).click()
      const step = figure.locator("[data-step]")
      for (;;) {
        const [n, total] = (await step.getAttribute("data-step")).split("/")
        if (n === total) break
        await figure.getByRole("button", { name: "next step" }).click()
      }
      await hide(figure, "[data-step]", "figcaption")
      return figure
    },
  },
  {
    file: "featured-activation-functions.webp",
    note: "activation-functions",
    // with reduced motion the figure opens finished, with every bent line added and none lit
    reducedMotion: true,
    // the four bent lines, and the curve they add up to through the data
    async prepare(page) {
      const figure = page.locator("figure", { hasText: "four bent lines add up" })
      await figure.scrollIntoViewIfNeeded()
      // the row over the drawing, with its legend and hover hint, and the step's sentence at the drawing's foot
      await figure.evaluate((el) => {
        const drawing = el.querySelector("svg[viewBox]")
        drawing.parentElement.previousElementSibling.style.visibility = "hidden"
        drawing.querySelectorAll(":scope > text").values().toArray().at(-1).style.visibility = "hidden"
      })
      await hide(figure, "figcaption")
      return figure
    },
  },
]

// hides parts of a figure, keeping their room so the drawing doesn't move
function hide(figure, ...selectors) {
  return figure.evaluate((el, selectors) => {
    for (const s of selectors) for (const part of el.querySelectorAll(s)) part.style.visibility = "hidden"
  }, selectors)
}

const browser = await chromium.launch()
const only = process.argv.slice(2)
for (const { file, note, reducedMotion, prepare } of SHOTS.filter((s) => !only.length || only.includes(s.note))) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  })
  await page.goto(`${BASE_URL}/notes/${note}`)
  const target = await prepare(page)
  // the site's header floats over the page
  await page.evaluate(() => (document.querySelector("header").style.visibility = "hidden"))
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }))

  // figures fade and fly in: wait until two pictures match
  let png = await target.screenshot()
  for (let i = 0; ; i++) {
    await page.waitForTimeout(500)
    const next = await target.screenshot()
    if (next.equals(png)) break
    if (i === 20) throw new Error(`${note}: the figure never stopped changing`)
    png = next
  }

  // crop to the drawing, padded, and encode as WebP
  const { webp, size } = await page.evaluate(
    async ([src, quality, pad, maxWidth]) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const full = document.createElement("canvas")
      full.width = img.width
      full.height = img.height
      const ctx = full.getContext("2d")
      ctx.drawImage(img, 0, 0)
      const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height)
      // skip the figure's border and its rounded corners; the background is the first pixel inside them
      const edge = 32
      const at = (x, y) => (y * width + x) * 4
      const bg = data.slice(at(edge, edge), at(edge, edge) + 3)
      let [x0, y0, x1, y1] = [width, height, -1, -1]
      for (let y = edge; y < height - edge; y++)
        for (let x = edge; x < width - edge; x++) {
          const i = at(x, y)
          if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24) {
            x0 = Math.min(x0, x)
            y0 = Math.min(y0, y)
            x1 = Math.max(x1, x)
            y1 = Math.max(y1, y)
          }
        }
      // padded, but never out to the border
      const room = Math.round(pad * Math.max(x1 - x0, y1 - y0))
      const left = Math.max(edge, x0 - room)
      const top = Math.max(edge, y0 - room)
      const w = Math.min(width - edge, x1 + room) - left
      const h = Math.min(height - edge, y1 + room) - top
      const scale = Math.min(1, maxWidth / w)
      const out = document.createElement("canvas")
      out.width = Math.round(w * scale)
      out.height = Math.round(h * scale)
      const outCtx = out.getContext("2d")
      outCtx.imageSmoothingQuality = "high"
      outCtx.drawImage(full, left, top, w, h, 0, 0, out.width, out.height)
      return { webp: out.toDataURL("image/webp", quality), size: [out.width, out.height] }
    },
    [`data:image/png;base64,${png.toString("base64")}`, QUALITY, PAD, MAX_WIDTH],
  )
  await page.close()

  const bytes = Buffer.from(webp.split(",")[1], "base64")
  await writeFile(`${OUT}/${file}`, bytes)
  console.log(`${file}: ${size[0]}×${size[1]} px, ${(bytes.length / 1024).toFixed(1)} KB`)
}
await browser.close()

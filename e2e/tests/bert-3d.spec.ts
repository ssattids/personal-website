import { expect, test, type Locator, type Page } from "@playwright/test"

// Unticking a kind of matrix in the BERT 3D explorer and ticking it again has to leave the scene as it was. The matrices
// were once keyed by their place in the list of those on show, so hiding the activations handed each weight's mesh to
// another matrix, which kept the old one's position and scale: some weight matrices vanished.
test("hiding and showing the activations keeps every weight matrix", async ({ page }) => {
  await page.goto("/notes/bert-3d")
  const activations = page.getByRole("checkbox", { name: "Activations" })
  await activations.scrollIntoViewIfNeeded()
  const scene = page.locator("figure canvas")
  await expect(scene).toBeVisible()
  const before = await settled(scene)

  await activations.click()
  await expect(activations).toHaveAttribute("aria-checked", "false")
  await activations.click()
  await expect(activations).toHaveAttribute("aria-checked", "true")
  // off the checkbox, so its hover colour isn't in the picture
  await page.mouse.move(0, 0)
  const after = await settled(scene)

  // Two lines that lie on top of each other may swap which one is drawn last, a few pixels. A lost matrix is thousands.
  expect(await changedPixels(page, before, after)).toBeLessThan(500)
})

// a picture of the scene once it stops changing: it flies in and fades its steps in when it loads
async function settled(scene: Locator) {
  let last = await scene.screenshot()
  for (let i = 0; i < 20; i++) {
    await scene.page().waitForTimeout(500)
    const next = await scene.screenshot()
    if (next.equals(last)) return next
    last = next
  }
  throw new Error("the scene never stopped changing")
}

// how many pixels differ between two PNGs, decoded in the page so the test needs no image library
function changedPixels(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (png: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${png}`
        await image.decode()
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      const [p, q] = [await pixels(a), await pixels(b)]
      let changed = 0
      for (let i = 0; i < p.length; i += 4) {
        if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) changed++
      }
      return changed
    },
    [a.toString("base64"), b.toString("base64")],
  )
}

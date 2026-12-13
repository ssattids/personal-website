import { expect, test } from "@playwright/test"

// A smoke test: the homepage loads and renders without a crash. CI runs it before every deploy.
test("homepage loads without errors", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(`uncaught: ${error.message}`))
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`)
  })

  const response = await page.goto("/")
  expect(response?.status()).toBe(200)

  // React mounted the about page: an empty #root means the app crashed before rendering
  await expect(page.locator("#root main")).toBeVisible()
  await expect(page).toHaveTitle(/Salar Satti/)

  await page.waitForLoadState("networkidle")
  expect(errors).toEqual([])
})

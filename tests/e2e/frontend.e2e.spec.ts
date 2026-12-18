import { test, expect } from '@playwright/test'

test('Bindex pricing plans render', async ({ page }) => {
  await page.goto('http://localhost:3000/pricing')
  await expect(page.locator('body')).toContainText('$2.99')
  await expect(page.locator('body')).toContainText('$24.99')
  await expect(page.locator('body')).toContainText('$59.99')
})

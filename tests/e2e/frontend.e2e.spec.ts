import { test, expect } from '@playwright/test'

test('Trellis Morning web planner synchronizes with mobile preview and supports tasks, beds, journal, and seeds', async ({
  page,
}) => {
  await page.route('**/api/users/me', (r) => r.fulfill({ json: { user: null } }))
  await page.route('https://api.open-meteo.com/**', (r) => r.abort())

  await page.goto('http://localhost:3000')
  await expect(page).toHaveTitle(/Trellis/)
  await expect(page.locator('h1')).toContainText('Good morning')

  // Check Today task completion syncs between workspace and mobile preview
  const workspace = page.locator('#web')
  await workspace.getByLabel('Check soil moisture').check()
  await expect(page.locator('#app')).toContainText('1 of 3 tasks complete')

  // Switch to Beds tab and select Basil plot
  await workspace.getByRole('tab', { name: 'Beds' }).click()
  await workspace.getByRole('button', { name: 'Basil plot 3' }).click()
  await expect(workspace.locator('.trellis-banner')).toContainText('Pinch tips for fuller growth')

  // Add a journal note
  await workspace.getByRole('tab', { name: 'Journal' }).click()
  await workspace.getByLabel('Garden note').fill('Pruned lower tomato suckers.')
  await workspace.getByRole('button', { name: 'Save' }).click()
  await expect(workspace).toContainText('Pruned lower tomato suckers.')

  // Increment seed inventory
  await workspace.getByRole('tab', { name: 'Seeds' }).click()
  await workspace.getByRole('button', { name: 'Add Tomato packet' }).click()
  await expect(workspace.getByLabel('Tomato packets')).toHaveText('2')
})

test('Plant library, plant reference page, zone hub, and pricing pages render', async ({
  page,
}) => {
  await page.goto('http://localhost:3000/plants/tomato')
  await expect(page.locator('h1')).toContainText('Tomato')
  await expect(page.locator('a[href="trellis://plant/tomato"]')).toBeVisible()

  await page.goto('http://localhost:3000/zones/8b/what-to-plant')
  await expect(page.locator('h1')).toContainText('Zone 8b')

  await page.goto('http://localhost:3000/pricing')
  await expect(page.locator('body')).toContainText('$2.99')
  await expect(page.locator('body')).toContainText('$24.99')
  await expect(page.locator('body')).toContainText('$59.99')
})

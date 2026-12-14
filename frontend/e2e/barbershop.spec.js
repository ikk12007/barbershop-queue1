// End-to-end Playwright test on mobile viewport (390x844) against the live stack.
// Run with: BASE_URL=http://localhost:3000 SEED_LAT=13.7456 SEED_LNG=100.534 SEED_PASSWORD=ChangeMeDemo1 npx playwright test frontend/e2e/barbershop.spec.js
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const SEED_LAT = Number(process.env.SEED_LAT || 13.7456);
const SEED_LNG = Number(process.env.SEED_LNG || 100.534);
const SEED_PASSWORD = process.env.SEED_PASSWORD || 'ChangeMeDemo1';

test.use({ viewport: { width: 390, height: 844 } });

test('customer 30m radar booking -> barber 3-step workflow -> earnings & 100m out-of-range', async ({ browser }) => {
  const uniqueEmail = `e2e.${Date.now()}@gmail.com`;

  // 1. Customer context with GPS at SEED_LAT/SEED_LNG
  const customerCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ['geolocation'],
    geolocation: { latitude: SEED_LAT, longitude: SEED_LNG, accuracy: 8 },
  });
  const customerPage = await customerCtx.newPage();

  // Register new customer
  await customerPage.goto(`${BASE_URL}/register`);
  await customerPage.fill('#reg-gmail', uniqueEmail);
  await customerPage.fill('#reg-password', 'Customer123');
  await customerPage.fill('#reg-first', 'สมหญิง');
  await customerPage.fill('#reg-last', 'ทดสอบ');
  await customerPage.fill('#reg-birth', '1995-05-15');
  await customerPage.click('button[type="submit"]');
  await expect(customerPage).toHaveURL(/\/radar/);

  // Only barbers <= 30m appear; Preecha (55m) must NEVER appear
  await expect(customerPage.getByText('สมชาย')).toBeVisible({ timeout: 10000 });
  await expect(customerPage.getByText('Preecha')).toHaveCount(0);

  // Check zero horizontal overflow on 390px viewport
  const overflow = await customerPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  // Open nearest barber sheet, pick first haircut, click Book Queue
  await customerPage.getByRole('button', { name: /สมชาย/ }).click();
  await customerPage.locator('[role="radio"]').first().click();
  await customerPage.getByRole('button', { name: /Book Queue|จองคิว/ }).click();

  // Live tracker appears with waiting status
  await expect(customerPage.getByText(/Waiting|รอคิว/)).toBeVisible({ timeout: 10000 });

  // 2. Barber context (somchai.barber@gmail.com)
  const barberCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const barberPage = await barberCtx.newPage();
  await barberPage.goto(`${BASE_URL}/login`);
  await barberPage.fill('#login-gmail', 'somchai.barber@gmail.com');
  await barberPage.fill('#login-password', SEED_PASSWORD);
  await barberPage.click('button[type="submit"]');
  await expect(barberPage).toHaveURL(/\/barber/);

  // Barber sees customer and runs 3-step workflow
  await expect(barberPage.getByText('สมหญิง')).toBeVisible({ timeout: 10000 });
  const cutBtn = barberPage.locator('[data-action="cutting"]').first();
  const box = await cutBtn.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(56);

  // Step 1: Cutting
  await cutBtn.click();
  await expect(customerPage.getByText(/กำลังตัดผม/)).toBeVisible({ timeout: 10000 });

  // Step 2: Almost Done
  await barberPage.locator('[data-action="almost_done"]').first().click();
  await expect(customerPage.getByText(/ใกล้เสร็จแล้ว/)).toBeVisible({ timeout: 10000 });

  // Step 3: Completed
  await barberPage.locator('[data-action="completed"]').first().click();
  await expect(customerPage.getByText(/เสร็จสิ้น|All done/)).toBeVisible({ timeout: 10000 });

  // Barber checks Earnings tab: today's revenue & transaction table updated
  await barberPage.getByRole('tab', { name: /รายได้|Earnings/ }).click();
  await expect(barberPage.getByText('สมหญิง')).toBeVisible({ timeout: 10000 });

  // 3. Customer moves ~100m away -> no barbers within 30m
  await customerPage.getByRole('button', { name: /จองอีกครั้ง|Book again/ }).click();
  await customerCtx.setGeolocation({ latitude: SEED_LAT + 0.001, longitude: SEED_LNG, accuracy: 8 });
  await expect(customerPage.getByText(/ไม่มีช่างในรัศมี 30 เมตร|No barbers within 30 meters/)).toBeVisible({ timeout: 10000 });

  await customerCtx.close();
  await barberCtx.close();
});

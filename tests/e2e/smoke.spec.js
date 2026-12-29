import { test, expect } from '@playwright/test';

test.describe('AstroSphere E2E Smoke Test', () => {
  test('Alur eksplorasi utama & halaman login admin bebas error runtime', async ({ page }, testInfo) => {
    const pageErrors = [];
    const consoleErrors = [];
    const httpErrors = [];

    page.on('pageerror', (err) => {
      pageErrors.push(`${err.name}: ${err.message}\n${err.stack || ''}`);
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('response', (res) => {
      if (res.status() >= 400) {
        httpErrors.push(`${res.status()} ${res.statusText()} -> ${res.url()}`);
      }
    });

    // 1. Buka halaman utama -> Splash -> klik Masuk -> Masuk sebagai Tamu
    await page.goto('/', { waitUntil: 'networkidle' });
    const loginNavBtn = page.locator('button:has-text("Masuk")').first();
    await expect(loginNavBtn).toBeVisible();
    await loginNavBtn.click();

    const guestBtn = page.locator('button:has-text("Masuk sebagai Tamu")').first();
    await expect(guestBtn).toBeVisible();
    await guestBtn.click();

    // 2. Lewati Guide -> tunggu 3D engine selesai dimuat
    for (let i = 0; i < 6; i++) {
      const skip = page.locator('button:has-text("Lewati")').first();
      if (await skip.isVisible().catch(() => false)) {
        await skip.click();
        break;
      }
      const start = page.locator('button:has-text("Mulai Terbang")').first();
      if (await start.isVisible().catch(() => false)) {
        await start.click();
        break;
      }
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(4000);

    // 3. Uji kontrol terbang dasar
    await page.keyboard.down('Enter');
    await page.waitForTimeout(400);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyA');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('Enter');
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(250);
    await page.keyboard.press('Space');

    // 4. Buka Peta (M) -> pilih Bumi -> Terbang ke sini
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(600);
    const bumiBtn = page.locator('button:has-text("Bumi")').first();
    if (await bumiBtn.isVisible().catch(() => false)) {
      await bumiBtn.click();
      await page.waitForTimeout(300);
      const flyBtn = page.locator('button:has-text("Terbang ke sini")').first();
      if (await flyBtn.isVisible().catch(() => false)) {
        await flyBtn.click();
        await page.waitForTimeout(3000);
      }
    }

    // 5. Menu Jeda (Escape) -> Simulasi Tata Surya 3D (2x siklus buka/tutup)
    for (let cycle = 1; cycle <= 2; cycle++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const solarBtn = page.locator('button:has-text("Simulasi Tata Surya")').first();
      if (await solarBtn.isVisible().catch(() => false)) {
        await solarBtn.click();
        await page.waitForTimeout(900);

        const orbitBtn = page.locator('button[aria-label="Garis orbit"]').first();
        if (await orbitBtn.isVisible().catch(() => false)) await orbitBtn.click();

        const resetBtn = page.locator('button[aria-label="Ulangi dari awal"]').first();
        if (await resetBtn.isVisible().catch(() => false)) await resetBtn.click();

        const closeBtn = page.locator('button[aria-label="Kembali ke menu Jeda"]').first();
        if (await closeBtn.isVisible().catch(() => false)) {
          await closeBtn.click();
          await page.waitForTimeout(400);
        }
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }

    // 6. Buka panel Hanggar Pesawat, Profil, Jurnal, dan Misi
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    for (const label of ['Hanggar Pesawat', 'Profil', 'Jurnal']) {
      const btn = page.locator(`button:has-text("${label}")`).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(700);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
    }

    // 7. Kunjungi /admin/login
    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    testInfo.annotations.push({
      type: 'metrics',
      description: `pageerror=${pageErrors.length}, console.error=${consoleErrors.length}, http>=400=${httpErrors.length}`,
    });

    expect(pageErrors, `Ditemukan pageerror:\n${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Ditemukan console.error:\n${consoleErrors.join('\n')}`).toEqual([]);
    expect(httpErrors, `Ditemukan HTTP >= 400:\n${httpErrors.join('\n')}`).toEqual([]);
  });
});

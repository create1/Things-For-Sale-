import { expect, test } from '@playwright/test';

const EMAIL = 'owner@example.com';
const PASSWORD = 'correct horse battery staple';

test.describe.configure({ mode: 'serial' });

test('setup → shell → logout → login', async ({ page, isMobile }, info) => {
  await page.goto('/');
  if (info.project.name === 'mobile') {
    // First project creates the owner.
    await expect(page).toHaveURL(/\/setup$/);
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/settings\/connections\?onboarding=1/);
  } else {
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/$/);
  }

  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  if (isMobile) {
    for (const name of ['Home', 'Items', 'Add', 'Inbox', 'More'])
      await expect(nav.getByRole('link', { name })).toBeVisible();
    await nav.getByRole('link', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
  } else {
    for (const name of ['Home', 'Items', 'Inbox', 'Tasks', 'Analytics'])
      await expect(nav.getByRole('link', { name })).toBeVisible();
    await page.getByRole('button', { name: 'Log out' }).click();
  }
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill('wrong password here');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect');
});

test('PWA manifest and service worker are served', async ({ request }) => {
  const m = await request.get('/manifest.webmanifest');
  expect(m.ok()).toBe(true);
  const json = (await m.json()) as { icons: { purpose: string }[] };
  expect(json.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  expect((await request.get('/sw.js')).ok()).toBe(true);
  expect((await request.get('/icons/icon-512.png')).ok()).toBe(true);
});

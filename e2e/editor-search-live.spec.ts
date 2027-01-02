import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

test('header search and markdown table editing', async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    process.env.RIJFIKS_IMPORTED_E2E !== '1',
    'Requires the local test database and API',
  );
  const email = `editor-ui-${Date.now()}-${testInfo.workerIndex}@example.test`;
  try {
    const response = await context.request.post('/api/v1/auth/register', {
      data: {
        email,
        displayName: 'Editor test',
        password: 'temporary-password-long',
        preferredLanguage: 'en',
      },
    });
    expect(response.status()).toBe(201);
    await page.goto('/');
    if (testInfo.project.name === 'chromium') {
      const header = page.getByRole('banner');
      const search = header.getByRole('search');
      const profile = header.getByRole('button', { name: /editor test/i });
      await expect(search).toBeVisible();
      const searchBox = await search.boundingBox();
      const profileBox = await profile.boundingBox();
      expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(
        profileBox!.x,
      );
      await page.setViewportSize({ width: 768, height: 900 });
      const compactSearch = await search.boundingBox();
      const more = await header.getByRole('button', { name: /more/i }).boundingBox();
      expect(more!.x + more!.width).toBeLessThanOrEqual(compactSearch!.x);
      await search.getByRole('textbox').fill('priority');
      await search.getByRole('button', { name: 'Search' }).click();
      await expect(page).toHaveURL(/\/search\?q=priority/);
      await expect(
        page
          .locator('main')
          .getByRole('textbox', { name: 'Search all learning content' }),
      ).toHaveValue('priority');
    } else {
      await expect(
        page
          .getByRole('navigation', { name: 'Quick navigation' })
          .getByRole('link', { name: 'Search' }),
      ).toBeVisible();
    }
    execFileSync(
      'docker',
      [
        'exec',
        'cbr-postgres-1',
        'psql',
        '-U',
        'cbr',
        '-d',
        'cbr',
        '-c',
        `UPDATE users SET role='admin' WHERE email='${email}'`,
      ],
      { stdio: 'ignore' },
    );
    await page.goto('/admin/lessons?create=1');
    const editor = page.getByRole('textbox', {
      name: 'Lesson fallback content',
    });
    await expect(editor).toBeVisible();
    await editor.click();
    await editor.evaluate((element) => {
      const data = new DataTransfer();
      data.setData(
        'text/plain',
        '| Road user | Action |\n| --- | --- |\n| Car | Wait |',
      );
      element.dispatchEvent(
        new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        }),
      );
    });
    await expect(editor.getByRole('cell', { name: 'Wait' })).toBeVisible();
    await editor.getByRole('cell', { name: 'Wait' }).click();
    await page.getByRole('button', { name: 'Add table row' }).click();
    await expect(editor.locator('tr')).toHaveCount(3);
  } finally {
    if (!/^editor-ui-\d+-\d+@example\.test$/.test(email))
      throw new Error('Invalid cleanup email');
    execFileSync(
      'docker',
      [
        'exec',
        'cbr-postgres-1',
        'psql',
        '-U',
        'cbr',
        '-d',
        'cbr',
        '-c',
        `DELETE FROM users WHERE email='${email}'`,
      ],
      { stdio: 'ignore' },
    );
  }
});

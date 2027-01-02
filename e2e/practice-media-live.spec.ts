import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

for (const language of ['nl', 'en'] as const) {
  test(`practice quiz renders supplied media in ${language}`, async ({
    page,
    context,
  }, testInfo) => {
    test.skip(
      process.env.RIJFIKS_IMPORTED_E2E !== '1',
      'Requires the local imported test database and API',
    );
    test.setTimeout(60_000);
    const email = `practice-media-browser-${Date.now()}-${testInfo.workerIndex}@example.test`;
    try {
      const registered = await context.request.post('/api/v1/auth/register', {
        data: {
          email,
          displayName: 'Media browser test',
          password: 'temporary-password-long',
          preferredLanguage: language,
        },
      });
      expect(registered.status()).toBe(201);
      // Actual question/media endpoints; session storage supplies a deterministic quiz selection.
      const ids = [
        'practice-l02-01',
        'practice-l07-03',
        'practice-l14-03',
        'practice-l22-01',
        'practice-l28-03',
        'practice-l32-01',
        'practice-l40-02',
        'practice-l44-01',
        'practice-l24-02',
      ];
      const questions = [];
      const metadata: Array<{
        id: string;
        kind: string;
        altTextNl: string;
        altTextEn: string;
      }> = [];
      for (const id of ids) {
        const q = await context.request.get(`/api/v1/questions/${id}`);
        expect(q.status()).toBe(200);
        questions.push(await q.json());
        const response = await context.request.get(
          `/api/v1/content-media/question/${id}`,
        );
        expect(response.status()).toBe(200);
        const body = await response.json();
        if (id === 'practice-l24-02') {
          expect(body.media).toHaveLength(0);
          continue;
        }
        expect(body.media).toHaveLength(1);
        metadata.push(body.media[0]);
      }
      await page.goto('/');
      await page.evaluate((questions) => {
        sessionStorage.setItem(
          'roadready.quiz.media-test',
          JSON.stringify({ id: 'media-test', topicId: 'm01', questions }),
        );
      }, questions);
      await page.goto('/quizzes/media-test');
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      for (const asset of metadata) {
        const alt = language === 'nl' ? asset.altTextNl : asset.altTextEn;
        expect(alt).toBeTruthy();
        if (asset.kind === 'video') {
          const video = page.getByLabel(alt, { exact: true });
          await expect(video).toBeVisible();
          await expect(video).toHaveAttribute('controls', '');
          await expect(video).toHaveAttribute('poster', /.+/);
          await video.evaluate(async (element: HTMLVideoElement) => {
            element.muted = true;
            await element.play();
          });
          await expect
            .poll(() =>
              video.evaluate(
                (element: HTMLVideoElement) => element.currentTime,
              ),
            )
            .toBeGreaterThan(0.1);
        } else {
          const image = page.getByRole('img', { name: alt, exact: true });
          await image.locator('xpath=ancestor::figure').scrollIntoViewIfNeeded();
          await expect(image).toBeVisible();
          await expect
            .poll(() =>
              image.evaluate(
                (element: HTMLImageElement) => element.naturalWidth,
              ),
            )
            .toBeGreaterThan(0);
          const box = await image.boundingBox();
          expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        }
      }
    } finally {
      if (!/^practice-media-browser-\d+-\d+@example\.test$/.test(email))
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
}

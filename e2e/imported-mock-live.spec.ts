import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

test('imported paper renders and persists mixed interactions', async ({
  page,
  context,
}, testInfo) => {
  test.skip(
    process.env.RIJFIKS_IMPORTED_E2E !== '1',
    'Requires the local imported test database and API',
  );
  const email = `mock-browser-${Date.now()}-${testInfo.workerIndex}@example.test`;
  try {
    const registration = await context.request.post('/api/v1/auth/register', {
      data: {
        email,
        displayName: 'Browser test',
        password: 'temporary-password-long',
        preferredLanguage: 'en',
      },
    });
    expect(registration.status()).toBe(201);
    await page.goto('/exams');
    await expect(page.getByLabel('Choose a mock exam')).toBeVisible();
    await page.getByLabel('Choose a mock exam').selectOption('rf-mock-01');
    await page.getByRole('button', { name: /start.*exam/i }).click();
    await expect(page).toHaveURL(/\/exams\/[a-f0-9]+$/);
    const activeResponse = await context.request.get('/api/v1/exams/active');
    const activeText = await activeResponse.text();
    expect(activeText).not.toContain('correctAnswer');
    expect(activeText).not.toContain('explanation');
    const exam = JSON.parse(activeText) as {
      id: string;
      questions: Array<{
        id: string;
        type: string;
        media: Array<{ kind: string }>;
      }>;
    };
    expect(exam.questions).toHaveLength(50);
    const openQuestion = async (index: number) => {
      await page.locator('details.exam-overview').evaluate((node) => {
        (node as HTMLDetailsElement).open = true;
      });
      await page
        .getByRole('button', { name: new RegExp(`^Question ${index + 1}:`) })
        .click();
      await page.locator('details.exam-overview').evaluate((node) => {
        (node as HTMLDetailsElement).open = false;
      });
    };
    const textOnly = exam.questions.findIndex(
      (q) =>
        !q.media?.length &&
        !['hotspot', 'drag_single', 'drag_order'].includes(q.type),
    );
    expect(textOnly).toBeGreaterThanOrEqual(0);
    await openQuestion(textOnly);
    await expect(page.locator('.exam-workspace')).toHaveClass(
      /exam-workspace-text-only/,
    );
    await expect(page.locator('.exam-visual')).toHaveCount(0);
    const area = await page.locator('.exam-question-area').boundingBox();
    const workspace = await page.locator('.exam-workspace').boundingBox();
    const viewport = page.viewportSize();
    expect(area).not.toBeNull();
    expect(workspace).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(area!.width).toBeLessThanOrEqual(760);
    expect(area!.x).toBeGreaterThanOrEqual(24);
    expect(
      Math.abs(area!.x + area!.width / 2 - viewport!.width / 2),
    ).toBeLessThan(2);
    expect(
      Math.abs(
        area!.y + area!.height / 2 - (workspace!.y + workspace!.height / 2),
      ),
    ).toBeLessThan(2);

    const hotspot = exam.questions.findIndex((q) => q.type === 'hotspot');
    expect(hotspot).toBeGreaterThanOrEqual(0);
    await openQuestion(hotspot);
    await expect(page.locator('.exam-workspace')).not.toHaveClass(
      /exam-workspace-text-only/,
    );
    await expect(page.locator('.exam-visual')).toBeVisible();
    await expect(
      page.getByRole('application', { name: /interactive image/i }),
    ).toBeVisible();
    await page
      .getByRole('group', { name: /interactive image/i })
      .getByRole('button', { name: 'A', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await (await context.request.get('/api/v1/exams/active')).json())
            .questions[hotspot].selectedAnswer?.point,
      )
      .toBeTruthy();
    await page.reload();
    await openQuestion(hotspot);
    await expect(page.getByLabel(/selected location/i)).toBeVisible();
    const order = exam.questions.findIndex((q) => q.type === 'drag_order');
    await openQuestion(order);
    await page.getByRole('button', { name: '1', exact: true }).click();
    await page.getByRole('button', { name: /place answer in A/i }).click();
    await expect
      .poll(
        async () =>
          (await (await context.request.get('/api/v1/exams/active')).json())
            .questions[order].selectedAnswer?.placements?.length,
      )
      .toBe(1);
    const video = exam.questions.findIndex((q) =>
      q.media.some((m) => m.kind === 'video'),
    );
    await openQuestion(video);
    const player = page.locator('video');
    await expect(player).toHaveAttribute('controls', '');
    await player.evaluate(async (element: HTMLVideoElement) => {
      element.muted = true;
      await element.play();
    });
    await expect
      .poll(() =>
        player.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeGreaterThan(0.1);
    await page
      .getByRole('button', { name: /finish exam/i })
      .first()
      .click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /submit exam/i })
      .click();
    await expect(page).toHaveURL(/\/results$/);
    await expect(page.getByText('44 / 50 (88%) CBR pass mark')).toBeVisible();
    const topicSection = page.getByRole('region', { name: 'Results by topic' });
    const topicCards = topicSection.locator('ul > li > a');
    expect(await topicCards.count()).toBeGreaterThan(1);
    await expect(topicCards.first()).toHaveAttribute(
      'href',
      /^\/topics\/m\d+$/,
    );
    const firstCard = await topicCards.nth(0).boundingBox();
    const secondCard = await topicCards.nth(1).boundingBox();
    if (testInfo.project.name === 'mobile-chromium') {
      expect(Math.abs(firstCard!.x - secondCard!.x)).toBeLessThan(2);
      expect(secondCard!.y).toBeGreaterThan(firstCard!.y);
    } else {
      expect(secondCard!.x).toBeGreaterThan(firstCard!.x);
      expect(Math.abs(firstCard!.y - secondCard!.y)).toBeLessThan(2);
    }
    await expect(topicSection.getByRole('progressbar')).toHaveCount(0);
    await expect(topicSection.getByText('Needs practice')).toHaveCount(0);
    const savedResult = await (
      await context.request.get(`/api/v1/exams/${exam.id}/result`)
    ).json();
    expect(savedResult.paperId).toBe('rf-mock-01');
    expect(savedResult.totalQuestions).toBe(50);
    expect(savedResult.passingScore).toBe(44);
    expect(savedResult.questions[order].answered).toBe(false);
    await expect(
      page.getByRole('button', {
        name: new RegExp(`#${order + 1}.*Unanswered`),
      }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('exam-results.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Review mistakes' }).click();
    await expect(
      page.getByRole('button', { name: /^Mistakes \(/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    const review = page.getByRole('region', { name: 'Question Review' });
    await review.locator('ol > li > button').first().click();
    await expect(review.getByText('Your answer').first()).toBeVisible();
    await expect(
      review.getByText('Correct answer', { exact: true }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Retake exam' }).click();
    await expect(page).toHaveURL(/\/exams\/[a-f0-9]+$/);
    const retry = await (
      await context.request.get('/api/v1/exams/active')
    ).json();
    expect(retry.id).not.toBe(exam.id);
    expect(retry.questions.map((q: { id: string }) => q.id)).toEqual(
      exam.questions.map((q) => q.id),
    );
  } finally {
    if (!/^mock-browser-\d+-\d+@example\.test$/.test(email))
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

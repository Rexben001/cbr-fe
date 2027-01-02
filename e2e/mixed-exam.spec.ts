import { expect, test } from '@playwright/test';

test('mixed-format exam preserves answers and shows review after submission', async ({
  page,
}) => {
  const imageURL =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="600" height="300"%3E%3Crect width="600" height="300" fill="%23ddd"/%3E%3C/svg%3E';
  const image = {
    id: 'scene',
    kind: 'image',
    altText: 'Junction illustration',
    caption: '',
    transcript: '',
  };
  const video = {
    id: 'clip',
    kind: 'video',
    altText: 'Traffic animation',
    caption: '',
    transcript: '',
  };
  const options = [
    { id: 'a', text: 'First answer' },
    { id: 'b', text: 'Second answer' },
  ];
  const common = {
    topic: 'topic',
    difficulty: 'easy',
    options,
    flagged: false,
    media: [],
  };
  const regions = [
    {
      id: 'zone1',
      label: 'Left',
      shape: 'rectangle',
      x: 0.1,
      y: 0.1,
      width: 0.3,
      height: 0.3,
    },
    {
      id: 'zone2',
      label: 'Right',
      shape: 'rectangle',
      x: 0.6,
      y: 0.1,
      width: 0.3,
      height: 0.3,
    },
  ];
  const questions = [
    { ...common, id: 'text', text: 'Text question', type: 'single_choice' },
    {
      ...common,
      id: 'image',
      text: 'Image question',
      type: 'single_choice',
      media: [image],
    },
    {
      ...common,
      id: 'video',
      text: 'Animation question',
      type: 'single_choice',
      media: [video],
    },
    {
      ...common,
      id: 'multi',
      text: 'Multiple question',
      type: 'multiple_choice',
    },
    {
      ...common,
      id: 'number',
      text: 'Numeric question',
      type: 'numeric_input',
      options: [],
    },
    {
      ...common,
      id: 'hotspot',
      text: 'Hotspot question',
      type: 'hotspot',
      options: [],
      interaction: {},
      media: [image],
    },
    {
      ...common,
      id: 'order',
      text: 'Ordering question',
      type: 'drag_order',
      options: [],
      interaction: {
        zones: regions,
        markers: [
          { id: 'm1', label: '1' },
          { id: 'm2', label: '2' },
        ],
      },
      media: [image],
    },
  ];
  const answers: Record<string, object> = {};
  const current = () => ({
    id: 'mixed',
    status: 'in_progress',
    totalQuestions: questions.length,
    passingScore: 6,
    startedAt: '2026-01-01T00:00:00Z',
    expiresAt: '2099-01-01T00:00:00Z',
    allowReplay: true,
    questions: questions.map((q) => ({ ...q, selectedAnswer: answers[q.id] })),
  });
  await page.route('**/test-video.mp4', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await route.abort().catch(() => undefined);
  });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: object, status = 200) =>
      route.fulfill({ json: body, status });
    if (path === '/api/v1/auth/me')
      return json({
        id: 'user',
        email: 'e2e@example.test',
        displayName: 'Test',
        preferredLanguage: 'en',
        role: 'learner',
        emailVerified: true,
      });
    if (path === '/api/v1/features')
      return json({ features: { mock_exams: true } });
    if (path === '/api/v1/topics')
      return json({
        topics: [
          {
            id: 'topic',
            slug: 'topic',
            title: 'Priority rules',
            description: '',
            displayOrder: 1,
          },
        ],
      });
    if (path.includes('/media/') && path.endsWith('/access'))
      return json({
        media: {
          ...(path.includes('/scene/') ? image : video),
          url: path.includes('/scene/') ? imageURL : '/test-video.mp4',
          sourceReference: '',
        },
      });
    const answerMatch = path.match(/\/answers\/([^/]+)$/);
    if (answerMatch) {
      answers[answerMatch[1]] = request.postDataJSON();
      return json(current());
    }
    if (path.endsWith('/flags/text')) {
      questions[0].flagged = request.postDataJSON().flagged;
      return json(current());
    }
    if (path.endsWith('/submit')) return json({});
    if (path.endsWith('/result'))
      return json({
        id: 'mixed',
        status: 'completed',
        correctAnswers: 7,
        incorrectAnswers: 0,
        unanswered: 0,
        percentage: 100,
        passed: true,
        questions: questions.map((q) => ({
          question: q,
          selectedAnswer: answers[q.id],
          correctAnswer:
            q.id === 'number'
              ? { numericValue: 12.5 }
              : q.id === 'hotspot'
                ? { regionId: 'zone1', region: regions[0] }
                : q.id === 'order'
                  ? {
                      placements: [
                        { markerId: 'm1', zoneId: 'zone1' },
                        { markerId: 'm2', zoneId: 'zone2' },
                      ],
                    }
                  : { answerIds: q.id === 'multi' ? ['a', 'b'] : ['a'] },
          explanation: 'Review explanation',
          correct: true,
        })),
      });
    if (path === '/api/v1/exams/mixed') return json(current());
    return json({});
  });
  await page.goto('/exams/mixed');
  await expect(page.getByText('Text question')).toBeVisible();
  await page.getByRole('radio', { name: /First answer/ }).click();
  await expect(page.getByRole('radio', { name: /First answer/ })).toBeChecked();
  await page.getByRole('button', { name: /flag current question/i }).click();
  const next = page.getByRole('button', { name: /Next/i });
  await next.click();
  await expect(page.getByAltText('Junction illustration')).toBeVisible();
  await page.getByRole('radio', { name: /First answer/ }).click();
  await expect(page.getByRole('radio', { name: /First answer/ })).toBeChecked();
  await next.click();
  await expect(page.locator('video')).toHaveAttribute('controls', '');
  await page.getByRole('radio', { name: /First answer/ }).click();
  await expect(page.getByRole('radio', { name: /First answer/ })).toBeChecked();
  await next.click();
  await page.getByRole('checkbox', { name: /First answer/ }).click();
  await expect(
    page.getByRole('checkbox', { name: /First answer/ }),
  ).toBeChecked();
  await page.getByRole('checkbox', { name: /Second answer/ }).click();
  await expect(
    page.getByRole('checkbox', { name: /Second answer/ }),
  ).toBeChecked();
  await next.click();
  await page
    .getByRole('textbox', { name: /numeric answer/i })
    .pressSequentially('12,5');
  await next.click();
  await page
    .getByRole('application', { name: /interactive image/i })
    .click({ position: { x: 25, y: 25 } });
  await next.click();
  await page.getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('button', { name: 'Place answer in Left' }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Place answer in Right' }).click();
  await page.getByRole('button', { name: /Previous/i }).click();
  await page.getByRole('button', { name: /Previous/i }).click();
  await expect(
    page.getByRole('textbox', { name: /numeric answer/i }),
  ).toHaveValue('12.5');
  await next.click();
  await next.click();
  await page
    .getByRole('button', { name: /finish/i })
    .first()
    .click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /submit/i })
    .click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(page.getByText('Results by topic')).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Priority rules.*View topic/i }),
  ).toHaveAttribute('href', '/topics/topic');
  await expect(page.getByText('Results by answer format')).toHaveCount(0);
  await expect(page.getByText('Results by media')).toHaveCount(0);
  await page.getByRole('button', { name: /#1.*Text question/ }).click();
  await expect(page.getByText('Review explanation').first()).toBeVisible();
});

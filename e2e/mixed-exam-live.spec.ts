import { expect, test } from '@playwright/test';

test('real API and database score a mixed-format exam', async ({ page, context, baseURL }) => {
  test.skip(process.env.RIJFIKS_LIVE_E2E !== '1', 'Requires isolated mixed exam fixture server');
  await context.addCookies([{ name: 'rijfiks_session', value: 'ok', url: baseURL! }]);
  await page.goto('/');
  const silentVideo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 120; canvas.height = 60;
    const drawing = canvas.getContext('2d')!;
    drawing.fillStyle = '#338899'; drawing.fillRect(0, 0, canvas.width, canvas.height);
    const stream = canvas.captureStream(10);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
    recorder.start();
    for (let frame = 0; frame < 8; frame++) {
      drawing.fillStyle = frame % 2 ? '#338899' : '#557799';
      drawing.fillRect(0, 0, canvas.width, canvas.height);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    return Array.from(new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()));
  });
  await page.route('**/fixture.mp4', (route) => route.fulfill({ contentType: 'video/webm', body: Buffer.from(silentVideo) }));
  expect(silentVideo.length).toBeGreaterThan(200);
  const active = await page.request.get('/api/v1/exams/active');
  if (active.ok()) { const previous = await active.json(); await page.request.post(`/api/v1/exams/${previous.id}/submit`); }
  const started = await page.request.post('/api/v1/exams');
  expect(started.status()).toBe(201);
  const raw = await started.text();
  expect(raw).not.toContain('correctAnswer');
  expect(raw).not.toContain('regionId');
  const exam = JSON.parse(raw) as { id: string; questions: Array<{ id: string }> };
  expect(exam.questions).toHaveLength(7);
  await page.goto(`/exams/${exam.id}`);
  for (let index = 0; index < exam.questions.length; index++) {
    const id = exam.questions[index].id;
    await expect(page.getByText(id, { exact: true }).first()).toBeVisible();
    if (['text', 'image', 'video'].includes(id)) {
      if (id === 'video') {
        const player = page.locator('video');
        await expect(player).toHaveAttribute('controls', '');
        await player.evaluate(async (video) => { await video.play(); await new Promise<void>((resolve) => { video.onended = () => resolve(); }); });
      }
      await page.getByRole('radio', { name: /first answer/i }).click();
      await expect(page.getByRole('radio', { name: /first answer/i })).toBeChecked();
    } else if (id === 'multi') {
      await page.getByRole('checkbox', { name: /first answer/i }).click();
      await expect(page.getByRole('checkbox', { name: /first answer/i })).toBeChecked();
      await page.getByRole('checkbox', { name: /second answer/i }).click();
      await expect(page.getByRole('checkbox', { name: /second answer/i })).toBeChecked();
    } else if (id === 'number') {
      await page.getByRole('textbox', { name: /numeric answer/i }).pressSequentially('12,5');
    } else if (id === 'hotspot') {
      await page.getByRole('application', { name: /interactive image/i }).click({ position: { x: 25, y: 25 } });
    } else if (id === 'order') {
      await page.getByRole('button', { name: '1', exact: true }).click();
      await page.getByRole('button', { name: 'Place answer in Left' }).click();
      await page.getByRole('button', { name: '2', exact: true }).click();
      await page.getByRole('button', { name: 'Place answer in Right' }).click();
    }
    if (index < exam.questions.length - 1) await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: /finish exam/i }).first().click();
  await page.getByRole('alertdialog').getByRole('button', { name: /submit exam/i }).click();
  await expect(page).toHaveURL(/\/results$/);
  await expect(page.getByText(/7 correct/)).toBeVisible();
  const result = await page.request.get(`/api/v1/exams/${exam.id}/result`);
  expect(result.status()).toBe(200);
  const review = await result.json();
  expect(review.correctAnswers).toBe(7);
  expect(review.questions.find((item: { question: { id: string } }) => item.question.id === 'hotspot').correctAnswer.region.id).toBe('zone1');
});

test('real API distinguishes wrong and unanswered questions', async ({ page, context, baseURL }) => {
  test.skip(process.env.RIJFIKS_LIVE_E2E !== '1', 'Requires isolated mixed exam fixture server');
  await context.addCookies([{ name: 'rijfiks_session', value: 'ok', url: baseURL! }]);
  const active = await page.request.get('/api/v1/exams/active');
  if (active.ok()) { const previous = await active.json(); await page.request.post(`/api/v1/exams/${previous.id}/submit`); }
  const started = await page.request.post('/api/v1/exams');
  expect(started.status()).toBe(201);
  const exam = await started.json();
  const answer = await page.request.put(`/api/v1/exams/${exam.id}/answers/text`, { data: { answerIds: ['b'] } });
  expect(answer.status()).toBe(200);
  const submitted = await page.request.post(`/api/v1/exams/${exam.id}/submit`);
  expect(submitted.status()).toBe(200);
  const result = await submitted.json();
  expect(result.correctAnswers).toBe(0);
  expect(result.incorrectAnswers).toBe(1);
  expect(result.unanswered).toBe(6);
  expect(result.passed).toBe(false);
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { learningAPI } from './api/learning';
import { EmbeddedLessonQuiz } from './lesson-quiz';

afterEach(() => vi.restoreAllMocks());

it('shows prompt media before submission and feedback media only after submission', async () => {
  vi.spyOn(learningAPI, 'embeddedLessonQuiz').mockResolvedValue({
    id: 'quiz',
    lessonId: 'lesson',
    title: 'Check',
    questions: [
      {
        id: 'question',
        text: 'Which?',
        type: 'single_select',
        options: [{ id: 'a', text: 'Answer' }],
        explanation: '',
        mediaId: 'prompt',
      },
    ],
  });
  const mediaAccess = vi
    .spyOn(learningAPI, 'mediaAccess')
    .mockImplementation(async (id) => ({
      media: {
        id,
        kind: 'image',
        url: `/${id}.png`,
        altText: id,
        caption: '',
        transcript: '',
        sourceReference: '',
      },
      expiresAt: '',
    }));
  vi.spyOn(learningAPI, 'submitEmbeddedLessonQuiz').mockResolvedValue({
    attemptId: 'attempt',
    totalQuestions: 1,
    correctAnswers: 1,
    feedback: [
      {
        questionId: 'question',
        correct: true,
        explanation: 'Explanation',
        correctAnswerIds: ['a'],
        mediaId: 'feedback',
      },
    ],
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <EmbeddedLessonQuiz lessonId="lesson" quizId="quiz" />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole('img', { name: 'prompt' }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('img', { name: 'feedback' }),
  ).not.toBeInTheDocument();
  expect(mediaAccess).not.toHaveBeenCalledWith('feedback');
  fireEvent.click(screen.getByRole('radio', { name: /Answer/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  expect(
    await screen.findByRole('img', { name: 'feedback' }),
  ).toBeInTheDocument();
  await waitFor(() => expect(mediaAccess).toHaveBeenCalledWith('feedback'));
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExamIntroPage, ExamPage, ExamResultsPage } from './exam-pages';
import { examsAPI } from './api/exams';
import { learningAPI } from './api/learning';
import { APIError } from './api/client';

const exam = {
  id: 'exam-1',
  status: 'in_progress',
  totalQuestions: 2,
  passingScore: 1,
  startedAt: '2026-11-12T12:00:00Z',
  expiresAt: '2099-11-12T12:30:00Z',
  questions: [
    {
      id: 'q1',
      topic: 'priority',
      text: 'Who goes first?',
      difficulty: 'easy',
      media: [],
      flagged: false,
      options: [
        { id: 'a', text: 'Car A' },
        { id: 'b', text: 'Car B' },
      ],
    },
    {
      id: 'q2',
      topic: 'signs',
      text: 'What does the sign mean?',
      difficulty: 'easy',
      media: [],
      flagged: false,
      options: [
        { id: 'a', text: 'Stop' },
        { id: 'b', text: 'Go' },
      ],
    },
  ],
};

function Location() {
  return <p>Location: {useLocation().pathname}</p>;
}

describe('active mock exam navigation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(exam), { status: 200 }),
    );
  });

  it('keeps branding non-clickable, centers the counter, and uses an accessible exit modal', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/exam-1']}>
          <Routes>
            <Route
              path="/exams/:id"
              element={
                <>
                  <ExamPage />
                  <Location />
                </>
              }
            />
            <Route path="*" element={<Location />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Who goes first?')).toBeInTheDocument();
    expect(screen.getByLabelText(/rijfiks active exam/i).tagName).toBe('SPAN');
    expect(screen.getByText(/location: \/exams\/exam-1/i)).toBeInTheDocument();
    const counter = screen
      .getAllByText(/question 1 of 2/i)
      .find((item) => item.closest('footer'));
    expect(counter).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /leave exam/i }));
    const dialog = screen.getByRole('alertdialog', {
      name: /leave this exam/i,
    });
    expect(dialog).toHaveTextContent(/saved answers will remain available/i);
    expect(dialog).toHaveTextContent(/timer will continue/i);
    expect(screen.getByRole('button', { name: 'Continue exam' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Continue exam' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText(/location: \/exams\/exam-1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /leave exam/i }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Leave exam',
      }),
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(
      screen.getByText(/location: \/exams\/history$/i),
    ).toBeInTheDocument();
  });

  it('switches between text-only and media layouts as the learner navigates', async () => {
    const withMedia = {
      ...exam,
      questions: [
        exam.questions[0],
        {
          ...exam.questions[1],
          media: [
            {
              id: 'sign',
              kind: 'image',
              altText: 'Traffic sign',
              caption: '',
              transcript: '',
            },
          ],
        },
      ],
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).includes('/media/sign/access')
        ? new Response(
            JSON.stringify({
              media: {
                id: 'sign',
                kind: 'image',
                url: '/sign.png',
                altText: 'Traffic sign',
                caption: '',
                transcript: '',
                sourceReference: '',
              },
            }),
            { status: 200 },
          )
        : new Response(JSON.stringify(withMedia), { status: 200 }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/exam-1']}>
          <Routes>
            <Route path="/exams/:id" element={<ExamPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText('Who goes first?');
    expect(container.querySelector('.exam-workspace')).toHaveClass(
      'exam-workspace-text-only',
    );
    expect(container.querySelector('.exam-visual')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /car a/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByAltText('Traffic sign')).toBeInTheDocument();
    expect(container.querySelector('.exam-workspace')).not.toHaveClass(
      'exam-workspace-text-only',
    );
    expect(container.querySelector('.exam-visual')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /previous/i }));
    expect(container.querySelector('.exam-workspace')).toHaveClass(
      'exam-workspace-text-only',
    );
    expect(container.querySelector('.exam-visual')).not.toBeInTheDocument();
  });
});

describe('exam landing availability', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('keeps start available when resume and history checks fail', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'temporary failure' }), {
        status: 500,
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams']}>
          <Routes>
            <Route path="/exams" element={<ExamIntroPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole('button', { name: /start practice exam/i }),
    ).toBeEnabled();
    expect(
      screen.queryByText(/exam information could not be loaded/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/you can still start safely/i)).toBeInTheDocument();
  });
});

describe('exam results', () => {
  it('sorts topic performance, filters and expands mistakes, and retakes the same paper', async () => {
    vi.spyOn(examsAPI, 'result').mockResolvedValue({
      id: 'exam-1',
      status: 'completed',
      totalQuestions: 3,
      passingScore: 2,
      paperId: 'paper-1',
      extendedTime: true,
      correctAnswers: 1,
      incorrectAnswers: 1,
      unanswered: 1,
      percentage: 33,
      passed: false,
      questions: [
        {
          question: { ...exam.questions[0], difficulty: 'easy', media: [] },
          selectedAnswerId: 'a',
          correctAnswerId: 'a',
          selectedAnswer: { answerIds: ['a'] },
          correctAnswer: { answerIds: ['a'] },
          explanation: 'First explanation',
          correct: true,
          answered: true,
        },
        {
          question: { ...exam.questions[1], difficulty: 'easy', media: [] },
          selectedAnswerId: 'b',
          correctAnswerId: 'a',
          selectedAnswer: { answerIds: ['b'] },
          correctAnswer: { answerIds: ['a'] },
          explanation: 'Second explanation',
          correct: false,
          answered: true,
        },
        {
          question: {
            ...exam.questions[1],
            id: 'q3',
            text: 'Which sign is this?',
            difficulty: 'easy',
            media: [],
          },
          selectedAnswerId: '',
          correctAnswerId: 'a',
          selectedAnswer: {},
          correctAnswer: { answerIds: ['a'] },
          explanation: 'Third explanation',
          correct: false,
          answered: false,
        },
      ],
    });
    vi.spyOn(learningAPI, 'listTopics').mockResolvedValue([
      {
        id: 'priority',
        slug: 'priority',
        title: 'Priority rules',
        description: '',
        displayOrder: 1,
      },
      {
        id: 'signs',
        slug: 'signs',
        title: 'Traffic signs',
        description: '',
        displayOrder: 2,
      },
    ]);
    const start = vi.spyOn(examsAPI, 'start').mockResolvedValue({
      ...exam,
      id: 'fresh',
      status: 'in_progress',
      questions: [],
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/exam-1/results']}>
          <Routes>
            <Route path="/exams/:id/results" element={<ExamResultsPage />} />
            <Route path="/exams/:id" element={<Location />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const heading = await screen.findByRole('heading', {
      name: 'Results by topic',
    });
    const topicsCard = heading.closest('section')!;
    await within(topicsCard).findByText('Traffic signs');
    const rows = within(topicsCard).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Traffic signs');
    expect(rows[0]).toHaveTextContent('0 / 2');
    expect(within(rows[0]).getByText('0 / 2')).toHaveClass('text-rose-600');
    expect(rows[1]).toHaveTextContent('Priority rules');
    expect(within(rows[1]).getByText('1 / 1')).toHaveClass('text-emerald-600');
    expect(
      within(topicsCard).getByRole('link', {
        name: /Traffic signs.*0 \/ 2.*correct.*View topic/i,
      }),
    ).toHaveAttribute('href', '/topics/signs');
    expect(
      within(topicsCard).queryByRole('progressbar'),
    ).not.toBeInTheDocument();
    expect(
      within(topicsCard).queryByText('Needs practice'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('2 / 3 (67%) pass mark')).toBeInTheDocument();
    expect(
      screen.queryByText('Results by answer format'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Results by media')).not.toBeInTheDocument();
    expect(screen.queryByText('Recommended lessons')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All (3)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('button', { name: 'Incorrect (1)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unanswered (1)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Correct (1)' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review mistakes' }));
    expect(
      screen.getByRole('button', { name: 'Mistakes (2)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Who goes first?')).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /#2.*What does the sign mean/i }),
    );
    expect(screen.getByText('Your answer').parentElement).toHaveTextContent(
      'Go',
    );
    expect(screen.getByText('Correct answer').parentElement).toHaveTextContent(
      'Stop',
    );
    expect(screen.getByText('Second explanation')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unanswered (1)' }));
    expect(
      screen.queryByText('What does the sign mean?'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Which sign is this?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retake exam' }));
    expect(
      await screen.findByText(/location: \/exams\/fresh/i),
    ).toBeInTheDocument();
    expect(start).toHaveBeenCalledWith('paper-1', true);
    vi.restoreAllMocks();
  });

  it('shows the 44 of 50 CBR pass mark for the standard exam', async () => {
    vi.spyOn(examsAPI, 'result').mockResolvedValue({
      id: 'standard',
      status: 'completed',
      totalQuestions: 50,
      passingScore: 44,
      correctAnswers: 44,
      incorrectAnswers: 6,
      unanswered: 0,
      percentage: 88,
      passed: true,
      questions: Array.from({ length: 50 }, (_, index) => ({
        question: {
          ...exam.questions[0],
          id: `q${index}`,
          difficulty: 'easy' as const,
          media: [],
        },
        selectedAnswerId: 'a',
        correctAnswerId: 'a',
        selectedAnswer: { answerIds: ['a'] },
        correctAnswer: { answerIds: ['a'] },
        explanation: '',
        correct: index < 44,
        answered: true,
      })),
    });
    vi.spyOn(learningAPI, 'listTopics').mockResolvedValue([]);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/standard/results']}>
          <Routes>
            <Route path="/exams/:id/results" element={<ExamResultsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByRole('heading', { name: /44 \/ 50 correct/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('44 / 50 (88%) CBR pass mark')).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Exam score' }),
    ).toHaveAttribute('aria-valuenow', '88');
    vi.restoreAllMocks();
  });

  it('uses the requested topic score colors at the 50% and 80% boundaries', async () => {
    const cases = [
      ...Array.from({ length: 5 }, (_, i) => ({
        topic: 'green',
        correct: i < 4,
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        topic: 'amber',
        correct: i === 0,
      })),
      { topic: 'red', correct: false },
    ];
    vi.spyOn(examsAPI, 'result').mockResolvedValue({
      id: 'colors',
      status: 'completed',
      totalQuestions: 8,
      passingScore: 7,
      correctAnswers: 5,
      incorrectAnswers: 3,
      unanswered: 0,
      percentage: 62,
      passed: false,
      questions: cases.map((item, index) => ({
        question: {
          ...exam.questions[0],
          id: `color-${index}`,
          topic: item.topic,
          difficulty: 'easy' as const,
          media: [],
        },
        selectedAnswerId: 'a',
        correctAnswerId: 'a',
        selectedAnswer: { answerIds: ['a'] },
        correctAnswer: { answerIds: ['a'] },
        explanation: '',
        correct: item.correct,
        answered: true,
      })),
    });
    vi.spyOn(learningAPI, 'listTopics').mockResolvedValue([]);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/colors/results']}>
          <Routes>
            <Route path="/exams/:id/results" element={<ExamResultsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('0 / 1')).toHaveClass('text-rose-600');
    expect(screen.getByText('1 / 2')).toHaveClass('text-amber-600');
    expect(screen.getByText('4 / 5')).toHaveClass('text-emerald-600');
    vi.restoreAllMocks();
  });

  it('offers the exams page when a retake conflicts with an active attempt', async () => {
    vi.spyOn(examsAPI, 'result').mockResolvedValue({
      id: 'old',
      status: 'completed',
      totalQuestions: 1,
      passingScore: 1,
      correctAnswers: 0,
      incorrectAnswers: 0,
      unanswered: 1,
      percentage: 0,
      passed: false,
      questions: [
        {
          question: { ...exam.questions[0], difficulty: 'easy', media: [] },
          selectedAnswerId: '',
          correctAnswerId: 'a',
          selectedAnswer: {},
          correctAnswer: { answerIds: ['a'] },
          explanation: '',
          correct: false,
          answered: false,
        },
      ],
    });
    vi.spyOn(learningAPI, 'listTopics').mockResolvedValue([]);
    vi.spyOn(examsAPI, 'start').mockRejectedValue(
      new APIError('active attempt', 409),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/exams/old/results']}>
          <Routes>
            <Route path="/exams/:id/results" element={<ExamResultsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Retake exam' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('already have an exam in progress');
    expect(
      within(alert).getByRole('link', { name: 'Open exams' }),
    ).toHaveAttribute('href', '/exams');
    vi.restoreAllMocks();
  });
});

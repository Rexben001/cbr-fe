import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExamIntroPage, ExamPage } from './exam-pages';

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

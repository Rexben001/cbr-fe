import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HighlightableLesson, HighlightsPage } from './lesson-highlights';

describe('HighlightableLesson', () => {
  it('restores a matching private highlight and restricts ordinary copying', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          highlights: [
            {
              id: 'h1',
              lessonId: 'l1',
              lessonTitle: 'Lesson',
              selectedText: 'priority rule',
              prefixText: 'Important ',
              suffixText: ' applies.',
              startOffset: 10,
              endOffset: 23,
              color: 'yellow',
              lessonVersion: 1,
              currentLessonVersion: 1,
              updatedAt: '2026-11-12T00:00:00Z',
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <HighlightableLesson lessonId="l1">
          <p>Important priority rule applies.</p>
        </HighlightableLesson>
      </QueryClientProvider>,
    );
    const marked = await screen.findByText('priority rule');
    expect(marked.tagName).toBe('MARK');
    fireEvent.copy(marked);
    expect(
      await screen.findByText(/lesson copying is restricted/i),
    ).toBeInTheDocument();
  });
  it('reapplies a saved highlight after lesson content rerenders', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          highlights: [
            {
              id: 'h1',
              lessonId: 'l1',
              lessonTitle: 'Lesson',
              selectedText: 'priority rule',
              prefixText: 'Important ',
              suffixText: ' applies.',
              startOffset: 10,
              endOffset: 23,
              color: 'yellow',
              lessonVersion: 1,
              currentLessonVersion: 1,
              updatedAt: '2026-11-12T00:00:00Z',
            },
          ],
        }),
        { status: 200 },
      ),
    );
    function Lesson() {
      const [updated, setUpdated] = useState(false);
      return (
        <>
          <button onClick={() => setUpdated(true)}>Load interaction</button>
          <HighlightableLesson lessonId="l1">
            <p>Important priority rule applies.{updated ? ' Updated.' : ''}</p>
          </HighlightableLesson>
        </>
      );
    }
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Lesson />
      </QueryClientProvider>,
    );
    expect((await screen.findByText('priority rule')).tagName).toBe('MARK');
    fireEvent.click(screen.getByRole('button', { name: 'Load interaction' }));
    await waitFor(() =>
      expect(screen.getByText('priority rule').tagName).toBe('MARK'),
    );
  });
  it('restores one saved highlight across multiple paragraphs', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          highlights: [
            {
              id: 'h2',
              lessonId: 'l1',
              lessonTitle: 'Lesson',
              selectedText: 'alphabeta',
              prefixText: 'Lead ',
              suffixText: ' tail',
              startOffset: 5,
              endOffset: 14,
              color: 'green',
              lessonVersion: 1,
              currentLessonVersion: 1,
              updatedAt: '2026-11-24T00:00:00Z',
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={client}>
        <HighlightableLesson lessonId="l1">
          <p>Lead alpha</p>
          <p>beta tail</p>
        </HighlightableLesson>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(
        container.querySelectorAll('mark[data-lesson-highlight="h2"]'),
      ).toHaveLength(2),
    );
    expect(
      [...container.querySelectorAll('mark[data-lesson-highlight="h2"]')]
        .map((mark) => mark.textContent)
        .join(''),
    ).toBe('alphabeta');
  });
  it('adds a private note to a saved highlight from My Highlights', async () => {
    const item = {
      id: 'h1',
      lessonId: 'l1',
      lessonTitle: 'Priority lesson',
      selectedText: 'priority rule',
      prefixText: 'Important ',
      suffixText: ' applies.',
      startOffset: 10,
      endOffset: 23,
      color: 'yellow',
      note: '',
      lessonVersion: 1,
      currentLessonVersion: 1,
      updatedAt: '2026-11-30T00:00:00Z',
    };
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_input, init) => {
        if (init?.method === 'PUT') {
          const body = JSON.parse(String(init.body)) as { note: string };
          return new Response(JSON.stringify({ ...item, note: body.note }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ highlights: [item] }), {
          status: 200,
        });
      });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <HighlightsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('priority rule', { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText('Priority lesson').closest('article')).toHaveClass(
      'highlight-card-yellow',
    );
    fireEvent.click(screen.getByRole('button', { name: /add note/i }));
    fireEvent.change(screen.getByLabelText(/private note/i), {
      target: { value: 'Remember the exception for trams.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save note/i }));
    await waitFor(() =>
      expect(screen.queryByLabelText(/private note/i)).not.toBeInTheDocument(),
    );
    expect(
      screen.getByText('Remember the exception for trams.'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/highlights/h1'),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ note: 'Remember the exception for trams.' }),
      }),
    );
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LearningSearch } from './learner-search';

describe('LearningSearch', () => {
  it('debounces learner search, highlights matches, and links directly to lessons', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/v1/topics'))
          return new Response(
            JSON.stringify({
              topics: [
                {
                  id: 'm01',
                  slug: 'm01',
                  title: 'Priority',
                  description: '',
                  displayOrder: 0,
                },
              ],
            }),
            { status: 200 },
          );
        if (url.includes('/traffic-signs/official-manifest.json'))
          return new Response(JSON.stringify([]), { status: 200 });
        return new Response(
          JSON.stringify({
            results: [
              {
                type: 'lesson',
                id: 'l03',
                topicId: 'm01',
                title: 'Understanding priority signs',
                description: 'Learn priority rules',
              },
            ],
          }),
          { status: 200 },
        );
      });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/search?q=priority']}>
          <LearningSearch />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText(/search all learning content/i)).toHaveValue(
      'priority',
    );
    expect(
      await screen.findByRole('link', {
        name: /understanding priority signs/i,
      }),
    ).toHaveAttribute('href', '/lessons/l03');
    expect(
      screen.getAllByText(/priority/i).some((item) => item.tagName === 'MARK'),
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('q=priority'),
      expect.anything(),
    );
    fireEvent.keyDown(screen.getByLabelText(/search all learning content/i), {
      key: 'ArrowDown',
    });
    expect(
      screen.getByRole('link', { name: /understanding priority signs/i }),
    ).toHaveFocus();
  });

  it('searches traffic signs and Dutch or English vocabulary', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/topics'))
        return new Response(JSON.stringify({ topics: [] }), { status: 200 });
      if (url.includes('/traffic-signs/official-manifest.json'))
        return new Response(
          JSON.stringify([
            { code: 'A1', series: 'A', file: 'A/A1.svg' },
            { code: 'B7', series: 'B', file: 'B/B7.svg' },
          ]),
          { status: 200 },
        );
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LearningSearch />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText(/search all learning content/i), {
      target: { value: 'A1' },
    });
    expect(
      await screen.findByRole('link', { name: /traffic sign a1/i }),
    ).toHaveAttribute('href', '/traffic-signs?card=a1');
    fireEvent.change(screen.getByLabelText(/search all learning content/i), {
      target: { value: 'stop sign' },
    });
    expect(
      await screen.findByRole('link', { name: /traffic sign b7/i }),
    ).toHaveAttribute('href', '/traffic-signs?card=b7');
    fireEvent.change(screen.getByLabelText(/filter by content type/i), {
      target: { value: 'dashboard' },
    });
    fireEvent.change(screen.getByLabelText(/search all learning content/i), {
      target: { value: 'high beam' },
    });
    expect(
      await screen.findByRole('link', { name: /high beam/i }),
    ).toHaveAttribute('href', '/dashboard-symbols?card=high-beam');
    fireEvent.change(screen.getByLabelText(/filter by content type/i), {
      target: { value: 'vocabulary' },
    });
    fireEvent.change(screen.getByLabelText(/search all learning content/i), {
      target: { value: 'Uitgezonderd' },
    });
    const vocabularyResults = await screen.findAllByRole('link', {
      name: /uitgezonderd.*except/i,
    });
    expect(
      vocabularyResults.find(
        (item) => item.getAttribute('href') === '/vocabulary?term=uitgezonderd',
      ),
    ).toBeDefined();
    view.unmount();
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearningRoadmap, roadmapModeKey } from './learning-roadmap';

vi.mock('./adventure-roadmap', () => ({
  AdventureRoadmap: () => <div>Three-topic adventure prototype</div>,
}));

const json = (value: unknown) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LearningRoadmap />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('learning roadmap modes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ({}) as never,
    );
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me'))
        return json({
          id: 'u1',
          email: 'learner@example.test',
          displayName: 'Learner',
          preferredLanguage: 'en',
          role: 'learner',
          emailVerified: true,
        });
      if (url.endsWith('/learning-path'))
        return json({
          lessons: [
            {
              id: 'l1',
              topicId: 't1',
              title: 'Lesson one',
              displayOrder: 1,
              completed: false,
              unlocked: true,
            },
            {
              id: 'l2',
              topicId: 't2',
              title: 'Lesson two',
              displayOrder: 1,
              completed: false,
              unlocked: false,
            },
            {
              id: 'l3',
              topicId: 't3',
              title: 'Lesson three',
              displayOrder: 1,
              completed: false,
              unlocked: false,
            },
          ],
        });
      if (url.endsWith('/topics'))
        return json({
          topics: [
            {
              id: 't1',
              slug: 'one',
              title: 'Priority',
              description: 'Learn priority.',
              displayOrder: 1,
            },
            {
              id: 't2',
              slug: 'two',
              title: 'Signs',
              description: 'Learn signs.',
              displayOrder: 2,
            },
            {
              id: 't3',
              slug: 'three',
              title: 'Speed',
              description: 'Learn speed.',
              displayOrder: 3,
            },
          ],
        });
      const match = url.match(/\/topics\/(t\d)\/lessons/);
      if (match)
        return json({
          lessons: [
            {
              id: `l${match[1].slice(1)}`,
              topicId: match[1],
              slug: 'lesson',
              title: `Lesson ${match[1].slice(1)}`,
              content: '',
              displayOrder: 1,
              document: { version: 1, blocks: [] },
            },
          ],
        });
      return json({});
    });
  });
  it('defaults to Classic and switches to the lazy Adventure view without refetching progress', async () => {
    mount();
    const classic = await screen.findByRole('button', { name: /classic/i });
    expect(classic).toHaveAttribute('aria-pressed', 'true');
    const callsBefore = vi.mocked(fetch).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /adventure/i }));
    expect(
      await screen.findByText('Three-topic adventure prototype'),
    ).toBeInTheDocument();
    expect(localStorage.getItem(roadmapModeKey('u1'))).toBe('adventure');
    expect(vi.mocked(fetch).mock.calls.length).toBe(callsBefore);
  });
  it('restores the saved mode for the signed-in learner', async () => {
    localStorage.setItem(roadmapModeKey('u1'), 'adventure');
    mount();
    expect(
      await screen.findByText('Three-topic adventure prototype'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adventure/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
  it('falls back to Classic when WebGL is unavailable', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    localStorage.setItem(roadmapModeKey('u1'), 'adventure');
    mount();
    expect(
      await screen.findByRole('button', { name: /classic/i }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /adventure/i })).toBeDisabled();
    expect(
      screen.getByText(/classic mode provides the complete learning route/i),
    ).toBeInTheDocument();
  });
});

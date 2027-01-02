import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authAPI } from './api/auth';
import { featureAPI } from './api/features';
import { Shell } from './components';

function CurrentLocation() {
  const location = useLocation();
  return (
    <span data-testid="location">
      {location.pathname}
      {location.search}
    </span>
  );
}

describe('learner shell', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not render the header for a logged-out visitor', async () => {
    vi.spyOn(authAPI, 'me').mockRejectedValue(new Error('not authenticated'));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/login']}>
          <Shell>
            <h1>Log in</h1>
          </Shell>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(authAPI.me).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Main navigation' }),
    ).not.toBeInTheDocument();
  });

  it('shows persistent quick navigation to learners', async () => {
    vi.spyOn(authAPI, 'me').mockResolvedValue({
      id: 'learner-1',
      email: 'learner@example.com',
      displayName: 'Learner',
      preferredLanguage: 'en',
      role: 'learner',
      emailVerified: true,
    });
    vi.spyOn(featureAPI, 'list').mockResolvedValue({
      learning_roadmap: true,
      learner_dashboard: true,
      practice_hub: true,
      traffic_signs: true,
      dashboard_symbols: true,
      mock_exams: true,
      scenarios: true,
      global_search: true,
      saved_items: true,
      topic_checkpoints: true,
      embedded_lesson_quizzes: true,
      driving_school_finder: true,
      account_settings: true,
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/search']}>
          <Shell>
            <h1>Search</h1>
            <CurrentLocation />
          </Shell>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const navigation = await screen.findByRole('navigation', {
      name: 'Quick navigation',
    });
    expect(
      within(navigation).getByRole('link', { name: 'Home' }),
    ).toHaveAttribute('href', '/');
    expect(
      within(navigation).getByRole('link', { name: 'Search' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).getByRole('link', { name: 'Signs' }),
    ).toHaveAttribute('href', '/traffic-signs');
    const headerSearch = within(screen.getByRole('banner')).getByRole('search');
    expect(
      within(headerSearch.parentElement!).getByRole('button', {
        name: /learner/i,
      }),
    ).toBeInTheDocument();
    fireEvent.change(within(headerSearch).getByRole('textbox'), {
      target: { value: 'priority signs' },
    });
    fireEvent.submit(headerSearch);
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/search?q=priority%20signs',
    );
  });
});

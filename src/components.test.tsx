import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authAPI } from './api/auth';
import { Shell } from './components';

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
          <Shell><h1>Log in</h1></Shell>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(authAPI.me).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequireLogin } from './App';

function Login() {
  const location = useLocation();
  return <div>Login: {location.state?.from}</div>;
}

function renderRoute() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/lessons/example?view=1']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<RequireLogin />}><Route path="/lessons/:id" element={<div>Lesson content</div>} /></Route>
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

describe('protected routes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('redirects signed-out users and remembers their destination', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));
    renderRoute();
    expect(await screen.findByText('Login: /lessons/example?view=1')).toBeInTheDocument();
    expect(screen.queryByText('Lesson content')).not.toBeInTheDocument();
  });

  it('shows protected content to authenticated users', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: 'user' }), { status: 200 }));
    renderRoute();
    expect(await screen.findByText('Lesson content')).toBeInTheDocument();
  });

  it('shows an error when the session check fails for another reason', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }));
    renderRoute();
    expect(await screen.findByRole('alert')).toHaveTextContent(/session could not be checked/i);
  });
});

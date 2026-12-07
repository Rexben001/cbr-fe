import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminQuestionBankPage } from './admin-question-bank';
import { adminAPI } from './api/admin';
import { authAPI } from './api/auth';

describe('AdminQuestionBankPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows quality metrics and import controls', async () => {
    vi.spyOn(authAPI, 'me').mockResolvedValue({
      id: 'admin',
      email: 'admin@example.test',
      displayName: 'Admin',
      preferredLanguage: 'en',
      role: 'admin',
      emailVerified: true,
    });
    vi.spyOn(adminAPI, 'questionBankDashboard').mockResolvedValue({
      total: 80,
      publishedExamQuestions: 16,
      missingTranslations: 3,
      missingAssets: 2,
      validationErrors: 5,
      byStatus: [{ key: 'draft', count: 64 }],
      byType: [{ key: 'hotspot', count: 8 }],
      byDifficulty: [{ key: 'medium', count: 30 }],
      byTopic: [],
      byLesson: [],
      topicsNeedingMoreQuestions: [{ key: 'm01', label: 'Priority', count: 4 }],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AdminQuestionBankPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('Question bank quality'),
    ).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('Select JSON')).toBeInTheDocument();
    expect(screen.getByText('Seven-type example')).toBeInTheDocument();
    expect(screen.getByText('Priority')).toBeInTheDocument();
  });
});

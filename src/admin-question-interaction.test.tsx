import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminAPI, type AdminQuestion } from './api/admin';
import { AdminQuestionInteractionEditor } from './admin-question-interaction';

const baseQuestion = (): AdminQuestion => ({
  id: 'interactive-question',
  topicId: 'priority',
  text: 'Select the crossing.',
  textEn: 'Select the crossing.',
  difficulty: 'medium',
  type: 'hotspot',
  options: [],
  correctAnswerId: '',
  correctAnswerIds: [],
  interaction: {
    regions: [
      {
        id: 'crossing',
        label: 'Crossing',
        shape: 'rectangle',
        x: 0.2,
        y: 0.2,
        width: 0.3,
        height: 0.2,
      },
    ],
  },
  correctAnswer: { regionId: 'crossing' },
  explanationNl: 'This is the crossing.',
  explanationEn: '',
  learningObjective: '',
  sourceUrl: '',
  legalArticle: '',
  lastVerifiedAt: '',
  variantGroup: '',
  examEligible: false,
  status: 'draft',
  version: 1,
  sourceReference: '',
  flaggedForReview: false,
});

function EditorHarness({
  initial = baseQuestion(),
}: {
  initial?: AdminQuestion;
}) {
  const [question, setQuestion] = useState(initial);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <AdminQuestionInteractionEditor
        question={question}
        onChange={setQuestion}
      />
    </QueryClientProvider>
  );
}

afterEach(() => vi.restoreAllMocks());

describe('AdminQuestionInteractionEditor', () => {
  it('draws, moves, resizes and undoes regions without coordinate JSON', async () => {
    vi.spyOn(adminAPI, 'scenarios').mockResolvedValue({ scenarios: [] });
    vi.spyOn(adminAPI, 'contentMedia').mockResolvedValue({
      media: [
        {
          id: 'scene',
          kind: 'image',
          url: '/scene.jpg',
          originalFilename: 'scene.jpg',
          mimeType: 'image/jpeg',
          fileSize: 1024,
          altText: 'Intersection scene',
          caption: '',
          transcript: '',
          language: 'nl',
          sourceReference: '',
          status: 'available',
          createdAt: '2026-12-04T00:00:00Z',
          updatedAt: '2026-12-04T00:00:00Z',
        },
      ],
    });
    render(<EditorHarness />);
    expect(
      await screen.findByAltText('Intersection scene'),
    ).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Move Crossing' }), {
      key: 'ArrowRight',
    });
    fireEvent.click(
      screen.getByRole('button', { name: /make crossing larger/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Polygon' }));
    expect(screen.getAllByLabelText(/^Label for /)).toHaveLength(2);
    expect(
      screen.getAllByRole('button', { name: /point [123]$/i }),
    ).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /undo region edit/i }));
    expect(screen.getAllByLabelText(/^Label for /)).toHaveLength(1);
  });

  it('configures numeric value, tolerance and unit', () => {
    const question: AdminQuestion = {
      ...baseQuestion(),
      type: 'numeric_input',
      interaction: { unit: 'km/h' },
      correctAnswer: { numericValue: 50, tolerance: 1 },
    };
    render(<EditorHarness initial={question} />);
    fireEvent.change(screen.getByLabelText(/correct value/i), {
      target: { value: '80' },
    });
    expect(screen.getByLabelText(/correct value/i)).toHaveValue(80);
    fireEvent.change(screen.getByLabelText(/accepted tolerance/i), {
      target: { value: '2' },
    });
    expect(screen.getByLabelText(/accepted tolerance/i)).toHaveValue(2);
  });
});

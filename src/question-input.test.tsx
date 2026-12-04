import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { learningAPI } from './api/learning';
import type { CorrectQuestionAnswer, QuestionAnswer } from './api/types';
import { QuestionInput, type InteractiveQuestion } from './question-input';

const renderInput = (
  question: InteractiveQuestion,
  onChange = vi.fn<(answer: QuestionAnswer) => void>(),
  value: QuestionAnswer = {},
  review: {
    reveal?: boolean;
    correctAnswer?: CorrectQuestionAnswer;
    disabled?: boolean;
  } = {},
) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    onChange,
    ...render(
      <QueryClientProvider client={client}>
        <QuestionInput
          question={question}
          value={value}
          onChange={onChange}
          {...review}
        />
      </QueryClientProvider>,
    ),
  };
};

describe('QuestionInput', () => {
  it('supports single, multiple and boolean choices', () => {
    const single = renderInput({
      id: 'single',
      type: 'single_choice',
      options: [{ id: 'a', text: 'Answer A' }],
    });
    fireEvent.click(screen.getByRole('button', { name: /answer a/i }));
    expect(single.onChange).toHaveBeenLastCalledWith({ answerIds: ['a'] });
    single.unmount();

    const multiple = renderInput(
      {
        id: 'multiple',
        type: 'multiple_choice',
        options: [{ id: 'b', text: 'Answer B' }],
      },
      undefined,
      { answerIds: ['a'] },
    );
    fireEvent.click(screen.getByRole('button', { name: /answer b/i }));
    expect(multiple.onChange).toHaveBeenLastCalledWith({
      answerIds: ['a', 'b'],
    });
    multiple.unmount();

    const boolean = renderInput({
      id: 'boolean',
      type: 'boolean',
      options: [
        { id: 'yes', text: 'Yes' },
        { id: 'no', text: 'No' },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /yes/i }));
    expect(boolean.onChange).toHaveBeenLastCalledWith({ answerIds: ['yes'] });
  });

  it('provides an on-screen numeric keypad', () => {
    const view = renderInput({
      id: 'numeric',
      type: 'numeric_input',
      options: [],
      interaction: { unit: 'km/h' },
    });
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(view.onChange).toHaveBeenLastCalledWith({ numericValue: 5 });
    expect(screen.getByText('km/h')).toBeInTheDocument();
  });

  it('stores hotspot clicks as normalized coordinates', async () => {
    vi.spyOn(learningAPI, 'contentMedia').mockResolvedValueOnce([
      {
        id: 'media-1',
        kind: 'image',
        url: '/question.jpg',
        altText: 'Traffic scene',
        caption: '',
        transcript: '',
        sourceReference: '',
      },
    ]);
    const view = renderInput({
      id: 'hotspot',
      type: 'hotspot',
      options: [],
      interaction: {
        regions: [
          {
            id: 'target',
            shape: 'rectangle',
            x: 0.2,
            y: 0.2,
            width: 0.3,
            height: 0.3,
          },
        ],
      },
    });
    const image = await screen.findByAltText('Traffic scene');
    const stage = image.parentElement;
    expect(stage).not.toBeNull();
    vi.spyOn(stage!, 'getBoundingClientRect').mockReturnValue({
      x: 10,
      y: 20,
      left: 10,
      top: 20,
      right: 210,
      bottom: 120,
      width: 200,
      height: 100,
      toJSON: () => ({}),
    });
    const pointer = new Event('pointerup', { bubbles: true });
    Object.defineProperties(pointer, {
      clientX: { value: 110 },
      clientY: { value: 70 },
    });
    fireEvent(stage!, pointer);
    await waitFor(() =>
      expect(view.onChange).toHaveBeenLastCalledWith({
        point: { x: 0.5, y: 0.5 },
      }),
    );
    fireEvent.keyDown(stage!, { key: 'ArrowRight' });
    expect(view.onChange).toHaveBeenLastCalledWith({
      point: { x: 0.51, y: 0.5 },
    });
  });

  it('supports tap alternatives for drag questions without duplicate placements', async () => {
    vi.spyOn(learningAPI, 'contentMedia').mockResolvedValue([
      {
        id: 'media-2',
        kind: 'image',
        url: '/road.jpg',
        altText: 'Road scene',
        caption: '',
        transcript: '',
        sourceReference: '',
      },
    ]);
    const zones = [
      {
        id: 'left',
        label: 'Left',
        shape: 'rectangle' as const,
        x: 0.1,
        y: 0.1,
        width: 0.3,
        height: 0.3,
      },
      {
        id: 'right',
        label: 'Right',
        shape: 'rectangle' as const,
        x: 0.6,
        y: 0.1,
        width: 0.3,
        height: 0.3,
      },
    ];
    const single = renderInput({
      id: 'drag-one',
      type: 'drag_single',
      options: [],
      interaction: { zones },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: /place answer in right/i }),
    );
    expect(single.onChange).toHaveBeenLastCalledWith({ zoneId: 'right' });
    single.unmount();

    const reviewed = renderInput(
      {
        id: 'drag-review',
        type: 'drag_single',
        options: [],
        interaction: { zones },
      },
      undefined,
      { zoneId: 'left' },
      { reveal: true, disabled: true, correctAnswer: { zoneId: 'right' } },
    );
    expect(await screen.findByText(/correct: checkmark/i)).toBeInTheDocument();
    reviewed.unmount();

    const ordered = renderInput(
      {
        id: 'drag-order',
        type: 'drag_order',
        options: [],
        interaction: {
          zones,
          markers: [
            { id: 'one', label: '1' },
            { id: 'two', label: '2' },
          ],
        },
      },
      undefined,
      { placements: [{ markerId: 'one', zoneId: 'left' }] },
    );
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(
      await screen.findByRole('button', { name: /place answer in left/i }),
    );
    expect(ordered.onChange).toHaveBeenLastCalledWith({
      placements: [{ markerId: 'two', zoneId: 'left' }],
    });
  });
});

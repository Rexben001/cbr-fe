import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdventureRoadmap } from './adventure-roadmap';
import type { RoadmapStop } from './learning-roadmap';

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="three-scene" />,
  useFrame: vi.fn(),
  useThree: () => ({ camera: {}, gl: {} }),
}));

const stops: RoadmapStop[] = Array.from({ length: 5 }, (_, index) => ({
  topic: { id: `t${index + 1}`, slug: `t${index + 1}`, title: `Topic ${index + 1}`, description: '', displayOrder: index },
  lessons: [{ id: `l${index + 1}`, topicId: `t${index + 1}`, slug: `l${index + 1}`, title: `Lesson ${index + 1}`, content: '', displayOrder: 0, document: { version: 1, blocks: [] } }],
  done: index === 0 ? 1 : 0,
  status: index === 0 ? 'current' : 'available',
  lessonStates: {},
  checkpointPending: false,
}));

describe('Adventure roadmap navigation', () => {
  it('shows the full journey and pages through three-topic exploration areas', () => {
    render(<MemoryRouter><AdventureRoadmap stops={stops} selectedTopicID="t1" currentTopicID="t1" onSelect={vi.fn()} /></MemoryRouter>);
    expect(screen.getByRole('navigation', { name: 'Full learning journey' })).toHaveTextContent('Topic 5');
    expect(screen.getByRole('link', { name: /Final exam/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Explore 3D' }));
    expect(screen.getByText('Topics 1–3 of 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next area/i }));
    expect(screen.getByText('Topics 4–5 of 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Return to my car/i }));
    expect(screen.getByText('Topics 1–3 of 5')).toBeInTheDocument();
  });
});

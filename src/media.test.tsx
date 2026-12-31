import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { LearnerMedia, MediaPreview } from './media';
import { LanguageProvider } from './i18n';

describe('MediaPreview', () => {
  it('uses the learner language for image descriptions and captions', async () => {
    const client = new QueryClient();
    client.setQueryData(['me'], { preferredLanguage: 'nl' });
    render(
      <QueryClientProvider client={client}>
        <LanguageProvider>
          <MediaPreview
            asset={{
              id: 'localized',
              kind: 'image',
              url: '/localized.png',
              altText: 'fallback',
              caption: 'fallback caption',
              altTextNl: 'Nederlandse beschrijving',
              altTextEn: 'English description',
              captionNl: 'Nederlands bijschrift',
              captionEn: 'English caption',
              transcript: '',
              sourceReference: '',
            }}
          />
        </LanguageProvider>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByRole('img', { name: 'Nederlandse beschrijving' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Nederlands bijschrift')).toBeInTheDocument();
    act(() => client.setQueryData(['me'], { preferredLanguage: 'en' }));
    expect(
      await screen.findByRole('img', { name: 'English description' }),
    ).toBeInTheDocument();
    expect(screen.getByText('English caption')).toBeInTheDocument();
  });
  it('renders accessible images with attribution', () => {
    render(
      <MediaPreview
        asset={{
          id: 'sign',
          kind: 'image',
          url: 'https://example.com/sign.png',
          altText: 'Priority road sign',
          caption: 'Study this sign',
          transcript: '',
          sourceReference: 'Original RijFiks illustration',
        }}
      />,
    );
    expect(
      screen.getByRole('img', { name: 'Priority road sign' }),
    ).toHaveAttribute('src', 'https://example.com/sign.png');
    expect(screen.getByText('Study this sign')).toBeInTheDocument();
    expect(
      screen.getByText(/Original RijFiks illustration/),
    ).toBeInTheDocument();
  });

  it('renders videos with controls', () => {
    const { container } = render(
      <MediaPreview
        asset={{
          id: 'clip',
          kind: 'video',
          url: 'https://example.com/clip.mp4',
          altText: 'Vehicle approaching',
          caption: '',
          transcript: '',
          sourceReference: '',
        }}
      />,
    );
    expect(container.querySelector('video')).toHaveAttribute('controls');
  });

  it('shows an accessible error when an image fails to load', () => {
    render(
      <MediaPreview
        asset={{
          id: 'missing',
          kind: 'image',
          url: '/missing.png',
          altText: 'Junction',
          caption: '',
          transcript: '',
          sourceReference: '',
        }}
      />,
    );
    fireEvent.error(screen.getByRole('img', { name: 'Junction' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This media could not be loaded.',
    );
  });

  it('disables replay after a restricted video ends and retains that state', () => {
    sessionStorage.clear();
    const asset = {
      id: 'clip',
      kind: 'video' as const,
      url: '/clip.mp4',
      altText: 'Traffic animation',
      caption: '',
      transcript: '',
      sourceReference: '',
    };
    const view = render(<MediaPreview asset={asset} replayKey="exam-1:clip" />);
    fireEvent.ended(view.container.querySelector('video')!);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    view.unmount();
    render(<MediaPreview asset={asset} replayKey="exam-1:clip" />);
    expect(
      screen.getByText('Replay is unavailable for this exam.'),
    ).toBeInTheDocument();
  });

  it('falls back to direct media access when a scenario stores an asset id', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/content-media/')) {
          return new Response(JSON.stringify({ media: [] }), { status: 200 });
        }
        if (url.includes('/media/media_123/access')) {
          return new Response(
            JSON.stringify({
              media: {
                id: 'media_123',
                kind: 'video',
                url: 'https://example.com/demo.mp4',
                altText: 'Video demo',
                caption: '',
                transcript: '',
                sourceReference: '',
                status: 'available',
              },
              expiresAt: '2099-01-01T00:00:00Z',
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <LearnerMedia type="scenario" contentId="media_123" />
      </QueryClientProvider>,
    );

    expect(await screen.findByLabelText(/video demo/i)).toBeInTheDocument();
    fetchMock.mockRestore();
  });
});

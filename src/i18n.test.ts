import { describe, expect, it } from 'vitest';
import { translate } from './i18n';

describe('interface translations', () => {
  it('translates navigation and interpolates Dutch values', () => {
    expect(translate('nl', 'nav.practice')).toBe('Oefenen');
    expect(
      translate('nl', 'common.questionProgress', { current: 2, total: 5 }),
    ).toBe('Vraag 2 van 5');
  });

  it('falls back to English and exposes an unknown key safely', () => {
    expect(translate('nl', 'language.dutch')).toBe('Nederlands');
    expect(translate('en', 'missing.key')).toBe('missing.key');
  });
});

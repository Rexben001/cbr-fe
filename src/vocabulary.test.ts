import { describe, expect, it } from 'vitest';
import { filterVocabulary } from './vocabulary';

const sample = [
  { id: 'voorrang', nl: 'Voorrang', en: 'Priority', category: 'rules', noteEn: 'Who goes first.' },
  { id: 'fietspad', nl: 'Fietspad', en: 'Cycle path', category: 'roads', noteEn: 'A designated path.' },
];

describe('Dutch traffic vocabulary', () => {
  it('searches both Dutch and English text', () => {
    expect(filterVocabulary(sample, 'voorrang', '')).toHaveLength(1);
    expect(filterVocabulary(sample, 'cycle', '')[0]?.id).toBe('fietspad');
  });

  it('combines category filtering with search', () => {
    expect(filterVocabulary(sample, 'path', 'rules')).toHaveLength(0);
    expect(filterVocabulary(sample, '', 'roads')[0]?.id).toBe('fietspad');
  });
});

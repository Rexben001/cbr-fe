import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Languages,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import vocabularySource from '../../rijfiks-dutch-traffic-vocabulary.json';
import { authAPI } from './api/auth';
import {
  flashcardsAPI,
  type FlashcardProgress,
  type FlashcardProgressUpdate,
} from './api/flashcards';
import { ErrorState, Loading } from './components';
import { useTranslation } from './i18n';

type VocabularyEntry = {
  id: string;
  nl: string;
  en: string;
  category: string;
  noteEn?: string;
  exampleNl?: string;
  exampleEn?: string;
};
type VocabularyCategory = { id: string; nameNl: string; nameEn: string };
type Mode = 'browse' | 'flashcards' | 'quiz';
const entries = vocabularySource.entries as VocabularyEntry[];
const categories = vocabularySource.categories as VocabularyCategory[];

export function filterVocabulary(
  items: VocabularyEntry[],
  search: string,
  category: string,
) {
  const query = search.trim().toLocaleLowerCase();
  return items.filter(
    (entry) =>
      (!category || entry.category === category) &&
      (!query ||
        `${entry.nl} ${entry.en} ${entry.noteEn ?? ''} ${entry.exampleNl ?? ''} ${entry.exampleEn ?? ''}`
          .toLocaleLowerCase()
          .includes(query)),
  );
}

export function VocabularyPage() {
  const { t, locale } = useTranslation();
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const requestedTerm = searchParams.get('term');
  const [mode, setMode] = useState<Mode>('browse');
  const [search, setSearch] = useState(
    () => entries.find((entry) => entry.id === requestedTerm)?.nl ?? '',
  );
  const [category, setCategory] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [visible, setVisible] = useState(40);
  const [active, setActive] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [quiz, setQuiz] = useState<VocabularyEntry[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [correct, setCorrect] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const progressQuery = useQuery({
    queryKey: ['flashcard-progress', 'vocabulary'],
    queryFn: () => flashcardsAPI.progress('vocabulary'),
    enabled: Boolean(me.data),
    retry: false,
  });
  const progress = useMemo(
    () =>
      new Map((progressQuery.data ?? []).map((item) => [item.assetId, item])),
    [progressQuery.data],
  );
  const update = useMutation({
    mutationFn: ({
      id,
      value,
    }: {
      id: string;
      value: FlashcardProgressUpdate;
    }) => flashcardsAPI.update('vocabulary', id, value),
    onSuccess: (item) =>
      client.setQueryData<FlashcardProgress[]>(
        ['flashcard-progress', 'vocabulary'],
        (current) => [
          ...(current ?? []).filter((value) => value.assetId !== item.assetId),
          item,
        ],
      ),
  });
  const filtered = useMemo(
    () =>
      filterVocabulary(entries, search, category).filter(
        (entry) => !savedOnly || progress.get(entry.id)?.bookmarked,
      ),
    [search, category, savedOnly, progress],
  );
  useEffect(() => {
    setVisible(40);
    setActive(0);
    setFlipped(false);
  }, [search, category, savedOnly]);
  const current = filtered[active];
  const categoryName = (id: string) => {
    const item = categories.find((value) => value.id === id);
    return (locale === 'nl' ? item?.nameNl : item?.nameEn) ?? id;
  };
  const mark = (entry: VocabularyEntry, value: FlashcardProgressUpdate) =>
    update.mutate({ id: entry.id, value });
  const startQuiz = () => {
    const pool = filtered.length >= 5 ? filtered : entries;
    setQuiz([...pool].sort(() => Math.random() - 0.5).slice(0, 5));
    setQuizIndex(0);
    setAnswer('');
    setCorrect(0);
    setQuizFinished(false);
    setMode('quiz');
  };
  const submitQuizAnswer = (selectedID: string) => {
    const item = quiz[quizIndex];
    if (!item || answer) return;
    setAnswer(selectedID);
    const isCorrect = selectedID === item.id;
    if (isCorrect) setCorrect((value) => value + 1);
    mark(item, {
      studied: true,
      quizCorrect: isCorrect,
      status: isCorrect ? 'known' : 'needs_practice',
    });
  };
  const nextQuiz = () => {
    if (quizIndex === quiz.length - 1) setQuizFinished(true);
    else {
      setQuizIndex((value) => value + 1);
      setAnswer('');
    }
  };
  if (me.isPending || progressQuery.isPending) return <Loading />;
  if (!me.data) return <ErrorState message={t('vocabulary.login')} />;
  if (progressQuery.error)
    return <ErrorState message={t('vocabulary.loadError')} />;
  const quizItem = quiz[quizIndex];
  const quizOptions = quizItem
    ? [
        quizItem,
        ...entries
          .filter(
            (entry) =>
              entry.id !== quizItem.id && entry.category === quizItem.category,
          )
          .slice(0, 3),
      ].sort((a, b) => a.en.localeCompare(b.en))
    : [];
  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header className="study-page-header vocabulary-study-header rounded-3xl bg-ink p-6 text-white sm:p-8">
        <div>
          <p className="study-page-eyebrow font-bold text-sun">
            {t('vocabulary.eyebrow')}
          </p>
          <h1 className="mt-1 text-3xl font-bold">{t('vocabulary.title')}</h1>
        </div>
        <p className="study-page-description mt-2 max-w-3xl text-slate-200">
          {t('vocabulary.description')}
        </p>
        <details className="mobile-study-info dark-info">
          <summary>{t('vocabulary.about')}</summary>
          <p>{t('vocabulary.description')}</p>
        </details>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="inline-flex rounded-xl border bg-white p-1"
          role="tablist"
          aria-label={t('vocabulary.mode')}
        >
          {(['browse', 'flashcards', 'quiz'] as const).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={mode === value}
              className={`flashcard-deck-tab capitalize ${mode === value ? 'active' : ''}`}
              onClick={() => (value === 'quiz' ? startQuiz() : setMode(value))}
            >
              {t(`vocabulary.${value}`)}
            </button>
          ))}
        </div>
        <span className="text-sm text-slate-600">
          {t('vocabulary.studied', { count: progress.size })} ·{' '}
          {t('vocabulary.knownCount', {
            count: [...progress.values()].filter(
              (item) => item.status === 'known',
            ).length,
          })}
        </span>
      </div>
      {mode !== 'quiz' && (
        <details className="mobile-filter-disclosure">
          <summary>
            {t('vocabulary.filters')}
            {(search || category || savedOnly) && (
              <span>{t('vocabulary.active')}</span>
            )}
          </summary>
          <section className="vocabulary-filters grid min-w-0 gap-3 rounded-2xl border bg-white p-4 md:grid-cols-[minmax(0,1fr)_18rem_auto]">
            <label className="relative">
              <Search
                className="absolute left-3 top-3 text-slate-400"
                size={18}
              />
              <span className="sr-only">{t('vocabulary.search')}</span>
              <input
                className="admin-field pl-10"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('vocabulary.placeholder')}
              />
            </label>
            <label className="min-w-0">
              <span className="sr-only">{t('vocabulary.category')}</span>
              <select
                className="admin-field min-w-0"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">{t('vocabulary.allCategories')}</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nameNl} · {item.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-pressed={savedOnly}
              className={`rounded-xl border px-4 font-bold ${savedOnly ? 'border-ocean bg-sky text-ocean' : ''}`}
              onClick={() => setSavedOnly((value) => !value)}
            >
              <Bookmark size={16} className="inline" /> {t('vocabulary.saved')}
            </button>
          </section>
        </details>
      )}
      {mode === 'browse' && (
        <section>
          <p className="mb-3 text-sm text-slate-600">
            {t('vocabulary.matches', { count: filtered.length })}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.slice(0, visible).map((entry) => {
              const state = progress.get(entry.id);
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border bg-white p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold uppercase text-ocean">
                        {categoryName(entry.category)}
                      </p>
                      <h2 className="mt-1 text-xl font-bold">{entry.nl}</h2>
                      <p className="text-lg text-slate-600">{entry.en}</p>
                    </div>
                    <button
                      aria-label={`${state?.bookmarked ? 'Remove' : 'Add'} ${entry.nl} bookmark`}
                      className="rounded-lg p-2 text-ocean"
                      onClick={() =>
                        mark(entry, { bookmarked: !state?.bookmarked })
                      }
                    >
                      <Bookmark
                        fill={state?.bookmarked ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                  {entry.noteEn && (
                    <p className="mt-3 text-sm text-slate-700">
                      {entry.noteEn}
                    </p>
                  )}
                  {entry.exampleNl && (
                    <blockquote className="mt-3 border-l-4 border-sun pl-3 text-sm">
                      <strong>{entry.exampleNl}</strong>
                      {entry.exampleEn && (
                        <span className="block text-slate-500">
                          {entry.exampleEn}
                        </span>
                      )}
                    </blockquote>
                  )}
                  <div className="mt-4 flex gap-2">
                    <button
                      className={`rounded-lg border px-3 py-2 text-sm font-bold ${state?.status === 'known' ? 'bg-emerald-50 text-emerald-800' : ''}`}
                      onClick={() =>
                        mark(entry, { status: 'known', studied: true })
                      }
                    >
                      <Check size={15} className="inline" />{' '}
                      {t('vocabulary.known')}
                    </button>
                    <button
                      className={`rounded-lg border px-3 py-2 text-sm font-bold ${state?.status === 'needs_practice' ? 'bg-amber-50 text-amber-900' : ''}`}
                      onClick={() =>
                        mark(entry, { status: 'needs_practice', studied: true })
                      }
                    >
                      <RotateCcw size={15} className="inline" />{' '}
                      {t('vocabulary.needsPractice')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {!filtered.length && (
            <p className="rounded-2xl border bg-white p-8 text-center text-slate-500">
              {t('vocabulary.empty')}
            </p>
          )}
          {visible < filtered.length && (
            <button
              className="mx-auto mt-5 block rounded-xl border border-ocean px-5 py-3 font-bold text-ocean"
              onClick={() => setVisible((value) => value + 40)}
            >
              {t('vocabulary.loadMore')}
            </button>
          )}
        </section>
      )}
      {mode === 'flashcards' && current && (
        <section className="mx-auto max-w-2xl">
          <p className="mb-3 text-center text-sm font-semibold text-slate-500">
            {t('vocabulary.cardProgress', {
              current: active + 1,
              total: filtered.length,
            })}
          </p>
          <button
            className="min-h-80 w-full rounded-3xl border-2 border-ocean bg-white p-8 text-center shadow-sm"
            onClick={() => {
              setFlipped((value) => !value);
              if (!flipped) mark(current, { studied: true });
            }}
          >
            {!flipped ? (
              <>
                <Languages className="mx-auto text-ocean" size={34} />
                <p className="mt-8 text-sm font-bold uppercase text-slate-500">
                  {t('vocabulary.question')}
                </p>
                <h2 className="mt-3 text-4xl font-bold">{current.nl}</h2>
                <p className="mt-8 text-sm text-ocean">
                  {t('vocabulary.reveal')}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold uppercase text-ocean">
                  {current.nl}
                </p>
                <h2 className="mt-3 text-4xl font-bold">{current.en}</h2>
                <p className="mx-auto mt-5 max-w-lg text-slate-600">
                  {current.noteEn}
                </p>
                {current.exampleNl && (
                  <p className="mt-5 font-semibold">
                    {current.exampleNl}
                    <span className="block font-normal text-slate-500">
                      {current.exampleEn}
                    </span>
                  </p>
                )}
              </>
            )}
          </button>
          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              disabled={active === 0}
              className="rounded-xl border px-4 py-3 disabled:opacity-40"
              onClick={() => {
                setActive((value) => value - 1);
                setFlipped(false);
              }}
            >
              <ChevronLeft />
            </button>
            {flipped && (
              <div className="flex gap-2">
                <button
                  className="rounded-xl bg-amber-100 px-4 py-3 font-bold text-amber-900"
                  onClick={() => mark(current, { status: 'needs_practice' })}
                >
                  <X size={16} className="inline" />{' '}
                  {t('vocabulary.needsPractice')}
                </button>
                <button
                  className="rounded-xl bg-emerald-100 px-4 py-3 font-bold text-emerald-900"
                  onClick={() => mark(current, { status: 'known' })}
                >
                  <Check size={16} className="inline" /> {t('vocabulary.known')}
                </button>
              </div>
            )}
            <button
              disabled={active >= filtered.length - 1}
              className="rounded-xl border px-4 py-3 disabled:opacity-40"
              onClick={() => {
                setActive((value) => value + 1);
                setFlipped(false);
              }}
            >
              <ChevronRight />
            </button>
          </div>
        </section>
      )}
      {mode === 'flashcards' && !current && (
        <p className="rounded-2xl border bg-white p-8 text-center text-slate-500">
          {t('vocabulary.noCards')}
        </p>
      )}
      {mode === 'quiz' && (
        <section className="mx-auto max-w-2xl rounded-3xl border bg-white p-6 sm:p-8">
          {quizFinished ? (
            <div className="text-center">
              <Check className="mx-auto text-ocean" size={42} />
              <h2 className="mt-3 text-3xl font-bold">
                {t('vocabulary.quizComplete')}
              </h2>
              <p className="mt-2 text-lg">
                {t('vocabulary.quizScore', { correct, total: quiz.length })}
              </p>
              <button
                className="mt-6 rounded-xl bg-ocean px-5 py-3 font-bold text-white"
                onClick={startQuiz}
              >
                {t('vocabulary.tryQuiz')}
              </button>
            </div>
          ) : quizItem ? (
            <>
              <p className="text-sm font-bold text-ocean">
                QUESTION {quizIndex + 1} OF {quiz.length}
              </p>
              <h2 className="mt-4 text-3xl font-bold">
                {t('vocabulary.meaningQuestion', { term: quizItem.nl })}
              </h2>
              <div className="mt-6 grid gap-3">
                {quizOptions.map((option) => (
                  <button
                    key={option.id}
                    disabled={Boolean(answer)}
                    className={`rounded-xl border p-4 text-left font-semibold ${answer && option.id === quizItem.id ? 'border-emerald-500 bg-emerald-50' : answer === option.id ? 'border-coral bg-red-50' : 'hover:border-ocean'}`}
                    onClick={() => submitQuizAnswer(option.id)}
                  >
                    {option.en}
                  </button>
                ))}
              </div>
              {answer && (
                <div className="mt-5">
                  <p className="font-bold">
                    {answer === quizItem.id
                      ? t('vocabulary.correct')
                      : t('vocabulary.incorrect', { answer: quizItem.en })}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {quizItem.noteEn}
                  </p>
                  <button
                    className="mt-4 rounded-xl bg-ocean px-5 py-3 font-bold text-white"
                    onClick={nextQuiz}
                  >
                    {quizIndex === quiz.length - 1
                      ? t('vocabulary.results')
                      : t('common.nextQuestion')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <Loading />
          )}
        </section>
      )}
    </main>
  );
}

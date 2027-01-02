import { useMutation } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { learningAPI } from './api/learning';
import type { AnswerResult, QuestionAnswer, QuestionView } from './api/types';
import { ErrorState } from './components';
import { FeedbackMedia, LearnerMedia } from './media';
import { RichTextContent } from './rich-text';
import { useNotifications } from './notifications';
import { answerIsComplete, QuestionInput } from './question-input';
import { useTranslation } from './i18n';

interface PracticeState {
  index: number;
  answers: Record<string, QuestionAnswer>;
  results: Record<string, AnswerResult>;
  finished: boolean;
}

const initialState: PracticeState = {
  index: 0,
  answers: {},
  results: {},
  finished: false,
};

function readState(key: string): PracticeState {
  try {
    const value = sessionStorage.getItem(key);
    if (!value) return initialState;
    const parsed = JSON.parse(value) as PracticeState & {
      answers?: Record<string, QuestionAnswer | string[]>;
    };
    const answers = Object.fromEntries(
      Object.entries(parsed.answers ?? {}).map(([id, answer]) => [
        id,
        Array.isArray(answer) ? { answerIds: answer } : answer,
      ]),
    );
    return { ...initialState, ...parsed, answers };
  } catch {
    return initialState;
  }
}

export interface PracticeResult {
  correct: number;
  total: number;
  percentage: number;
  passed: boolean;
}
export function PracticeSession({
  questions,
  storageKey,
  heading,
  context,
  inline = false,
  initialQuestionID,
  lessonId,
  passingPercentage,
  onFinished,
}: {
  questions: QuestionView[];
  storageKey: string;
  heading: string;
  context: string[];
  inline?: boolean;
  initialQuestionID?: string;
  lessonId?: string;
  passingPercentage?: number;
  onFinished?: (result: PracticeResult) => void;
}) {
  const notifications = useNotifications();
  const { t, locale } = useTranslation();
  const [state, setState] = useState<PracticeState>(() => {
    const saved = readState(storageKey);
    const requestedIndex = initialQuestionID
      ? questions.findIndex((item) => item.id === initialQuestionID)
      : -1;
    return requestedIndex >= 0
      ? { ...saved, index: requestedIndex, finished: false }
      : saved;
  });
  const index = Math.min(state.index, Math.max(questions.length - 1, 0));
  const question = questions[index];
  const selected = state.answers[question?.id] ?? {};
  const result = state.results[question?.id];
  const answer = useMutation({
    mutationFn: () => learningAPI.answer(question.id, selected, lessonId),
    onSuccess: (value) =>
      setState((current) => ({
        ...current,
        results: { ...current.results, [question.id]: value },
      })),
    onError: () =>
      notifications.error(t('practice.answerError'), `answer:${question?.id}`),
  });
  const bookmark = useMutation({
    mutationFn: () => learningAPI.toggleBookmark(question.id),
    onSuccess: (value) =>
      value.bookmarked
        ? notifications.success(
            t('practice.bookmarkAdded'),
            `bookmark:${question.id}`,
          )
        : notifications.info(
            t('practice.bookmarkRemoved'),
            `bookmark:${question.id}`,
          ),
    onError: () =>
      notifications.error(
        t('practice.bookmarkError'),
        `bookmark-error:${question.id}`,
      ),
  });

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify({ ...state, index }));
  }, [index, state, storageKey]);

  if (!questions.length)
    return (
      <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        {t('practice.noQuestions')}
      </p>
    );

  const answered = Object.keys(state.results).filter((id) =>
    questions.some((item) => item.id === id),
  );
  const correct = answered.filter((id) => state.results[id]?.correct).length;
  const percentage = questions.length
    ? Math.round((correct / questions.length) * 100)
    : 0;
  const passed =
    passingPercentage === undefined || percentage >= passingPercentage;
  const retry = () => {
    sessionStorage.removeItem(storageKey);
    answer.reset();
    setState(initialState);
  };

  if (state.finished)
    return (
      <section
        className={`${inline ? 'mt-6' : ''} practice-complete ${passed ? 'practice-complete-passed' : 'practice-complete-failed'}`}
        aria-live="polite"
      >
        <div className="practice-complete-heading">
          <span className="practice-complete-icon" aria-hidden="true">
            {passed ? <CheckCircle2 /> : <RotateCcw />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="practice-complete-eyebrow">
              {t('practice.complete')}
            </p>
            <h2>{passed ? t('practice.wellDone') : t('practice.keepGoing')}</h2>
          </div>
          <strong className="practice-complete-score">{percentage}%</strong>
        </div>
        <p className="practice-complete-summary">
          {t('practice.correctCount', { correct, total: questions.length })}
        </p>
        <p className="practice-complete-message">
          {passed
            ? t('practice.passed')
            : t('practice.failed', { percentage: passingPercentage ?? 0 })}
        </p>
        <button
          type="button"
          onClick={retry}
          className="practice-complete-action"
        >
          <RotateCcw size={18} /> {t('practice.retry')}
        </button>
      </section>
    );

  return (
    <section
      aria-labelledby={`${storageKey}-heading`}
      className={inline ? 'mt-5' : ''}
    >
      <nav
        aria-label={t('practice.context')}
        className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-500"
      >
        {context.map((item, itemIndex) => (
          <span
            key={`${item}-${itemIndex}`}
            className="inline-flex items-center gap-2"
          >
            {itemIndex > 0 && <span aria-hidden="true">→</span>}
            {item}
          </span>
        ))}
      </nav>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="font-bold text-ocean">{t('practice.label')}</p>
          <h2 id={`${storageKey}-heading`} className="text-2xl font-bold">
            {heading}
          </h2>
        </div>
        <strong className="shrink-0 text-sm text-slate-600">
          {t('common.questionProgress', {
            current: index + 1,
            total: questions.length,
          })}
        </strong>
      </div>
      <div
        className="mb-5 h-2 overflow-hidden rounded-full bg-slate-200"
        aria-label={t('practice.progress', {
          percentage: Math.round(((index + 1) / questions.length) * 100),
        })}
      >
        <div
          className="h-full rounded-full bg-teal-500 transition-all"
          style={{ width: `${((index + 1) / questions.length) * 100}%` }}
        />
      </div>
      <div className="rounded-2xl border bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="text-lg font-semibold">
            <RichTextContent
              value={
                locale === 'en' && question.textEn
                  ? question.textEn
                  : question.text
              }
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label={t('practice.bookmark')}
              disabled={bookmark.isPending}
              onClick={() => bookmark.mutate()}
              className="rounded-full border p-2 text-ocean hover:bg-sky disabled:opacity-50"
            >
              <Bookmark size={17} />
            </button>
            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold uppercase text-slate-500">
              {t(`common.${question.difficulty.toLowerCase()}`)}
            </span>
          </div>
        </div>
        {!['hotspot', 'drag_single', 'drag_order'].includes(
          question.type ?? '',
        ) && <LearnerMedia type="question" contentId={question.id} />}
        <QuestionInput
          question={question}
          value={selected}
          disabled={Boolean(result)}
          reveal={Boolean(result)}
          correctAnswer={result?.correctAnswer}
          onChange={(answerValue) =>
            setState((current) => ({
              ...current,
              answers: { ...current.answers, [question.id]: answerValue },
            }))
          }
        />
        {result && (
          <div
            className={`mt-5 flex gap-3 rounded-xl p-4 ${result.correct ? 'bg-teal-50 text-teal-900' : 'bg-orange-50 text-orange-900'}`}
          >
            {result.correct ? (
              <CheckCircle2 className="shrink-0" />
            ) : (
              <XCircle className="shrink-0" />
            )}
            <div>
              <strong>
                {result.correct
                  ? t('practice.correct', { xp: result.xpEarned })
                  : t('practice.incorrect')}
              </strong>
              <RichTextContent
                value={
                  locale === 'en' && result.explanationEn
                    ? result.explanationEn
                    : result.explanation
                }
              />
              {result.feedbackMediaId && (
                <FeedbackMedia id={result.feedbackMediaId} />
              )}
            </div>
          </div>
        )}
      </div>
      {answer.error && (
        <div className="mt-4">
          <ErrorState message={t('practice.answerError')} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="rounded-xl border border-ocean px-4 py-3 font-bold text-ocean disabled:opacity-40"
          disabled={index === 0}
          onClick={() => {
            answer.reset();
            setState((current) => ({ ...current, index: index - 1 }));
          }}
        >
          {t('common.previous')}
        </button>
        {!result ? (
          <button
            type="button"
            className="rounded-xl bg-ocean px-5 py-3 font-bold text-white disabled:opacity-50"
            disabled={!answerIsComplete(question, selected) || answer.isPending}
            onClick={() => answer.mutate()}
          >
            {answer.isPending ? t('common.checking') : t('common.checkAnswer')}
          </button>
        ) : index < questions.length - 1 ? (
          <button
            type="button"
            className="rounded-xl bg-ocean px-5 py-3 font-bold text-white"
            onClick={() => {
              answer.reset();
              setState((current) => ({ ...current, index: index + 1 }));
            }}
          >
            {t('common.nextQuestion')}
          </button>
        ) : (
          <button
            type="button"
            className="rounded-xl bg-teal-700 px-5 py-3 font-bold text-white"
            onClick={() => {
              const summary = {
                correct,
                total: questions.length,
                percentage,
                passed,
              };
              setState((current) => ({ ...current, finished: true }));
              onFinished?.(summary);
              if (passingPercentage !== undefined)
                passed
                  ? notifications.success(
                      t('practice.lessonPassed'),
                      `practice-pass:${storageKey}`,
                    )
                  : notifications.warning(
                      t('practice.lessonFailed', {
                        percentage: passingPercentage,
                      }),
                      `practice-fail:${storageKey}`,
                    );
            }}
          >
            {t('common.finishPractice')}
          </button>
        )}
      </div>
    </section>
  );
}

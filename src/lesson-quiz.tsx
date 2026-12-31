import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { learningAPI } from './api/learning';
import type { EmbeddedLessonQuiz } from './api/types';
import { ErrorState, Loading } from './components';
import { MediaPreview } from './media';
import type { QuestionAnswer } from './api/types';
import { answerIsComplete, QuestionInput } from './question-input';
import { useTranslation } from './i18n';

export function EmbeddedLessonQuiz({
  lessonId,
  quizId,
}: {
  lessonId: string;
  quizId: string;
}) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['embedded-lesson-quiz', lessonId, quizId],
    queryFn: () => learningAPI.embeddedLessonQuiz(lessonId, quizId),
    retry: false,
  });
  if (query.isPending) return <Loading />;
  if (query.error || !query.data)
    return <ErrorState message={t('lessonQuiz.unavailable')} />;
  return <QuizPlayer quiz={query.data} />;
}

function QuizPlayer({ quiz }: { quiz: EmbeddedLessonQuiz }) {
  const { t, locale } = useTranslation();
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [result, setResult] =
    useState<
      Awaited<ReturnType<typeof learningAPI.submitEmbeddedLessonQuiz>>
    >();
  const submit = useMutation({
    mutationFn: () =>
      learningAPI.submitEmbeddedLessonQuiz(
        quiz.lessonId,
        quiz.id,
        quiz.questions.map((question) => ({
          questionId: question.id,
          ...(answers[question.id] ?? {}),
        })),
      ),
    onSuccess: setResult,
  });
  const retry = () => {
    setAnswers({});
    setResult(undefined);
    submit.reset();
  };
  return (
    <section
      className="my-7 rounded-2xl border-2 border-ocean/20 bg-sky/30 p-5"
      aria-label={t('lessonQuiz.label', { title: quiz.title })}
    >
      <p className="font-bold text-ocean">{t('lessonQuiz.heading')}</p>
      <h2 className="mt-1 text-2xl font-bold">{quiz.title}</h2>
      <div className="mt-5 space-y-6">
        {quiz.questions.map((question, index) => {
          const feedback = result?.feedback.find(
            (item) => item.questionId === question.id,
          );
          const normalized = {
            ...question,
            type:
              question.type === 'single_select'
                ? ('single_choice' as const)
                : question.type === 'multi_select'
                  ? ('multiple_choice' as const)
                  : question.type,
          };
          const imageInteractive = [
            'hotspot',
            'drag_single',
            'drag_order',
          ].includes(normalized.type);
          return (
            <fieldset key={question.id} disabled={Boolean(result)}>
              <legend className="font-semibold">
                {index + 1}.{' '}
                {locale === 'en' && question.textEn
                  ? question.textEn
                  : question.text}
              </legend>
              {question.mediaId && !imageInteractive && (
                <QuizMedia
                  id={question.mediaId}
                  altNl={question.mediaAltNl}
                  altEn={question.mediaAltEn}
                />
              )}
              <QuestionInput
                question={normalized}
                value={answers[question.id] ?? {}}
                mediaID={question.mediaId}
                disabled={Boolean(result)}
                reveal={Boolean(feedback)}
                correctAnswer={
                  feedback?.correctAnswer ??
                  (feedback?.correctAnswerIds?.length
                    ? { answerIds: feedback.correctAnswerIds }
                    : undefined)
                }
                onChange={(answer) =>
                  setAnswers((current) => ({
                    ...current,
                    [question.id]: answer,
                  }))
                }
              />
              {feedback && (
                <div
                  className={`mt-3 rounded-xl p-3 ${feedback.correct ? 'bg-emerald-50 text-emerald-900' : 'bg-orange-50 text-orange-900'}`}
                >
                  <strong>
                    {feedback.correct
                      ? t('lessonQuiz.correct')
                      : t('lessonQuiz.review')}
                  </strong>
                  <p className="mt-1">
                    {locale === 'en' && feedback.explanationEn
                      ? feedback.explanationEn
                      : feedback.explanation}
                  </p>
                  {feedback.mediaId && (
                    <QuizMedia
                      id={feedback.mediaId}
                      altNl={feedback.mediaAltNl}
                      altEn={feedback.mediaAltEn}
                    />
                  )}
                </div>
              )}
            </fieldset>
          );
        })}
      </div>
      {result ? (
        <div className="mt-6 flex items-center justify-between rounded-xl bg-white p-4">
          <strong>
            {t('lessonQuiz.score', {
              correct: result.correctAnswers,
              total: result.totalQuestions,
            })}
          </strong>
          <button
            type="button"
            className="admin-secondary-button"
            onClick={retry}
          >
            {t('lessonQuiz.retry')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={
            submit.isPending ||
            quiz.questions.some((question) => {
              const normalized = {
                ...question,
                type:
                  question.type === 'single_select'
                    ? ('single_choice' as const)
                    : question.type === 'multi_select'
                      ? ('multiple_choice' as const)
                      : question.type,
              };
              return !answerIsComplete(normalized, answers[question.id]);
            })
          }
          onClick={() => submit.mutate()}
          className="mt-6 admin-primary-button"
        >
          {submit.isPending ? t('common.checking') : t('lessonQuiz.check')}
        </button>
      )}
      {submit.error && (
        <div className="mt-4">
          <ErrorState message={t('lessonQuiz.error')} />
        </div>
      )}
    </section>
  );
}

function QuizMedia({
  id,
  altNl,
  altEn,
}: {
  id: string;
  altNl?: string;
  altEn?: string;
}) {
  const media = useQuery({
    queryKey: ['media-access', id],
    queryFn: () => learningAPI.mediaAccess(id),
    retry: false,
  });
  return media.data ? (
    <div className="mt-3 max-w-md">
      <MediaPreview
        asset={{
          ...media.data.media,
          altTextNl: altNl || media.data.media.altTextNl,
          altTextEn: altEn || media.data.media.altTextEn,
          caption: '',
          captionNl: '',
          captionEn: '',
        }}
      />
    </div>
  ) : null;
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock3, Play, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { learningAPI } from './api/learning';
import { authAPI } from './api/auth';
import { APIError } from './api/client';
import type { QuestionAnswer, QuizResult, QuizView } from './api/types';
import { BackLink, ErrorState, Loading, PrimaryLink } from './components';
import { LessonRenderer } from './lesson-blocks';
import { FeedbackMedia, LearnerMedia } from './media';
import { RichTextContent } from './rich-text';
import { PracticeSession } from './practice-session';
import { HighlightableLesson } from './lesson-highlights';
import { RoadmapPage } from './learning-roadmap';
import { TrafficSign, referencedTrafficSignCodes } from './traffic-sign';
import { useNotifications } from './notifications';
import { answerIsComplete, QuestionInput } from './question-input';
import { useTranslation } from './i18n';

const quizKey = (id: string) => `roadready.quiz.${id}`;
const resultKey = (id: string) => `roadready.result.${id}`;

export function Dashboard() {
  return <RoadmapPage />;
}

export function TopicPage() {
  const { t } = useTranslation();
  const { topicId = '' } = useParams();
  const { data: topics } = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
  });

  const {
    data: lessons,
    isPending,
    error,
  } = useQuery({
    queryKey: ['lessons', topicId],
    queryFn: () => learningAPI.listLessons(topicId),
  });
  const topic = topics?.find((t) => t.id === topicId);
  const path = useQuery({
    queryKey: ['learning-path'],
    queryFn: authAPI.learningPath,
    retry: false,
  });
  if (isPending) return <Loading />;
  if (error || !lessons) return <ErrorState message={t('topic.loadError')} />;
  return (
    <>
      <BackLink to="/">{t('topic.all')}</BackLink>
      <p className="font-bold text-ocean">{t('topic.label')}</p>
      <h1 className="text-3xl font-bold">
        {topic?.title ?? t('topic.fallback')}
      </h1>
      <p className="mt-2 max-w-2xl text-slate-600">{topic?.description}</p>
      <div className="my-7 grid gap-3 sm:grid-cols-2">
        <PrimaryLink to={`/topics/${topicId}/practice`}>
          {t('topic.practice')}
        </PrimaryLink>
        <Link
          to={`/topics/${topicId}/quiz`}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-ocean px-4 py-3 font-bold text-ocean hover:bg-sky"
        >
          <Play size={18} />
          {t('topic.quiz')}
        </Link>
      </div>
      <h2 className="mb-3 text-xl font-bold">{t('topic.lessons')}</h2>
      <ol className="space-y-3">
        {lessons.map((lesson, index) => {
          const completed = Boolean(
            path.data?.find((item) => item.id === lesson.id)?.completed,
          );
          return (
            <li key={lesson.id}>
              <Link
                to={`/lessons/${lesson.id}`}
                className={`flex items-center gap-4 rounded-2xl border p-4 transition hover:border-teal-300 ${completed ? 'border-emerald-300 bg-emerald-50' : 'bg-white'}`}
              >
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full font-bold ${completed ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {completed ? (
                    <CheckCircle2 size={18} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="min-w-0 flex-1 break-words font-semibold">
                  {lesson.title}
                </span>
                <span
                  className={`ml-auto text-sm font-bold ${completed ? 'text-emerald-800' : 'text-ocean'}`}
                >
                  {completed ? t('common.completed') : `${t('common.read')} →`}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {lessons.length > 0 &&
        lessons.every(
          (lesson) =>
            path.data?.find((item) => item.id === lesson.id)?.completed,
        ) && (
          <section className="mt-7 rounded-2xl border-2 border-sun bg-yellow-50 p-5">
            <p className="font-bold text-ocean">TOPIC CHECKPOINT</p>
            <h2 className="mt-1 text-xl font-bold">
              Ready to unlock the next topic?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Score at least 80%. You can retry if needed.
            </p>
            <Link
              to={`/topics/${topicId}/checkpoint`}
              className="mt-4 inline-flex rounded-xl bg-ocean px-5 py-3 font-bold text-white"
            >
              Start checkpoint
            </Link>
          </section>
        )}
    </>
  );
}

export function LessonPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lessonId = '' } = useParams();
  const notifications = useNotifications();
  const queryClient = useQueryClient();
  const [lessonSearchParams] = useSearchParams();
  useEffect(() => {
    if (lessonId) void authAPI.startLesson(lessonId).catch(() => undefined);
  }, [lessonId]);
  const savedPosition = useQuery({
    queryKey: ['lesson-position', lessonId],
    queryFn: () => authAPI.lessonPosition(lessonId),
    retry: false,
    enabled: Boolean(lessonId),
  });
  useEffect(() => {
    const value = Number(savedPosition.data?.position);
    if (Number.isFinite(value) && value > 0)
      window.setTimeout(
        () => window.scrollTo({ top: value, behavior: 'auto' }),
        0,
      );
  }, [savedPosition.data]);
  useEffect(
    () => () => {
      if (lessonId)
        void authAPI
          .saveLessonPosition(lessonId, String(Math.round(window.scrollY)))
          .catch(() => undefined);
    },
    [lessonId],
  );
  const {
    data: lesson,
    isPending,
    error,
  } = useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: () => learningAPI.getLesson(lessonId),
  });
  const topicLessons = useQuery({
    queryKey: ['topic-lessons', lesson?.topicId],
    queryFn: () => learningAPI.listLessons(lesson!.topicId),
    enabled: Boolean(lesson?.topicId),
  });
  const topics = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
  });
  const learningPath = useQuery({
    queryKey: ['learning-path'],
    queryFn: authAPI.learningPath,
    retry: false,
  });
  const lessonIndex =
    topicLessons.data?.findIndex((item) => item.id === lesson?.id) ?? -1;
  const finalLesson =
    lessonIndex >= 0 && lessonIndex === (topicLessons.data?.length ?? 0) - 1;
  const checkpointStatus = useQuery({
    queryKey: ['checkpoint-status', lesson?.topicId],
    queryFn: () => learningAPI.checkpointStatus(lesson!.topicId),
    enabled: Boolean(lesson?.topicId && finalLesson),
    retry: false,
  });
  const complete = useMutation({
    mutationFn: () => authAPI.completeLesson(lessonId),
    onSuccess: () => {
      notifications.success(
        t('lesson.completeSuccess'),
        `lesson-complete:${lessonId}`,
      );
      void queryClient.invalidateQueries({ queryKey: ['progress'] });
      void queryClient.invalidateQueries({ queryKey: ['learning-path'] });
      void queryClient.invalidateQueries({
        queryKey: ['checkpoint-status', lesson?.topicId],
      });
    },
    onError: (completionError) =>
      notifications.error(
        completionError instanceof Error
          ? completionError.message
          : t('lesson.completeError'),
        `lesson-complete-error:${lessonId}`,
      ),
  });
  if (isPending) return <Loading />;
  if (error || !lesson)
    return (
      <LessonLoadError
        isPrerequisiteLocked={
          error instanceof APIError &&
          error.message.toLowerCase() === 'complete prerequisite lessons first'
        }
        onBack={() => navigate(-1)}
        continueLessonId={
          learningPath.data?.find((item) => item.unlocked && !item.completed)
            ?.id
        }
      />
    );
  const previousLesson =
    lessonIndex > 0 ? topicLessons.data?.[lessonIndex - 1] : undefined;
  const nextLesson =
    lessonIndex >= 0 ? topicLessons.data?.[lessonIndex + 1] : undefined;
  const topic = topics.data?.find((item) => item.id === lesson.topicId);
  const topicIndex =
    topics.data?.findIndex((item) => item.id === lesson.topicId) ?? -1;
  const nextTopic = topicIndex >= 0 ? topics.data?.[topicIndex + 1] : undefined;
  const pathByLesson = new Map(
    (learningPath.data ?? []).map((item) => [item.id, item]),
  );
  const incompleteLessons = (topicLessons.data ?? []).filter(
    (item) => !pathByLesson.get(item.id)?.completed,
  );
  const completedCount =
    (topicLessons.data?.length ?? 0) - incompleteLessons.length;
  const lessonCompleted = Boolean(pathByLesson.get(lesson.id)?.completed);
  return (
    <>
      <BackLink to={`/topics/${lesson.topicId}`}>
        {t('search.result.topic')}
      </BackLink>
      <div className="rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold text-ocean">{t('lesson.label')}</p>
          {lessonCompleted && (
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800">
              <CheckCircle2 size={16} /> {t('lesson.completed')}
            </span>
          )}
        </div>
        <h1 className="mb-6 mt-1 text-3xl font-bold">{lesson.title}</h1>
        <HighlightableLesson
          lessonId={lesson.id}
          focusID={lessonSearchParams.get('highlight') ?? undefined}
        >
          <LearnerMedia type="lesson" contentId={lesson.id} />
          <LessonRenderer
            document={lesson.document}
            fallbackMarkdown={lesson.content}
            lessonId={lesson.id}
          />
        </HighlightableLesson>
        <div className="mt-8 flex flex-wrap gap-3 border-t pt-6">
          <button
            onClick={() => complete.mutate()}
            disabled={
              complete.isPending || Boolean(complete.data) || lessonCompleted
            }
            className="rounded-xl border border-ocean px-4 py-3 font-bold text-ocean"
          >
            {lessonCompleted
              ? t('lesson.completed')
              : complete.data
                ? t('lesson.completeXp')
                : t('lesson.markComplete')}
          </button>
        </div>
        {(previousLesson || nextLesson) && (
          <nav
            aria-label={t('lesson.navigation')}
            className="mt-6 flex justify-between gap-4 border-t pt-5"
          >
            {previousLesson ? (
              <Link
                className="font-bold text-ocean"
                to={`/lessons/${previousLesson.id}`}
              >
                ← {t('lesson.previous')}
              </Link>
            ) : (
              <span />
            )}
            {nextLesson ? (
              <Link
                className="font-bold text-ocean"
                to={`/lessons/${nextLesson.id}`}
              >
                {t('lesson.next')} →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
        {finalLesson && (
          <section
            className="mt-8 rounded-3xl border-2 border-sun bg-yellow-50 p-6"
            aria-labelledby="end-topic-heading"
          >
            <p className="font-bold text-ocean">END OF TOPIC</p>
            <h2 id="end-topic-heading" className="mt-1 text-2xl font-bold">
              You&apos;ve reached the end of this topic!
            </h2>
            <p className="mt-2 text-slate-700">
              {topic?.title ?? 'This topic'} · {completedCount} of{' '}
              {topicLessons.data?.length ?? 0} lessons completed
            </p>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-white"
              aria-label={`${completedCount} of ${topicLessons.data?.length ?? 0} lessons completed`}
            >
              <div
                className="h-full rounded-full bg-ocean"
                style={{
                  width: `${topicLessons.data?.length ? (completedCount / topicLessons.data.length) * 100 : 0}%`,
                }}
              />
            </div>
            {learningPath.isPending || checkpointStatus.isPending ? (
              <p className="mt-4 text-sm text-slate-600">
                Checking topic progress…
              </p>
            ) : incompleteLessons.length > 0 ? (
              <div className="mt-5">
                <p className="text-sm text-slate-700">
                  Complete the remaining {incompleteLessons.length}{' '}
                  {incompleteLessons.length === 1 ? 'lesson' : 'lessons'} before
                  the checkpoint.
                </p>
                <Link
                  to={`/lessons/${incompleteLessons[0].id}`}
                  className="mt-3 inline-flex rounded-xl bg-ocean px-5 py-3 font-bold text-white"
                >
                  Continue remaining lessons
                </Link>
              </div>
            ) : checkpointStatus.data?.passed ? (
              <div className="mt-5">
                <p className="font-semibold text-emerald-800">
                  Topic checkpoint passed. Excellent work!
                </p>
                <Link
                  to={nextTopic ? `/topics/${nextTopic.id}` : '/exams'}
                  className="mt-3 inline-flex rounded-xl bg-ocean px-5 py-3 font-bold text-white"
                >
                  {nextTopic ? 'Continue to next topic' : 'Start mock exam'}
                </Link>
              </div>
            ) : !checkpointStatus.data?.available ? (
              <div className="mt-5 rounded-xl border border-amber-300 bg-white p-4">
                <p className="font-semibold">Checkpoint not available yet</p>
                <p className="mt-1 text-sm text-slate-600">
                  This topic has {checkpointStatus.data?.questionCount ?? 0}{' '}
                  eligible questions; ten are required. Your lesson progress is
                  saved.
                </p>
                <Link
                  className="mt-3 inline-flex font-bold text-ocean"
                  to="/roadmap"
                >
                  Return to roadmap
                </Link>
              </div>
            ) : (
              <div className="mt-5">
                {checkpointStatus.data?.attempted && (
                  <div className="mb-4 rounded-xl bg-white p-4">
                    <p className="font-semibold text-coral">
                      Latest score: {checkpointStatus.data.latestScore}% —{' '}
                      {checkpointStatus.data.passingScore}% required
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <Link
                        className="font-bold text-ocean"
                        to="/practice/revision"
                      >
                        Review mistakes
                      </Link>
                      <Link
                        className="font-bold text-ocean"
                        to={`/topics/${lesson.topicId}/checkpoint`}
                      >
                        Retry test
                      </Link>
                    </div>
                  </div>
                )}
                {!checkpointStatus.data?.attempted && (
                  <Link
                    to={`/topics/${lesson.topicId}/checkpoint`}
                    className="inline-flex rounded-xl bg-ocean px-5 py-3 font-bold text-white"
                  >
                    Take topic checkpoint test
                  </Link>
                )}
              </div>
            )}
            <Link
              to={`/topics/${lesson.topicId}`}
              className="mt-5 inline-flex font-bold text-ocean"
            >
              ← Back to topic
            </Link>
          </section>
        )}
      </div>
    </>
  );
}

function LessonLoadError({
  isPrerequisiteLocked,
  onBack,
  continueLessonId,
}: {
  isPrerequisiteLocked: boolean;
  onBack: () => void;
  continueLessonId?: string;
}) {
  const { t } = useTranslation();

  return (
    <section
      role="alert"
      className="mx-auto max-w-xl rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-10"
    >
      <XCircle className="mx-auto text-coral" size={48} aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">
        {t('lesson.loadError')}
      </h1>
      <p className="mt-3 text-slate-600">
        {isPrerequisiteLocked
          ? t('lesson.prerequisiteError')
          : t('lesson.loadErrorHelp')}
      </p>
      <button
        type="button"
        onClick={onBack}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-ocean px-5 py-3 font-bold text-white hover:bg-ocean/90"
      >
        {t('common.back')}
      </button>
      {continueLessonId && (
        <Link
          to={`/lessons/${continueLessonId}`}
          className="ml-3 mt-6 inline-flex rounded-xl border border-ocean px-5 py-3 font-bold text-ocean hover:bg-sky"
        >
          {t('lesson.continue')}
        </Link>
      )}
    </section>
  );
}

export function PracticePage() {
  const { t } = useTranslation();
  const { topicId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const lessonID = searchParams.get('lesson') ?? '';
  const {
    data: questions,
    isPending,
    error,
  } = useQuery({
    queryKey: ['questions', topicId, lessonID],
    queryFn: () =>
      lessonID
        ? learningAPI.getLessonQuestions(lessonID)
        : learningAPI.getQuestions(topicId),
  });
  const topics = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
  });
  const lessons = useQuery({
    queryKey: ['lessons', topicId],
    queryFn: () => learningAPI.listLessons(topicId),
    enabled: Boolean(lessonID),
  });
  if (isPending) return <Loading />;
  if (error || !questions?.length)
    return <ErrorState message={t('lesson.practiceError')} />;
  const topicName =
    topics.data?.find((item) => item.id === topicId)?.title ??
    t('search.result.topic');
  const lessonName = lessons.data?.find((item) => item.id === lessonID)?.title;
  return (
    <>
      <BackLink to={lessonID ? `/lessons/${lessonID}` : `/topics/${topicId}`}>
        {lessonID ? t('search.result.lesson') : t('search.result.topic')}
      </BackLink>
      <PracticeSession
        questions={questions}
        storageKey={`practice:${lessonID || topicId}`}
        heading={lessonName ?? `${topicName} · ${t('nav.practice')}`}
        context={
          lessonName
            ? [topicName, lessonName, t('nav.practice')]
            : [topicName, t('nav.practice')]
        }
        initialQuestionID={searchParams.get('question') ?? undefined}
      />
    </>
  );
}

function QuestionCard({
  question,
  answer,
  onChange,
}: {
  question: import('./api/types').QuestionView;
  answer?: QuestionAnswer;
  onChange: (answer: QuestionAnswer) => void;
}) {
  const { locale } = useTranslation();
  const text =
    locale === 'en' && question.textEn ? question.textEn : question.text;
  const signCodes = referencedTrafficSignCodes(text);
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3">
        <RichTextContent value={text} />
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold uppercase text-slate-500">
          {question.difficulty}
        </span>
      </div>
      {signCodes.length > 0 && (
        <div
          className="mb-4 flex flex-wrap gap-3 rounded-xl bg-sky/40 p-3"
          aria-label="Traffic signs referenced in this question"
        >
          {signCodes.map((code) => (
            <span key={code} className="flex items-center gap-2">
              <TrafficSign code={code} size="card" />
              <strong>{code}</strong>
            </span>
          ))}
        </div>
      )}
      {!['hotspot', 'drag_single', 'drag_order'].includes(
        question.type ?? '',
      ) && <LearnerMedia type="question" contentId={question.id} />}
      <QuestionInput question={question} value={answer} onChange={onChange} />
    </div>
  );
}

export function StartQuizPage({
  checkpoint = false,
}: {
  checkpoint?: boolean;
}) {
  const { topicId = '' } = useParams();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () =>
      checkpoint
        ? learningAPI.createCheckpoint(topicId)
        : learningAPI.createQuiz(topicId),
    onSuccess: (quiz) => {
      sessionStorage.setItem(quizKey(quiz.id), JSON.stringify(quiz));
      if (checkpoint)
        sessionStorage.setItem(`${quizKey(quiz.id)}.checkpoint`, 'true');
      navigate(`/quizzes/${quiz.id}`);
    },
  });
  return (
    <div className="mx-auto max-w-xl text-center">
      <Clock3 className="mx-auto text-ocean" size={42} />
      <h1 className="mt-4 text-3xl font-bold">
        {checkpoint
          ? 'Ready for your topic checkpoint?'
          : 'Ready for a focused quiz?'}
      </h1>
      <p className="mt-3 text-slate-600">
        You will answer {checkpoint ? 'ten' : 'five'} questions.{' '}
        {checkpoint
          ? 'Score 80% to unlock the next topic.'
          : 'Your score and rule explanations appear at the end.'}
      </p>
      <button
        className="mt-7 rounded-xl bg-ocean px-5 py-3 font-bold text-white disabled:opacity-50"
        disabled={create.isPending}
        onClick={() => create.mutate()}
      >
        {create.isPending
          ? 'Starting…'
          : checkpoint
            ? 'Start checkpoint'
            : 'Start quiz'}
      </button>
      {create.error && (
        <div className="mt-5">
          <ErrorState
            message={
              checkpoint &&
              create.error instanceof APIError &&
              create.error.status === 403
                ? 'Finish every lesson in this topic before starting its checkpoint.'
                : create.error instanceof APIError
                  ? create.error.message
                  : `The quiz could not be started. This topic needs at least ${checkpoint ? 'ten' : 'five'} questions.`
            }
          />
        </div>
      )}
    </div>
  );
}

export function QuizPage() {
  const { quizId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const quiz = JSON.parse(
    sessionStorage.getItem(quizKey(quizId)) ?? 'null',
  ) as QuizView | null;
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const submit = useMutation({
    mutationFn: () =>
      learningAPI.submitQuiz(
        quizId,
        Object.entries(answers).map(([questionId, answer]) => ({
          questionId,
          ...answer,
        })),
      ),
    onSuccess: (result) => {
      sessionStorage.setItem(resultKey(quizId), JSON.stringify(result));
      sessionStorage.setItem(
        `${quizKey(quizId)}.answers`,
        JSON.stringify(answers),
      );
      void queryClient.invalidateQueries({ queryKey: ['learning-path'] });
      navigate(`/quizzes/${quizId}/results`);
    },
  });
  if (!quiz)
    return (
      <ErrorState message="This quiz is no longer in this browser. Start a new quiz from the topic page." />
    );
  const current = quiz.questions.filter((question) =>
    answerIsComplete(question, answers[question.id]),
  ).length;
  return (
    <>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="font-bold text-ocean">QUIZ IN PROGRESS</p>
          <h1 className="text-2xl font-bold">
            {current} of {quiz.questions.length} answered
          </h1>
        </div>
        <span className="rounded-full bg-sky px-3 py-1 text-sm font-bold text-ocean">
          {Math.round((current / quiz.questions.length) * 100)}%
        </span>
      </div>
      <div className="space-y-5">
        {quiz.questions.map((question, i) => (
          <div key={question.id}>
            <p className="mb-2 text-sm font-bold text-slate-500">
              QUESTION {i + 1}
            </p>
            <QuestionCard
              question={question}
              answer={answers[question.id]}
              onChange={(answer) =>
                setAnswers({ ...answers, [question.id]: answer })
              }
            />
          </div>
        ))}
      </div>
      <button
        className="mt-6 rounded-xl bg-ocean px-5 py-3 font-bold text-white disabled:opacity-50"
        disabled={current !== quiz.questions.length || submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending ? 'Submitting…' : 'Submit quiz'}
      </button>
      {submit.error && (
        <div className="mt-4">
          <ErrorState message="The quiz could not be submitted. It may have expired; start a new one." />
        </div>
      )}
    </>
  );
}

export function ResultsPage() {
  const { locale } = useTranslation();
  const { quizId = '' } = useParams();
  const result = JSON.parse(
    sessionStorage.getItem(resultKey(quizId)) ?? 'null',
  ) as QuizResult | null;
  if (!result) return <ErrorState message="No results found for this quiz." />;
  const passed = result.percentageScore >= 80;
  const checkpoint =
    sessionStorage.getItem(`${quizKey(quizId)}.checkpoint`) === 'true';
  const quiz = JSON.parse(
    sessionStorage.getItem(quizKey(quizId)) ?? 'null',
  ) as QuizView | null;
  const answers = JSON.parse(
    sessionStorage.getItem(`${quizKey(quizId)}.answers`) ?? '{}',
  ) as Record<string, QuestionAnswer>;
  return (
    <div className="mx-auto max-w-2xl">
      <section className="rounded-3xl bg-ink p-7 text-center text-white">
        <p className="font-bold text-sun">
          {checkpoint ? 'TOPIC CHECKPOINT COMPLETE' : 'QUIZ COMPLETE'}
        </p>
        <h1 className="mt-2 text-5xl font-bold">{result.percentageScore}%</h1>
        <p className="mt-2">
          {result.correctAnswers} correct · {result.incorrectAnswers} incorrect
        </p>
        <p className="mt-5 inline-block rounded-full bg-white/15 px-4 py-2 font-bold">
          +{result.xpEarned} XP earned
        </p>
        <p className="mt-5 text-slate-200">
          {passed
            ? checkpoint
              ? 'Checkpoint passed — the next topic is now unlocked.'
              : 'Strong work — keep that road awareness sharp.'
            : checkpoint
              ? 'Checkpoint not passed yet. Review the explanations and retry when ready.'
              : 'Good effort. Review the explanations, then try again.'}
        </p>
      </section>
      <section className="mt-6">
        <h2 className="mb-3 text-xl font-bold">Review your answers</h2>
        <div className="space-y-3">
          {result.feedback.map((item, i) => (
            <div
              key={item.questionId}
              className="rounded-2xl border bg-white p-4"
            >
              <p className="font-bold">
                Question {i + 1}{' '}
                {item.correct ? (
                  <CheckCircle2 className="inline text-ocean" size={18} />
                ) : (
                  <XCircle className="inline text-coral" size={18} />
                )}
              </p>
              {item.explanation && (
                <RichTextContent
                  value={
                    locale === 'en' && item.explanationEn
                      ? item.explanationEn
                      : item.explanation
                  }
                />
              )}
              {item.feedbackMediaId && (
                <FeedbackMedia id={item.feedbackMediaId} />
              )}
              {quiz?.questions.find(
                (question) => question.id === item.questionId,
              ) &&
                (() => {
                  const question = quiz.questions.find(
                    (q) => q.id === item.questionId,
                  )!;
                  return (
                    <>
                      <RichTextContent
                        value={
                          locale === 'en' && question.textEn
                            ? question.textEn
                            : question.text
                        }
                      />
                      <QuestionInput
                        question={question}
                        value={answers[question.id]}
                        disabled
                        reveal
                        correctAnswer={item.correctAnswer}
                        onChange={() => undefined}
                      />
                    </>
                  );
                })()}
            </div>
          ))}
        </div>
      </section>
      <div className="mt-7">
        <PrimaryLink to="/">
          {checkpoint ? 'Return to roadmap' : 'Choose another topic'}
        </PrimaryLink>
      </div>
    </div>
  );
}

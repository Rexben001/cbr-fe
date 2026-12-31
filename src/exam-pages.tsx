import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  Grid2X2,
  History,
  ListChecks,
  Play,
  Send,
} from 'lucide-react';
import { examsAPI, type Exam, type ExamQuestion } from './api/exams';
import { APIError } from './api/client';
import { BackLink, ErrorState, Loading } from './components';
import { HistoricalMedia } from './media';
import { RichTextContent } from './rich-text';
import { ConfirmDialog } from './confirm-dialog';
import { BrandIcon } from './brand';
import { answerIsComplete, QuestionInput } from './question-input';
import type { QuestionAnswer } from './api/types';
import { useTranslation } from './i18n';

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function examQuestionAnswered(question: ExamQuestion) {
  return answerIsComplete(
    question,
    question.selectedAnswer ??
      (question.selectedAnswerId
        ? { answerIds: [question.selectedAnswerId] }
        : undefined),
  );
}

export function ExamIntroPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const settings = useQuery({
    queryKey: ['exam-settings'],
    queryFn: examsAPI.settings,
    retry: false,
  });
  const active = useQuery({
    queryKey: ['active-exam'],
    queryFn: examsAPI.active,
    retry: false,
  });
  const history = useQuery({
    queryKey: ['exam-history'],
    queryFn: examsAPI.history,
    retry: false,
  });
  const start = useMutation({
    mutationFn: examsAPI.start,
    onSuccess: (exam) => navigate(`/exams/${exam.id}`),
    onError: (error) => {
      if (error instanceof APIError && error.status === 409)
        void active.refetch();
    },
  });
  // The active-attempt check is the only information needed before deciding
  // whether to resume. History is secondary and must never block this page.
  if (active.isPending) return <Loading />;
  if (active.data) return <Navigate to={`/exams/${active.data.id}`} replace />;
  // A failed or expired resume lookup must not trap the learner on an error
  // screen. Starting remains safe: the backend clears expired attempts and
  // rejects duplicate active attempts transactionally.
  const resumeCheckFailed =
    Boolean(active.error) &&
    !(
      active.error instanceof APIError &&
      (active.error.status === 404 || active.error.status === 410)
    );
  const latest = history.data?.find((item) => item.status === 'completed');
  return (
    <main className="mx-auto max-w-4xl">
      <header className="text-center">
        <p className="font-bold text-ocean">{t('exam.eyebrow')}</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          {t('exam.ready')}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-600">
          {t('exam.description')}
        </p>
      </header>
      <section className="mt-7 overflow-hidden rounded-3xl border bg-white shadow-sm">
        <div className="grid lg:grid-cols-[1.15fr_.85fr]">
          <div className="p-6 sm:p-8">
            <h2 className="text-2xl font-bold">{t('exam.practice')}</h2>
            {resumeCheckFailed && (
              <p
                className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
                role="status"
              >
                A previous exam could not be checked. You can still start
                safely; an existing active exam will be reused.
              </p>
            )}
            <div className="mt-5 grid grid-cols-3 gap-3">
              <ExamFact
                icon={<ListChecks />}
                value={
                  settings.data ? String(settings.data.questionCount) : '—'
                }
                label={t('exam.questions')}
              />
              <ExamFact
                icon={<Clock3 />}
                value={
                  settings.data
                    ? `${Math.ceil(settings.data.durationSeconds / 60)} min`
                    : '—'
                }
                label={t('exam.timer')}
              />
              <ExamFact
                icon={<CheckCircle2 />}
                value={settings.data ? String(settings.data.passingScore) : '—'}
                label={t('exam.passNeeded')}
              />
            </div>
            {start.error && (
              <div className="mt-5">
                <ErrorState
                  message={
                    start.error instanceof APIError
                      ? start.error.message
                      : t('exam.startError')
                  }
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => start.mutate()}
              disabled={start.isPending}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sun px-5 py-4 font-bold text-ink transition hover:brightness-95 disabled:opacity-60"
            >
              <Play size={18} fill="currentColor" />
              {start.isPending ? t('exam.preparing') : t('exam.start')}
            </button>
            <p className="mt-3 text-center text-xs text-slate-500">
              {t('exam.oneActive')}
            </p>
          </div>
          <aside className="bg-sky/50 p-6 sm:p-8">
            <p className="font-bold text-ocean">{t('exam.before')}</p>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              <li>• {t('exam.ruleTimer')}</li>
              <li>• {t('exam.ruleNavigation')}</li>
              <li>• {t('exam.ruleFlag')}</li>
              <li>• {t('exam.ruleSubmit')}</li>
            </ul>
          </aside>
        </div>
      </section>
      <section className="mt-5 rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold text-ocean">{t('exam.history')}</p>
            <h2 className="mt-1 text-lg font-bold">
              {history.isPending
                ? 'Loading exam history…'
                : history.error
                  ? 'History is temporarily unavailable'
                  : latest
                    ? `${latest.passed ? 'Last attempt passed' : 'Last attempt'} · ${latest.percentage}%`
                    : 'No completed practice exams yet'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {history.isPending
                ? 'You can start while this loads.'
                : history.error
                  ? 'You can still start a new practice exam.'
                  : latest
                    ? 'Review your result or start another focused attempt.'
                    : 'Your completed exams and results will appear here.'}
            </p>
          </div>
          <Link
            to="/exams/history"
            className="inline-flex items-center gap-2 rounded-xl border border-ocean px-4 py-3 font-bold text-ocean"
          >
            <History size={18} />
            {t('exam.viewHistory')}
          </Link>
        </div>
      </section>
    </main>
  );
}

function ExamFact({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <span className="mx-auto block w-fit text-ocean">{icon}</span>
      <strong className="mt-1 block text-lg">{value}</strong>
      <span className="text-xs text-slate-600">{label}</span>
    </div>
  );
}

export function ExamHistoryPage() {
  const { t, locale } = useTranslation();
  const history = useQuery({
    queryKey: ['exam-history'],
    queryFn: examsAPI.history,
  });
  const performance = useQuery({
    queryKey: ['exam-performance'],
    queryFn: examsAPI.performance,
  });
  return (
    <div className="mx-auto max-w-3xl px-4 py-4 sm:px-6 sm:py-6">
      <BackLink to="/exams">{t('common.back')}</BackLink>
      {history.isPending || performance.isPending ? (
        <Loading />
      ) : history.error ||
        performance.error ||
        !history.data ||
        !performance.data ? (
        <ErrorState message={t('exam.historyError')} />
      ) : (
        <>
          <p className="font-bold text-ocean">{t('exam.myExams')}</p>
          <h1 className="mt-1 text-3xl font-bold">{t('exam.historyTitle')}</h1>
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-sky p-4 sm:grid-cols-4">
            <span>
              {performance.data.totalCompleted} {t('exam.completed')}
            </span>
            <span>
              {performance.data.passed} {t('dashboard.passed').toLowerCase()}
            </span>
            <span>
              {Math.round(performance.data.passRate)}% {t('exam.passRate')}
            </span>
            <span>
              {Math.round(performance.data.averageScore)}% {t('exam.average')}
            </span>
          </div>
          <p className="mt-3 text-sm text-slate-600">{t('exam.disclaimer')}</p>
          <div className="mt-6 space-y-3">
            {history.data.map((item) => (
              <Link
                key={item.id}
                to={
                  item.status === 'in_progress'
                    ? `/exams/${item.id}`
                    : `/exams/${item.id}/results`
                }
                className="block rounded-xl border bg-white p-4 hover:border-ocean"
              >
                <strong>
                  {item.status === 'completed'
                    ? item.passed
                      ? t('dashboard.passed')
                      : t('dashboard.notPassed')
                    : item.status}
                </strong>
                <span className="ml-3">{item.percentage}%</span>
                <span className="float-right text-sm text-slate-500">
                  {new Date(item.startedAt).toLocaleDateString(
                    locale === 'nl' ? 'nl-NL' : 'en-GB',
                  )}
                </span>
              </Link>
            ))}
            {!history.data.length && (
              <p className="rounded-xl bg-slate-100 p-4">
                {t('exam.noAttempts')}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function ExamPage() {
  const { t, locale } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: ['exam', id],
    queryFn: () => examsAPI.get(id),
    retry: false,
  });
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(-1);
  const [pendingNumeric, setPendingNumeric] = useState<{
    questionID: string;
    answer: QuestionAnswer;
  }>();
  const [confirmAction, setConfirmAction] = useState<'leave' | 'submit' | null>(
    null,
  );
  const save = useMutation({
    mutationFn: ({
      questionID,
      answer,
    }: {
      questionID: string;
      answer: QuestionAnswer;
    }) => examsAPI.answer(id, questionID, answer),
    onMutate: async ({ questionID, answer }) => {
      await client.cancelQueries({ queryKey: ['exam', id] });
      const previous = client.getQueryData<Exam>(['exam', id]);
      client.setQueryData<Exam>(
        ['exam', id],
        (exam) =>
          exam && {
            ...exam,
            questions: exam.questions.map((q) =>
              q.id === questionID
                ? { ...q, selectedAnswer: answer, selectedAnswerId: undefined }
                : q,
            ),
          },
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous)
        client.setQueryData(['exam', id], context.previous);
    },
    onSuccess: (exam) => client.setQueryData(['exam', id], exam),
  });
  const submit = useMutation({
    mutationFn: () => examsAPI.submit(id),
    onSuccess: () => {
      client.removeQueries({ queryKey: ['active-exam'] });
      navigate(`/exams/${id}/results`);
    },
    onError: () => setConfirmAction(null),
  });
  const flag = useMutation({
    mutationFn: ({
      questionID,
      flagged,
    }: {
      questionID: string;
      flagged: boolean;
    }) => examsAPI.flag(id, questionID, flagged),
    onSuccess: (exam) => client.setQueryData(['exam', id], exam),
  });
  const submitExam = submit.mutate;
  const saveAnswer = save.mutate;
  useEffect(() => {
    if (!pendingNumeric || save.isPending) return;
    const timer = window.setTimeout(() => {
      saveAnswer(pendingNumeric);
      setPendingNumeric(undefined);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [pendingNumeric, save.isPending, saveAnswer]);
  useEffect(() => {
    if (!data) return;
    const tick = () =>
      setSeconds(
        Math.max(
          0,
          Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / 1000),
        ),
      );
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [data]);
  useEffect(() => {
    if (
      data &&
      seconds === 0 &&
      !submit.isPending &&
      !save.isPending &&
      !pendingNumeric
    )
      submitExam();
  }, [
    data,
    seconds,
    submit.isPending,
    save.isPending,
    pendingNumeric,
    submitExam,
  ]);
  useEffect(() => {
    const warnBeforeExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeExit);
    return () => window.removeEventListener('beforeunload', warnBeforeExit);
  }, []);
  if (isPending) return <Loading />;
  if (error instanceof APIError && error.status === 410)
    return <Navigate to="/exams" replace />;
  if (error || !data)
    return (
      <ErrorState message="This exam could not be opened. It may have expired; return to the exam page to start again." />
    );
  const question = data.questions[index];
  const selected =
    (pendingNumeric?.questionID === question.id
      ? pendingNumeric.answer
      : undefined) ??
    question.selectedAnswer ??
    (question.selectedAnswerId
      ? { answerIds: [question.selectedAnswerId] }
      : {});
  const imageInteractive = ['hotspot', 'drag_single', 'drag_order'].includes(
    question.type ?? '',
  );
  return (
    <main className="exam-shell">
      <header className="exam-topbar">
        <span
          className="exam-brand"
          aria-label="RijFiks active exam — Category B Practice Exam"
        >
          <BrandIcon className="exam-brand-icon" variant="dark" />
          <span>Category B Practice Exam</span>
        </span>
        <p aria-live="polite">
          {t('exam.remaining')} <strong>{clock(Math.max(0, seconds))}</strong>
        </p>
        <div className="exam-top-actions">
          <button
            type="button"
            onClick={() => setConfirmAction('submit')}
            disabled={
              submit.isPending || save.isPending || Boolean(pendingNumeric)
            }
            className="exam-finish"
          >
            {t('exam.finish')}
          </button>
          <button
            type="button"
            disabled={
              flag.isPending || save.isPending || Boolean(pendingNumeric)
            }
            onClick={() =>
              flag.mutate({
                questionID: question.id,
                flagged: !question.flagged,
              })
            }
            aria-pressed={question.flagged}
            aria-label={
              question.flagged ? t('exam.removeFlag') : t('exam.addFlag')
            }
            className={question.flagged ? 'exam-icon-active' : 'exam-icon'}
          >
            <Flag fill={question.flagged ? 'currentColor' : 'none'} />
          </button>
          <details className="exam-overview">
            <summary aria-label={t('exam.overviewOpen')}>
              <Grid2X2 />
            </summary>
            <div
              className="exam-overview-panel"
              aria-label={t('exam.overview')}
            >
              {data.questions.map((item, itemIndex) => (
                <button
                  type="button"
                  key={item.id}
                  disabled={save.isPending || Boolean(pendingNumeric)}
                  onClick={() => setIndex(itemIndex)}
                  aria-label={t('exam.overviewQuestion', {
                    number: itemIndex + 1,
                    status: t(
                      examQuestionAnswered(item)
                        ? 'exam.statusAnswered'
                        : 'exam.statusUnanswered',
                    ),
                    flagged: item.flagged ? t('exam.statusFlagged') : '',
                  })}
                  className={
                    index === itemIndex
                      ? 'current'
                      : item.flagged
                        ? 'flagged'
                        : examQuestionAnswered(item)
                          ? 'answered'
                          : ''
                  }
                >
                  {itemIndex + 1}
                </button>
              ))}
            </div>
          </details>
          <button
            type="button"
            className="exam-icon"
            disabled={save.isPending || Boolean(pendingNumeric)}
            onClick={() => setConfirmAction('leave')}
            aria-label={t('exam.leave')}
          >
            <Send />
          </button>
        </div>
      </header>
      <section className="exam-workspace">
        <div className="exam-visual" aria-label={t('exam.media')}>
          {imageInteractive ? (
            <QuestionInput
              question={question}
              value={selected}
              mediaID={question.media?.[0]?.id}
              disabled={save.isPending}
              onChange={(answer) =>
                save.mutate({ questionID: question.id, answer })
              }
            />
          ) : (
            <HistoricalMedia
              assets={question.media ?? []}
              noReplayKey={
                data.allowReplay === false ? `exam-video:${data.id}` : undefined
              }
            />
          )}
          {!imageInteractive && !question.media?.length && (
            <div className="exam-visual-placeholder">
              {t('exam.visualPlaceholder')}
            </div>
          )}
        </div>
        <div className="exam-question-area">
          <div className="exam-question-number">
            {t('common.questionProgress', {
              current: index + 1,
              total: data.totalQuestions,
            })}
          </div>
          <div className="exam-prompt">
            <RichTextContent
              value={
                locale === 'en' && question.textEn
                  ? question.textEn
                  : question.text
              }
            />
          </div>
          {!imageInteractive && (
            <QuestionInput
              question={question}
              value={selected}
              disabled={save.isPending && question.type !== 'numeric_input'}
              onChange={(answer) =>
                question.type === 'numeric_input'
                  ? setPendingNumeric({ questionID: question.id, answer })
                  : save.mutate({ questionID: question.id, answer })
              }
            />
          )}
        </div>
      </section>
      <footer className="exam-footer">
        <button
          type="button"
          className="exam-nav exam-nav-previous"
          onClick={() => setIndex(Math.max(0, index - 1))}
          disabled={index === 0 || save.isPending || Boolean(pendingNumeric)}
        >
          <ChevronLeft /> {t('common.previous')}
        </button>
        <span>
          {t('common.questionProgress', {
            current: index + 1,
            total: data.totalQuestions,
          })}
        </span>
        {index < data.questions.length - 1 ? (
          <button
            type="button"
            className="exam-nav exam-nav-next"
            disabled={save.isPending || Boolean(pendingNumeric)}
            onClick={() =>
              setIndex(Math.min(data.questions.length - 1, index + 1))
            }
          >
            {t('common.next')} <ChevronRight />
          </button>
        ) : (
          <button
            onClick={() => setConfirmAction('submit')}
            disabled={
              submit.isPending || save.isPending || Boolean(pendingNumeric)
            }
            className="exam-nav exam-nav-next"
          >
            {t('exam.finish')}
          </button>
        )}
      </footer>
      {save.error && <ErrorState message={t('exam.saveError')} />}
      {submit.error && <ErrorState message={t('exam.submitError')} />}
      <ConfirmDialog
        open={confirmAction === 'leave'}
        title={t('exam.leaveTitle')}
        description={t('exam.leaveDescription')}
        confirmLabel={t('exam.leave')}
        cancelLabel={t('exam.continue')}
        danger
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          setConfirmAction(null);
          navigate('/exams/history', { replace: true });
        }}
      />
      <ConfirmDialog
        open={confirmAction === 'submit'}
        title={t('exam.submitTitle')}
        description={t('exam.submitDescription')}
        confirmLabel={t('exam.submit')}
        cancelLabel={t('exam.reviewAnswers')}
        pending={submit.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => submit.mutate()}
      />
    </main>
  );
}

export function ExamResultsPage() {
  const { t, locale } = useTranslation();
  const { id = '' } = useParams();
  const {
    data: result,
    isPending,
    error,
  } = useQuery({
    queryKey: ['exam-result', id],
    queryFn: () => examsAPI.result(id),
    retry: false,
  });
  if (isPending) return <Loading />;
  if (error || !result) return <Navigate to="/exams" replace />;
  const counts = (key: (question: ExamQuestion) => string) => {
    const groups = new Map<string, { correct: number; total: number }>();
    for (const item of result.questions) {
      const name = key(item.question);
      const group = groups.get(name) ?? { correct: 0, total: 0 };
      group.total++;
      if (item.correct) group.correct++;
      groups.set(name, group);
    }
    return [...groups.entries()];
  };
  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-3xl bg-ink p-7 text-white">
        <p className="font-bold text-sun">{t('exam.complete')}</p>
        <h1 className="text-4xl font-bold">
          {result.passed ? t('exam.pass') : t('dashboard.notPassed')}
        </h1>
        <p>
          {result.correctAnswers} {t('exam.correct')} ·{' '}
          {result.incorrectAnswers} {t('exam.incorrect')}· {result.unanswered}{' '}
          {t('exam.unanswered')} · {result.percentage}%
        </p>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {[
          [t('exam.byTopic'), counts((q) => q.topic)],
          [
            t('exam.byFormat'),
            counts((q) => t(`question.type.${q.type ?? 'single_choice'}`)),
          ],
          [
            t('exam.byMedia'),
            counts((q) =>
              t(
                `question.media.${q.media?.some((m) => m.kind === 'video' || m.kind === 'gif') ? 'animated' : q.media?.length ? 'image' : 'text'}`,
              ),
            ),
          ],
        ].map(([heading, groups]) => (
          <section className="rounded-xl bg-white p-4" key={heading as string}>
            <h2 className="font-bold">{heading as string}</h2>
            <ul>
              {(
                groups as Array<[string, { correct: number; total: number }]>
              ).map(([name, count]) => (
                <li key={name}>
                  {name}: {count.correct}/{count.total}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <h2 className="mt-6 text-xl font-bold">{t('exam.review')}</h2>
      {result.questions.map((item, i) => (
        <div key={item.question.id} className="mt-3 rounded-xl bg-white p-4">
          <div className="flex gap-2">
            <strong>{i + 1}.</strong>
            <RichTextContent
              value={
                locale === 'en' && item.question.textEn
                  ? item.question.textEn
                  : item.question.text
              }
            />
          </div>
          <div className={item.correct ? 'text-green-700' : 'text-red-700'}>
            <strong>
              {item.correct ? t('exam.correctLabel') : t('exam.incorrectLabel')}
            </strong>
            <RichTextContent
              value={
                locale === 'en' && item.explanationEn
                  ? item.explanationEn
                  : item.explanation
              }
            />
          </div>
          {!['hotspot', 'drag_single', 'drag_order'].includes(
            item.question.type ?? '',
          ) && <HistoricalMedia assets={item.question.media ?? []} />}
          <QuestionInput
            question={item.question}
            value={
              item.selectedAnswer ??
              (item.selectedAnswerId
                ? { answerIds: [item.selectedAnswerId] }
                : {})
            }
            mediaID={item.question.media?.[0]?.id}
            disabled
            reveal
            correctAnswer={
              item.correctAnswer ??
              (item.correctAnswerId
                ? { answerIds: [item.correctAnswerId] }
                : {})
            }
            onChange={() => undefined}
          />
        </div>
      ))}
      <Link
        to="/exams"
        className="mt-6 inline-block rounded-xl bg-ocean px-4 py-3 font-bold text-white"
      >
        {t('exam.tryAnother')}
      </Link>
    </div>
  );
}

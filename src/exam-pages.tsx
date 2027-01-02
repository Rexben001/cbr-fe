import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  ArrowDown,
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
import { learningAPI } from './api/learning';
import { BackLink, ErrorState, Loading } from './components';
import { HistoricalMedia } from './media';
import { RichTextContent } from './rich-text';
import { ConfirmDialog } from './confirm-dialog';
import { BrandIcon } from './brand';
import { answerIsComplete, QuestionInput } from './question-input';
import type { CorrectQuestionAnswer, QuestionAnswer } from './api/types';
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
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const [paperId, setPaperId] = useState('');
  const [extended, setExtended] = useState(false);
  const papers = useQuery({
    queryKey: ['exam-papers'],
    queryFn: examsAPI.papers,
    retry: false,
  });
  const paper =
    papers.data?.find((item) => item.id === paperId) ?? papers.data?.[0];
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
    mutationFn: () => examsAPI.start(paper?.id, extended),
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
            {papers.data && papers.data.length > 0 && (
              <div className="mt-4 space-y-3">
                <label className="block text-sm font-semibold">
                  {locale === 'nl'
                    ? 'Kies een proefexamen'
                    : 'Choose a mock exam'}
                  <select
                    className="admin-field"
                    value={paper?.id ?? ''}
                    onChange={(event) => setPaperId(event.target.value)}
                  >
                    {papers.data.map((item) => (
                      <option key={item.id} value={item.id}>
                        {locale === 'en'
                          ? item.titleEn || item.title
                          : item.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={extended}
                    onChange={(event) => setExtended(event.target.checked)}
                  />
                  {locale === 'nl' ? 'Extra tijd' : 'Extended time'}
                </label>
              </div>
            )}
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
                  paper
                    ? String(paper.questionCount)
                    : settings.data
                      ? String(settings.data.questionCount)
                      : '—'
                }
                label={t('exam.questions')}
              />
              <ExamFact
                icon={<Clock3 />}
                value={
                  paper || settings.data
                    ? `${Math.ceil((paper ? (extended ? paper.extendedDurationSeconds : paper.durationSeconds) : settings.data!.durationSeconds) / 60)} min`
                    : '—'
                }
                label={t('exam.timer')}
              />
              <ExamFact
                icon={<CheckCircle2 />}
                value={
                  paper
                    ? String(paper.passingScore)
                    : settings.data
                      ? String(settings.data.passingScore)
                      : '—'
                }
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
  const media = (question.media ?? []).filter(
    (asset) =>
      asset &&
      typeof asset.id === 'string' &&
      asset.id.trim() &&
      ['image', 'video', 'gif'].includes(asset.kind),
  );
  const hasMedia = media.length > 0;
  const interactionInVisual = imageInteractive && hasMedia;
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
      <section
        className={`exam-workspace${hasMedia ? '' : ' exam-workspace-text-only'}`}
      >
        {hasMedia && (
          <div className="exam-visual" aria-label={t('exam.media')}>
            {interactionInVisual ? (
              <QuestionInput
                question={question}
                value={selected}
                mediaID={media[0].id}
                disabled={save.isPending}
                onChange={(answer) =>
                  save.mutate({ questionID: question.id, answer })
                }
              />
            ) : (
              <HistoricalMedia
                assets={media}
                noReplayKey={
                  data.allowReplay === false
                    ? `exam-video:${data.id}`
                    : undefined
                }
              />
            )}
          </div>
        )}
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
          {!interactionInVisual && (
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

type ReviewFilter = 'all' | 'mistakes' | 'incorrect' | 'unanswered' | 'correct';
type ReviewStatus = 'correct' | 'incorrect' | 'unanswered';

function reviewAnswerText(
  answer: CorrectQuestionAnswer | undefined,
  question: ExamQuestion,
  locale: string,
): string {
  if (!answer) return '';
  if (answer.answerIds?.length) {
    return answer.answerIds
      .map((id) => {
        const option = question.options.find((item) => item.id === id);
        return (locale === 'en' && option?.textEn) || option?.text || id;
      })
      .join(', ');
  }
  const unit = question.interaction?.unit
    ? ` ${question.interaction.unit}`
    : '';
  if (answer.numericValue !== undefined)
    return `${answer.numericValue}${answer.tolerance ? ` ± ${answer.tolerance}` : ''}${unit}`;
  if (answer.minimum !== undefined && answer.maximum !== undefined)
    return `${answer.minimum}–${answer.maximum}${unit}`;
  if (answer.minimum !== undefined) return `≥ ${answer.minimum}${unit}`;
  if (answer.maximum !== undefined) return `≤ ${answer.maximum}${unit}`;
  if (answer.point)
    return `${Math.round(answer.point.x * 100)}%, ${Math.round(answer.point.y * 100)}%`;
  if (answer.region) return answer.region.label || answer.region.id;
  if (answer.regionId) return answer.regionId;
  if (answer.zoneId)
    return (
      question.interaction?.zones?.find((zone) => zone.id === answer.zoneId)
        ?.label || answer.zoneId
    );
  if (answer.placements?.length)
    return answer.placements
      .map((placement) => {
        const marker =
          question.interaction?.markers?.find(
            (item) => item.id === placement.markerId,
          )?.label || placement.markerId;
        const zone =
          question.interaction?.zones?.find(
            (item) => item.id === placement.zoneId,
          )?.label || placement.zoneId;
        return `${zone}: ${marker}`;
      })
      .join(' · ');
  return '';
}

function questionPreview(text: string) {
  return text
    .replace(/\[\[(?:media|lesson-quiz):[^\]]+\]\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function ExamResultsPage() {
  const { t, locale } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reviewRef = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const {
    data: result,
    isPending,
    error,
  } = useQuery({
    queryKey: ['exam-result', id],
    queryFn: () => examsAPI.result(id),
    retry: false,
  });
  const topics = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
    retry: false,
  });
  const retake = useMutation({
    mutationFn: () => {
      if (!result) throw new Error('Exam result unavailable');
      return examsAPI.start(result.paperId, result.extendedTime ?? false);
    },
    onSuccess: (exam) => {
      queryClient.removeQueries({ queryKey: ['active-exam'] });
      void queryClient.invalidateQueries({ queryKey: ['exam-history'] });
      navigate(`/exams/${exam.id}`);
    },
  });
  if (isPending) return <Loading />;
  if (error || !result) return <Navigate to="/exams" replace />;

  const total =
    result.totalQuestions ||
    result.questions.length ||
    result.correctAnswers + result.incorrectAnswers + result.unanswered;
  const passing = result.passingScore ?? (total === 50 ? 44 : undefined);
  const percentage = total
    ? Math.max(0, Math.min(100, (result.correctAnswers / total) * 100))
    : 0;
  const passPercentage =
    passing !== undefined && total
      ? Math.max(0, Math.min(100, (passing / total) * 100))
      : undefined;
  const topicTitle = (topicId: string) =>
    topics.data?.find((topic) => topic.id === topicId)?.title || topicId;
  const groups = new Map<string, { correct: number; total: number }>();
  const reviews = result.questions.map((item, index) => {
    const answer =
      item.selectedAnswer ??
      (item.selectedAnswerId
        ? { answerIds: [item.selectedAnswerId] }
        : undefined);
    const answered = item.answered ?? answerIsComplete(item.question, answer);
    const status: ReviewStatus = !answered
      ? 'unanswered'
      : item.correct
        ? 'correct'
        : 'incorrect';
    const group = groups.get(item.question.topic) ?? { correct: 0, total: 0 };
    group.total++;
    if (item.correct) group.correct++;
    groups.set(item.question.topic, group);
    return { item, index, answer, status };
  });
  const sortedTopics = [...groups.entries()].sort(
    (a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total,
  );
  const statusCounts = {
    all: reviews.length,
    mistakes: reviews.filter((row) => row.status !== 'correct').length,
    incorrect: reviews.filter((row) => row.status === 'incorrect').length,
    unanswered: reviews.filter((row) => row.status === 'unanswered').length,
    correct: reviews.filter((row) => row.status === 'correct').length,
  };
  const filtered = reviews.filter(
    (row) =>
      filter === 'all' ||
      (filter === 'mistakes'
        ? row.status !== 'correct'
        : row.status === filter),
  );
  const labelForStatus = (status: ReviewStatus) =>
    status === 'correct'
      ? t('exam.correctLabel')
      : status === 'incorrect'
        ? t('exam.incorrectLabel')
        : t('exam.unansweredLabel');
  const statusClass = (status: ReviewStatus) =>
    status === 'correct'
      ? 'bg-emerald-50 text-emerald-800'
      : status === 'incorrect'
        ? 'bg-red-50 text-red-800'
        : 'bg-amber-50 text-amber-900';
  const filters: Array<{ key: ReviewFilter; label: string }> = [
    { key: 'all', label: t('exam.filterAll') },
    { key: 'mistakes', label: t('exam.filterMistakes') },
    { key: 'incorrect', label: t('exam.incorrectLabel') },
    { key: 'unanswered', label: t('exam.unansweredLabel') },
    { key: 'correct', label: t('exam.correctLabel') },
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section
        className="rounded-3xl bg-[#0F2942] p-6 text-white shadow-sm sm:p-8"
        aria-labelledby="exam-result-heading"
      >
        <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-bold tracking-widest text-sky-200">
                {t('exam.complete')}
              </p>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${result.passed ? 'bg-emerald-200 text-emerald-950' : 'bg-amber-200 text-amber-950'}`}
              >
                {result.passed
                  ? t('exam.passedStatus')
                  : t('dashboard.notPassed')}
              </span>
            </div>
            <h1
              id="exam-result-heading"
              className="mt-4 text-3xl font-bold sm:text-4xl"
            >
              {result.correctAnswers} / {total}{' '}
              <span className="text-xl font-semibold text-slate-200">
                {t('exam.correct')}
              </span>
            </h1>
            <p className="mt-2 text-sm text-slate-200">
              {result.correctAnswers} {t('exam.correct')} ·{' '}
              {result.incorrectAnswers} {t('exam.incorrect')} ·{' '}
              {result.unanswered} {t('exam.unanswered')} · {result.percentage}%
            </p>
            <div className="mt-6 max-w-2xl">
              <div
                className="relative h-3 rounded-full bg-white/20"
                role="progressbar"
                aria-label={t('exam.scoreProgress')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.max(0, Math.min(100, result.percentage))}
              >
                <div
                  className="h-full rounded-full bg-teal-300"
                  style={{ width: `${percentage}%` }}
                />
                {passPercentage !== undefined && (
                  <span
                    className="absolute -top-1 h-5 w-0.5 -translate-x-1/2 rounded bg-white"
                    style={{ left: `${passPercentage}%` }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-2 text-sm font-medium text-slate-200">
                {passing !== undefined && total
                  ? `${passing} / ${total} (${Math.round(passPercentage!)}%) ${total === 50 && passing === 44 ? t('exam.cbrPassMark') : t('exam.passMark')}`
                  : t('exam.passMarkUnavailable')}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-3 lg:min-w-48">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-300 px-5 py-3 font-bold text-slate-950 hover:bg-teal-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              onClick={() => {
                setFilter('mistakes');
                setExpanded(null);
                reviewRef.current?.scrollIntoView?.({
                  behavior: 'smooth',
                  block: 'start',
                });
                reviewRef.current?.focus({ preventScroll: true });
              }}
            >
              <ArrowDown size={18} />
              {t('exam.reviewMistakes')}
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/60 px-5 py-3 font-bold text-white hover:bg-white/10 disabled:opacity-60"
              disabled={retake.isPending}
              onClick={() => retake.mutate()}
            >
              <RotateCcw size={18} />
              {retake.isPending ? t('exam.preparing') : t('exam.retake')}
            </button>
          </div>
        </div>
        {retake.error && (
          <p role="alert" className="mt-4 text-sm text-amber-200">
            {retake.error instanceof APIError && retake.error.status === 409
              ? t('exam.retakeActive')
              : t('exam.startError')}{' '}
            <Link className="underline" to="/exams">
              {t('exam.openExams')}
            </Link>
          </p>
        )}
      </section>

      <section
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        aria-labelledby="results-by-topic"
      >
        <h2 id="results-by-topic" className="text-xl font-bold text-ink">
          {t('exam.byTopic')}
        </h2>
        <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {sortedTopics.map(([topicId, count]) => {
            const title = topicTitle(topicId);
            const ratio = count.correct / count.total;
            const color =
              ratio >= 0.8
                ? 'text-emerald-600'
                : ratio >= 0.5
                  ? 'text-amber-600'
                  : 'text-rose-600';
            return (
              <li key={topicId}>
                <Link
                  className="flex h-full items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:bg-slate-50/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                  to={`/topics/${encodeURIComponent(topicId)}`}
                >
                  <span className="min-w-0 font-medium text-slate-900">
                    {title}
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="flex flex-col items-end leading-tight">
                      <strong
                        className={`whitespace-nowrap text-lg font-bold tabular-nums ${color}`}
                      >
                        {count.correct} / {count.total}
                      </strong>
                      <span className="text-xs text-slate-500">
                        {t('exam.correct')}
                      </span>
                    </span>
                    <span className="sr-only">{t('exam.viewTopic')}</span>
                    <ChevronRight
                      className="text-slate-400"
                      size={18}
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        ref={reviewRef}
        tabIndex={-1}
        className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:p-6"
        aria-labelledby="exam-question-review"
      >
        <div>
          <h2 id="exam-question-review" className="text-xl font-bold text-ink">
            {t('exam.questionReview')}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t('exam.reviewDescription')}
          </p>
        </div>
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label={t('exam.reviewFilters')}
        >
          {filters.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              className={`rounded-full border px-3 py-2 text-sm font-semibold ${filter === key ? 'border-teal-700 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              onClick={() => {
                setFilter(key);
                setExpanded(null);
              }}
            >
              {label} ({statusCounts[key]})
            </button>
          ))}
        </div>
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            {t('exam.noReviewQuestions')}
          </p>
        ) : (
          <ol className="mt-4 divide-y divide-slate-100">
            {filtered.map(({ item, index, answer, status }) => {
              const question = item.question;
              const isExpanded = expanded === question.id;
              const correct =
                item.correctAnswer ??
                (item.correctAnswerId
                  ? { answerIds: [item.correctAnswerId] }
                  : undefined);
              const selectedText =
                reviewAnswerText(answer, question, locale) ||
                t('exam.noAnswer');
              const correctText =
                reviewAnswerText(correct, question, locale) ||
                t('exam.answerUnavailable');
              const fullText =
                locale === 'en' && question.textEn
                  ? question.textEn
                  : question.text;
              return (
                <li key={question.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`exam-review-${index}`}
                    className="flex w-full items-start gap-3 py-4 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"
                    onClick={() => setExpanded(isExpanded ? null : question.id)}
                  >
                    <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-sm font-bold text-slate-600">
                      #{index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${statusClass(status)}`}
                        >
                          {labelForStatus(status)}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {topicTitle(question.topic)}
                        </span>
                      </span>
                      <span className="mt-2 block line-clamp-2 font-medium text-ink">
                        {questionPreview(fullText)}
                      </span>
                    </span>
                    <ChevronDown
                      className={`mt-2 shrink-0 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      size={20}
                    />
                  </button>
                  <div
                    id={`exam-review-${index}`}
                    hidden={!isExpanded}
                    className="pb-5 pl-0 sm:pl-12"
                  >
                    {isExpanded && (
                      <>
                        <RichTextContent
                          value={fullText}
                          className="text-slate-800"
                        />
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <div
                            className={`rounded-xl border p-3 ${status === 'incorrect' ? 'border-red-200 bg-red-50 text-red-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}
                          >
                            <p className="text-xs font-bold uppercase tracking-wide">
                              {t('exam.yourAnswer')}
                            </p>
                            <p className="mt-1 break-words">{selectedText}</p>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                            <p className="text-xs font-bold uppercase tracking-wide">
                              {t('exam.correctAnswer')}
                            </p>
                            <p className="mt-1 break-words">{correctText}</p>
                          </div>
                        </div>
                        {(!['hotspot', 'drag_single', 'drag_order'].includes(
                          question.type ?? '',
                        ) ||
                          (question.type === 'drag_order' &&
                            question.interaction?.textOnly)) && (
                          <HistoricalMedia assets={question.media ?? []} />
                        )}
                        <QuestionInput
                          question={question}
                          value={answer ?? {}}
                          mediaID={question.media?.[0]?.id}
                          disabled
                          reveal
                          correctAnswer={correct}
                          onChange={() => undefined}
                        />
                        {(item.explanation || item.explanationEn) && (
                          <div className="mt-4 rounded-xl bg-sky-50 p-4 text-slate-800">
                            <h3 className="mb-1 font-bold">
                              {t('exam.explanation')}
                            </h3>
                            <RichTextContent
                              value={
                                locale === 'en' && item.explanationEn
                                  ? item.explanationEn
                                  : item.explanation
                              }
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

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
import { examsAPI, type ExamQuestion } from './api/exams';
import { APIError } from './api/client';
import { ErrorState, Loading } from './components';
import { HistoricalMedia } from './media';
import { RichTextContent } from './rich-text';
import { ConfirmDialog } from './confirm-dialog';
import { BrandIcon } from './brand';
import { answerIsComplete, QuestionInput } from './question-input';
import type { QuestionAnswer } from './api/types';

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
  const navigate = useNavigate();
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
        <p className="font-bold text-ocean">CATEGORY B PRACTICE EXAM</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          Ready to test your theory?
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-600">
          A focused CBR-style practice exam with the same saved-answer and
          review experience you use across RijFiks.
        </p>
      </header>
      <section className="mt-7 overflow-hidden rounded-3xl border bg-white shadow-sm">
        <div className="grid lg:grid-cols-[1.15fr_.85fr]">
          <div className="p-6 sm:p-8">
            <h2 className="text-2xl font-bold">Practice exam</h2>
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
              <ExamFact icon={<ListChecks />} value="50" label="questions" />
              <ExamFact icon={<Clock3 />} value="30 min" label="timer" />
              <ExamFact
                icon={<CheckCircle2 />}
                value="44"
                label="needed to pass"
              />
            </div>
            {start.error && (
              <div className="mt-5">
                <ErrorState
                  message={
                    start.error instanceof APIError
                      ? start.error.message
                      : 'Exam could not start.'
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
              {start.isPending ? 'Preparing exam…' : 'Start practice exam'}
            </button>
            <p className="mt-3 text-center text-xs text-slate-500">
              Only one unfinished exam can exist at a time.
            </p>
          </div>
          <aside className="bg-sky/50 p-6 sm:p-8">
            <p className="font-bold text-ocean">BEFORE YOU START</p>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              <li>• The 30-minute timer starts immediately.</li>
              <li>• Move between questions; answers save as you go.</li>
              <li>• Flag questions you want to revisit.</li>
              <li>
                • Submit when ready. Unanswered questions count as incorrect.
              </li>
            </ul>
          </aside>
        </div>
      </section>
      <section className="mt-5 rounded-2xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold text-ocean">EXAM HISTORY</p>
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
            View history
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
  const history = useQuery({
    queryKey: ['exam-history'],
    queryFn: examsAPI.history,
  });
  const performance = useQuery({
    queryKey: ['exam-performance'],
    queryFn: examsAPI.performance,
  });
  if (history.isPending || performance.isPending) return <Loading />;
  if (history.error || !history.data || !performance.data)
    return <ErrorState message="Exam history could not be loaded." />;
  return (
    <div className="mx-auto max-w-3xl">
      <p className="font-bold text-ocean">MY EXAMS</p>
      <h1 className="mt-1 text-3xl font-bold">Exam history</h1>
      <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-sky p-4 sm:grid-cols-4">
        <span>{performance.data.totalCompleted} completed</span>
        <span>{performance.data.passed} passed</span>
        <span>{Math.round(performance.data.passRate)}% pass rate</span>
        <span>{Math.round(performance.data.averageScore)}% average</span>
      </div>
      <p className="mt-3 text-sm text-slate-600">
        Practice results are not a guarantee of an actual CBR exam result.
      </p>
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
                  ? 'Passed'
                  : 'Not passed'
                : item.status}
            </strong>
            <span className="ml-3">{item.percentage}%</span>
            <span className="float-right text-sm text-slate-500">
              {new Date(item.startedAt).toLocaleDateString()}
            </span>
          </Link>
        ))}
        {!history.data.length && (
          <p className="rounded-xl bg-slate-100 p-4">No exam attempts yet.</p>
        )}
      </div>
    </div>
  );
}

export function ExamPage() {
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
    if (data && seconds === 0 && !submit.isPending) submitExam();
  }, [data, seconds, submit.isPending, submitExam]);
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
          Resterende tijd <strong>{clock(Math.max(0, seconds))}</strong>
        </p>
        <div className="exam-top-actions">
          <button
            type="button"
            disabled={flag.isPending}
            onClick={() =>
              flag.mutate({
                questionID: question.id,
                flagged: !question.flagged,
              })
            }
            aria-pressed={question.flagged}
            aria-label={
              question.flagged
                ? 'Remove question flag'
                : 'Flag current question'
            }
            className={question.flagged ? 'exam-icon-active' : 'exam-icon'}
          >
            <Flag fill={question.flagged ? 'currentColor' : 'none'} />
          </button>
          <details className="exam-overview">
            <summary aria-label="Open question overview">
              <Grid2X2 />
            </summary>
            <div className="exam-overview-panel" aria-label="Question overview">
              {data.questions.map((item, itemIndex) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setIndex(itemIndex)}
                  aria-label={`Question ${itemIndex + 1}${examQuestionAnswered(item) ? ' answered' : ' unanswered'}${item.flagged ? ' flagged' : ''}`}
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
            onClick={() => setConfirmAction('leave')}
            aria-label="Leave exam"
          >
            <Send />
          </button>
        </div>
      </header>
      <section className="exam-workspace">
        <div className="exam-visual" aria-label="Question media">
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
            <HistoricalMedia assets={question.media ?? []} />
          )}
          {!imageInteractive && !question.media?.length && (
            <div className="exam-visual-placeholder">
              Visual for this question
            </div>
          )}
        </div>
        <div className="exam-question-area">
          <div className="exam-question-number">
            Vraag {index + 1} van {data.totalQuestions}
          </div>
          <div className="exam-prompt">
            <RichTextContent value={question.text} />
          </div>
          {!imageInteractive && (
            <QuestionInput
              question={question}
              value={selected}
              disabled={save.isPending}
              onChange={(answer) =>
                save.mutate({ questionID: question.id, answer })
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
          disabled={index === 0}
        >
          <ChevronLeft /> Vorige
        </button>
        <span>
          Vraag <strong>{index + 1}</strong> van{' '}
          <strong>{data.totalQuestions}</strong>
        </span>
        {index < data.questions.length - 1 ? (
          <button
            type="button"
            className="exam-nav exam-nav-next"
            onClick={() =>
              setIndex(Math.min(data.questions.length - 1, index + 1))
            }
          >
            Volgende <ChevronRight />
          </button>
        ) : (
          <button
            onClick={() => setConfirmAction('submit')}
            disabled={submit.isPending}
            className="exam-nav exam-nav-next"
          >
            Exam afronden
          </button>
        )}
      </footer>
      {submit.error && <ErrorState message="Exam could not be submitted." />}
      <ConfirmDialog
        open={confirmAction === 'leave'}
        title="Leave this exam?"
        description="Your saved answers will remain available until the timer ends. The timer will continue running while you are away."
        confirmLabel="Leave exam"
        cancelLabel="Continue exam"
        danger
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          setConfirmAction(null);
          navigate('/exams/history', { replace: true });
        }}
      />
      <ConfirmDialog
        open={confirmAction === 'submit'}
        title="Submit this exam now?"
        description="You cannot change answers after submission. Unanswered questions count as incorrect."
        confirmLabel="Submit exam"
        cancelLabel="Review answers"
        pending={submit.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => submit.mutate()}
      />
    </main>
  );
}

export function ExamResultsPage() {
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
  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-3xl bg-ink p-7 text-white">
        <p className="font-bold text-sun">EXAM COMPLETE</p>
        <h1 className="text-4xl font-bold">
          {result.passed ? 'Pass' : 'Not passed'}
        </h1>
        <p>
          {result.correctAnswers} correct · {result.incorrectAnswers} incorrect
          · {result.unanswered} unanswered · {result.percentage}%
        </p>
      </div>
      <h2 className="mt-6 text-xl font-bold">Review</h2>
      {result.questions.map((item, i) => (
        <div key={item.question.id} className="mt-3 rounded-xl bg-white p-4">
          <div className="flex gap-2">
            <strong>{i + 1}.</strong>
            <RichTextContent value={item.question.text} />
          </div>
          <div className={item.correct ? 'text-green-700' : 'text-red-700'}>
            <strong>{item.correct ? 'Correct' : 'Incorrect'}</strong>
            <RichTextContent value={item.explanation} />
          </div>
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
        Try another exam
      </Link>
    </div>
  );
}

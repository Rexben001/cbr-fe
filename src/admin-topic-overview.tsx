import { useQueries, useQuery } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, CircleHelp, Clapperboard, Plus, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { adminAPI } from './api/admin';
import { authAPI } from './api/auth';
import { AdminLayout, StatusBadge } from './admin-ui';
import { ErrorState, Loading } from './components';

export function AdminTopicOverviewPage() {
  const { id = '' } = useParams();
  const [search, setSearch] = useState('');
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const topics = useQuery({
    queryKey: ['admin-topics', 'overview'],
    queryFn: adminAPI.topics,
    enabled: me.data?.role === 'admin',
  });
  const lessons = useQuery({
    queryKey: ['admin-lessons', 'topic-overview', id],
    queryFn: () => adminAPI.listLessons({ topic: id, limit: 100 }),
    enabled: me.data?.role === 'admin' && Boolean(id),
  });
  const questions = useQuery({
    queryKey: ['admin-questions', 'topic-overview', id],
    queryFn: () => adminAPI.listQuestions({ topic: id, limit: 250 }),
    enabled: me.data?.role === 'admin' && Boolean(id),
  });
  const scenarios = useQuery({
    queryKey: ['admin-scenarios', 'topic-overview', id],
    queryFn: () => adminAPI.listScenarios({ topic: id, limit: 100 }),
    enabled: me.data?.role === 'admin' && Boolean(id),
  });
  const orderedLessons = useMemo(
    () => [...(lessons.data?.lessons ?? [])].filter((lesson) => lesson.topicId === id).sort((a, b) => a.displayOrder - b.displayOrder),
    [id, lessons.data],
  );
  const practiceQueries = useQueries({
    queries: orderedLessons.map((lesson) => ({
      queryKey: ['admin-lesson-practice', lesson.id],
      queryFn: () => adminAPI.lessonPracticeQuestions(lesson.id),
      enabled: me.data?.role === 'admin',
    })),
  });
  if (me.isPending || topics.isPending || lessons.isPending || questions.isPending || scenarios.isPending)
    return <Loading />;
  if (!me.data || me.data.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const topic = topics.data?.topics.find((item) => item.id === id);
  if (!topic || !lessons.data || !questions.data || !scenarios.data)
    return <ErrorState message="This topic overview could not be loaded." />;

  const questionByID = new Map(questions.data.questions.map((question) => [question.id, question]));
  const linkedIDs = new Set(practiceQueries.flatMap((query) => query.data ?? []));
  const topicQuestions = questions.data.questions.filter((question) => !linkedIDs.has(question.id));
  const matches = (value: string) => value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const visibleLessons = orderedLessons.filter((lesson) => !search.trim() || matches(lesson.title));
  const publishedLessons = orderedLessons.filter((lesson) => lesson.status === 'published').length;
  const publishedQuestions = questions.data.questions.filter((question) => question.status === 'published').length;
  const embeddedQuizzes = orderedLessons.flatMap((lesson) =>
    [...lesson.content.matchAll(/\[\[lesson-quiz:([A-Za-z0-9_-]+)\]\]/g)].map((match) => ({
      id: match[1],
      lesson,
    })),
  );

  return (
    <AdminLayout
      title={topic.titleNl}
      description="Topic workspace: review its ordered lessons, linked practice, questions, scenarios and publication gaps."
      action={<Link className="admin-primary-button" to="/admin/lessons"><Plus size={16} /> Create lesson</Link>}
    >
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link className="admin-secondary-button" to="/admin/topics">← All topics</Link>
        <Link className="admin-secondary-button" to={`/admin/topics/${id}/revisions`}>Revision history</Link>
        <StatusBadge status={topic.status} />
      </div>

      <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Topic content counts">
        <Summary label="Lessons" value={`${publishedLessons}/${orderedLessons.length} published`} icon={<BookOpen size={18} />} />
        <Summary label="Questions" value={`${publishedQuestions}/${questions.data.questions.length} published`} icon={<CircleHelp size={18} />} />
        <Summary label="Scenarios" value={String(scenarios.data.scenarios.length)} icon={<Clapperboard size={18} />} />
        <Summary label="Embedded quizzes" value={String(embeddedQuizzes.length)} icon={<CircleHelp size={18} />} />
        <Summary label="Missing practice" value={String(practiceQueries.filter((query) => query.isSuccess && !query.data?.length).length)} icon={<AlertTriangle size={18} />} />
      </section>

      <section className="admin-card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div><h2 className="text-xl font-bold">Lessons and practice questions</h2><p className="text-sm text-slate-600">In configured lesson order.</p></div>
          <label className="relative min-w-64">
            <Search className="absolute left-3 top-3 text-slate-400" size={17} />
            <span className="sr-only">Search lessons</span>
            <input className="admin-field pl-10" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search lessons" />
          </label>
        </div>
        <ol className="mt-4 space-y-3">
          {visibleLessons.map((lesson) => {
            const index = orderedLessons.findIndex((item) => item.id === lesson.id);
            const practiceQuery = practiceQueries[index];
            const ids = practiceQuery?.data ?? [];
            return (
              <li key={lesson.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-sky font-bold text-ocean">{lesson.displayOrder + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{lesson.title}</h3><StatusBadge status={lesson.status} /></div>
                    <p className="mt-1 text-xs text-slate-500">{ids.length} linked practice {ids.length === 1 ? 'question' : 'questions'} · version {lesson.version}</p>
                  </div>
                  <div className="flex gap-2"><Link className="admin-secondary-button" to={`/lessons/${lesson.id}`}>Preview</Link><Link className="admin-secondary-button" to={`/admin/lessons?lesson=${lesson.id}&topic=${id}&search=${encodeURIComponent(lesson.title)}`}>Edit</Link></div>
                </div>
                {practiceQuery?.isPending ? (
                  <p className="mt-3 border-t pt-3 text-sm text-slate-500">Loading linked practice questions…</p>
                ) : practiceQuery?.error ? (
                  <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-coral">Linked practice questions could not be loaded.</p>
                ) : ids.length ? (
                  <ul className="mt-3 grid gap-2 border-t pt-3 md:grid-cols-2">
                    {ids.map((questionID) => {
                      const question = questionByID.get(questionID);
                      return <li key={questionID} className="rounded-xl bg-slate-50 p-3 text-sm"><strong>{question?.text ?? questionID}</strong>{question && <span className="mt-1 block text-xs text-slate-500">{question.type.replaceAll('_', ' ')} · {question.status}</span>}</li>;
                    })}
                  </ul>
                ) : <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">Missing lesson practice questions</p>}
              </li>
            );
          })}
        </ol>
        {!visibleLessons.length && <p className="py-8 text-center text-slate-500">No lessons match this search.</p>}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ContentList title="Topic-level questions" empty="All topic questions are linked to lessons." items={topicQuestions.map((question) => ({ id: question.id, title: question.text, status: question.status, href: `/admin/questions?question=${question.id}&topic=${id}&search=${encodeURIComponent(question.text.replace(/<[^>]*>/g, '').slice(0, 80))}` }))} createHref={`/admin/questions?topic=${id}&create=1`} />
        <ContentList title="Scenarios" empty="No scenarios are associated with this topic." items={scenarios.data.scenarios.map((scenario) => ({ id: scenario.id, title: scenario.title, status: scenario.status, href: `/admin/scenarios?scenario=${scenario.id}&topic=${id}&search=${encodeURIComponent(scenario.title)}` }))} createHref={`/admin/scenarios?topic=${id}&create=1`} />
      </div>
      <section className="admin-card mt-6">
        <h2 className="text-xl font-bold">Embedded quizzes</h2>
        <p className="mt-2 text-sm text-slate-600">Knowledge checks remain versioned inside their lessons and separate from practice questions.</p>
        {embeddedQuizzes.length ? (
          <ul className="mt-4 divide-y">
            {embeddedQuizzes.map(({ id: quizID, lesson }) => (
              <li key={`${lesson.id}:${quizID}`} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1"><strong>{quizID}</strong><span className="ml-2 text-sm text-slate-500">in {lesson.title}</span></div>
                <Link className="admin-secondary-button" to={`/admin/lessons?lesson=${lesson.id}&topic=${id}&search=${encodeURIComponent(lesson.title)}`}>Open lesson editor</Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No embedded quizzes are referenced by this topic&apos;s lessons.</p>}
      </section>
    </AdminLayout>
  );
}

function Summary({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return <div className="admin-card flex items-center gap-3"><span className="rounded-xl bg-sky p-2 text-ocean">{icon}</span><div><p className="text-xs font-bold uppercase text-slate-500">{label}</p><strong>{value}</strong></div></div>;
}

function ContentList({ title, empty, items, createHref }: { title: string; empty: string; items: Array<{ id: string; title: string; status: import('./api/admin').ContentStatus; href: string }>; createHref: string }) {
  return <section className="admin-card"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2><Link className="admin-secondary-button" to={createHref}><Plus size={15} /> Add</Link></div>{items.length ? <ul className="mt-4 divide-y">{items.map((item) => <li key={item.id} className="flex items-center gap-3 py-3"><Link className="min-w-0 flex-1 truncate font-semibold text-ocean" to={item.href}>{item.title}</Link><StatusBadge status={item.status} /></li>)}</ul> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{empty}</p>}</section>;
}

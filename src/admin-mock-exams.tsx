import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { adminAPI, type AdminMockExam } from './api/admin';
import { authAPI } from './api/auth';
import { AdminLayout } from './admin-ui';
import { ErrorState, Loading } from './components';

export function AdminMockExamsPage() {
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const client = useQueryClient();
  const exams = useQuery({
    queryKey: ['admin-mock-exams'],
    queryFn: adminAPI.mockExams,
    enabled: me.data?.role === 'admin',
  });
  const [draft, setDraft] = useState<AdminMockExam | null>(null);
  const [order, setOrder] = useState('');
  const save = useMutation({
    mutationFn: adminAPI.updateMockExam,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin-mock-exams'] });
      setDraft(null);
    },
  });
  if (me.isPending) return <Loading />;
  if (!me.data || me.data.role !== 'admin')
    return <Navigate to="/dashboard" replace />;
  const choose = (exam: AdminMockExam) => {
    setDraft({ ...exam });
    setOrder(exam.questionIds.join('\n'));
    save.reset();
  };
  return (
    <AdminLayout
      title="Mock exams"
      description="Edit paper settings and question order. Question content, translations and media are managed in Questions."
    >
      {exams.isPending ? (
        <Loading />
      ) : exams.error ? (
        <ErrorState message="Mock exams could not be loaded." />
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {exams.data?.map((exam) => (
            <button
              key={exam.id}
              className="admin-card text-left"
              type="button"
              onClick={() => choose(exam)}
            >
              <strong>{exam.title}</strong>
              <p className="text-sm">
                {exam.id} · {exam.questionCount} questions · {exam.status}
              </p>
            </button>
          ))}
        </div>
      )}
      {draft && (
        <section className="admin-card mt-6 space-y-3">
          <h2 className="text-xl font-bold">{draft.id}</h2>
          <label className="admin-label">
            Dutch title
            <input
              className="admin-field"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label className="admin-label">
            English title
            <input
              className="admin-field"
              value={draft.titleEn}
              onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                'passingScore',
                'durationSeconds',
                'extendedDurationSeconds',
              ] as const
            ).map((field) => (
              <label key={field} className="admin-label">
                {field}
                <input
                  type="number"
                  min="1"
                  className="admin-field"
                  value={draft[field]}
                  onChange={(e) =>
                    setDraft({ ...draft, [field]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
          </div>
          <label className="admin-label">
            Publication status
            <select
              className="admin-field"
              value={draft.status}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  status: e.target.value as AdminMockExam['status'],
                })
              }
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="admin-label">
            Question IDs in order, one per line
            <textarea
              className="admin-field min-h-64 font-mono"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </label>
          <p className="text-sm text-slate-600">
            {order.split('\n').filter((id) => id.trim()).length} questions.
            Existing attempts keep their saved snapshots.
          </p>
          <details>
            <summary className="cursor-pointer font-semibold">
              Open a question for editing or preview
            </summary>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {draft.questionIds.map((id) => (
                <li key={id}>
                  <Link
                    className="text-ocean underline"
                    to={`/admin/questions?question=${encodeURIComponent(id)}&search=${encodeURIComponent(id)}`}
                  >
                    {id}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
          {save.error && (
            <ErrorState message="Exam could not be saved. Check question IDs and settings." />
          )}
          <button
            className="admin-primary-button"
            type="button"
            disabled={save.isPending}
            onClick={() => {
              const ids = order
                .split('\n')
                .map((id) => id.trim())
                .filter(Boolean);
              save.mutate({
                ...draft,
                questionIds: ids,
                questionCount: ids.length,
              });
            }}
          >
            Save exam
          </button>
        </section>
      )}
    </AdminLayout>
  );
}

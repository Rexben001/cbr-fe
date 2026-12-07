import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChangeEvent, useState } from 'react';
import { Download, FileCheck2, Upload } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { adminAPI, QuestionBatch, QuestionImportPreview } from './api/admin';
import { authAPI } from './api/auth';
import { AdminLayout } from './admin-ui';
import { ErrorState, Loading } from './components';

const metricLabel = (value: string) => value.replaceAll('_', ' ');

export function AdminQuestionBankPage() {
  const client = useQueryClient();
  const [filename, setFilename] = useState('');
  const [fileError, setFileError] = useState('');
  const [draftJSON, setDraftJSON] = useState('');
  const [preview, setPreview] = useState<QuestionImportPreview>();
  const user = useQuery({
    queryKey: ['me'],
    queryFn: authAPI.me,
    retry: false,
  });
  const dashboard = useQuery({
    queryKey: ['question-bank-dashboard'],
    queryFn: adminAPI.questionBankDashboard,
    enabled: user.data?.role === 'admin',
  });
  const validate = useMutation({
    mutationFn: adminAPI.previewQuestionImport,
    onSuccess: (value) => {
      setPreview(value);
      setFileError('');
    },
  });
  const importBatch = useMutation({
    mutationFn: adminAPI.importQuestions,
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['question-bank-dashboard'] });
      client.invalidateQueries({ queryKey: ['admin-questions'] });
      setPreview(undefined);
      setFilename('');
      setDraftJSON('');
    },
  });

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setFileError('');
    setPreview(undefined);
    try {
      const parsed = JSON.parse(await file.text()) as
        QuestionBatch | QuestionBatch['questions'];
      const batch: QuestionBatch = Array.isArray(parsed)
        ? { schemaVersion: 1, questions: parsed }
        : { schemaVersion: 1, questions: parsed.questions ?? [] };
      setDraftJSON(JSON.stringify(batch, null, 2));
      validate.mutate(batch);
    } catch {
      setFileError('This file is not valid question-bank JSON.');
    } finally {
      event.target.value = '';
    }
  };

  const revalidateEdits = () => {
    setFileError('');
    try {
      const parsed = JSON.parse(draftJSON) as QuestionBatch;
      validate.mutate({
        schemaVersion: 1,
        questions: parsed.questions ?? [],
      });
    } catch {
      setFileError('The edited JSON is not valid.');
    }
  };

  if (user.isPending || dashboard.isPending) return <Loading />;
  if (!user.data || user.data.role !== 'admin')
    return <Navigate to="/dashboard" replace />;
  if (!dashboard.data)
    return (
      <ErrorState message="Question-bank quality data could not be loaded." />
    );
  const data = dashboard.data;
  return (
    <AdminLayout
      title="Question bank quality"
      description="Validate, import, publish and monitor all seven RijFiks question formats."
      action={
        <Link className="admin-primary-button" to="/admin/questions?create=1">
          New question
        </Link>
      }
    >
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ['All questions', data.total, '/admin/questions'],
          [
            'Published exam',
            data.publishedExamQuestions,
            '/admin/questions?status=published',
          ],
          [
            'Missing translations',
            data.missingTranslations,
            '/admin/questions?quality=translation',
          ],
          [
            'Missing assets',
            data.missingAssets,
            '/admin/questions?quality=asset',
          ],
          [
            'Critical signals',
            data.validationErrors,
            '/admin/questions?quality=error',
          ],
        ].map(([label, count, to]) => (
          <Link
            key={String(label)}
            to={String(to)}
            className="admin-card block"
          >
            <span className="text-sm font-semibold text-slate-500">
              {label}
            </span>
            <strong className="mt-2 block text-3xl text-ink">{count}</strong>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <section className="admin-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">JSON import</h2>
              <p className="mt-1 text-sm text-slate-600">
                Preview first. Critical errors block import. Every imported
                question remains a draft and existing IDs are never overwritten.
              </p>
            </div>
            <label className="admin-primary-button cursor-pointer">
              <Upload size={17} /> Select JSON
              <input
                className="sr-only"
                type="file"
                accept="application/json,.json"
                onChange={selectFile}
              />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <a
              className="admin-secondary-button"
              href={adminAPI.questionSchemaURL}
            >
              <Download size={15} /> JSON schema
            </a>
            <a
              className="admin-secondary-button"
              href="/examples/question-bank-all-types.json"
              download
            >
              <Download size={15} /> Seven-type example
            </a>
            <a
              className="admin-secondary-button"
              href={adminAPI.questionExportURL()}
              download
            >
              <Download size={15} /> Export bank
            </a>
          </div>
          {(filename || validate.isPending) && (
            <p className="mt-4 text-sm text-slate-600">
              {validate.isPending ? 'Validating…' : `Validated ${filename}`}
            </p>
          )}
          {draftJSON && (
            <div className="mt-4">
              <label className="admin-label" htmlFor="question-import-json">
                Review and resolve import data
              </label>
              <textarea
                id="question-import-json"
                value={draftJSON}
                onChange={(event) => setDraftJSON(event.target.value)}
                className="admin-field min-h-64 font-mono text-xs"
                spellCheck={false}
              />
              <button
                type="button"
                className="admin-secondary-button mt-2"
                disabled={validate.isPending}
                onClick={revalidateEdits}
              >
                Revalidate edits
              </button>
            </div>
          )}
          {preview && (
            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <div className="grid grid-cols-4 gap-3 text-center">
                {[
                  ['Items', preview.report.total],
                  ['Valid', preview.report.valid],
                  ['Errors', preview.report.errors],
                  ['Warnings', preview.report.warnings],
                ].map(([label, count]) => (
                  <div key={String(label)}>
                    <strong className="block text-xl">{count}</strong>
                    <span className="text-xs text-slate-500">{label}</span>
                  </div>
                ))}
              </div>
              {preview.report.issues.length > 0 && (
                <ul
                  className="mt-4 max-h-72 space-y-2 overflow-auto"
                  aria-label="Import validation report"
                >
                  {preview.report.issues.map((issue, index) => (
                    <li
                      key={`${issue.questionId}-${issue.code}-${index}`}
                      className={`rounded-lg p-3 text-sm ${issue.severity === 'error' ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'}`}
                    >
                      <strong>
                        {issue.questionId || `Item ${issue.index + 1}`}
                      </strong>{' '}
                      · {issue.message}
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="admin-primary-button mt-4"
                disabled={preview.report.errors > 0 || importBatch.isPending}
                onClick={() =>
                  importBatch.mutate({
                    schemaVersion: 1,
                    questions: preview.questions,
                  })
                }
              >
                <FileCheck2 size={17} />
                {importBatch.isPending
                  ? 'Importing…'
                  : `Import ${preview.report.total} drafts`}
              </button>
            </div>
          )}
          {(fileError || validate.error || importBatch.error) && (
            <div className="mt-4">
              <ErrorState
                message={
                  fileError ||
                  validate.error?.message ||
                  importBatch.error?.message ||
                  'Import failed.'
                }
              />
            </div>
          )}
          {importBatch.isSuccess && (
            <p role="status" className="mt-4 font-semibold text-emerald-700">
              {importBatch.data.imported} draft questions imported.
            </p>
          )}
        </section>

        <section className="admin-card">
          <h2 className="text-lg font-bold">Lifecycle</h2>
          <div className="mt-4 space-y-2">
            {data.byStatus.map((metric) => (
              <Link
                key={metric.key}
                to={`/admin/questions?status=${metric.key}`}
                className="flex items-center justify-between rounded-lg border p-3 hover:bg-slate-50"
              >
                <span className="capitalize">{metricLabel(metric.key)}</span>
                <strong>{metric.count}</strong>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {[
          ['Question types', data.byType, 'type'],
          ['Difficulty', data.byDifficulty, 'difficulty'],
          ['Topics needing content', data.topicsNeedingMoreQuestions, 'topic'],
        ].map(([title, metrics, filter]) => (
          <section key={String(title)} className="admin-card">
            <h2 className="text-lg font-bold">{String(title)}</h2>
            <div className="mt-3 space-y-2">
              {(metrics as typeof data.byType).slice(0, 12).map((metric) => (
                <Link
                  key={metric.key}
                  to={`/admin/questions?${filter}=${encodeURIComponent(metric.key)}`}
                  className="flex justify-between gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"
                >
                  <span className="truncate capitalize">
                    {metric.label || metricLabel(metric.key)}
                  </span>
                  <strong>{metric.count}</strong>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </AdminLayout>
  );
}

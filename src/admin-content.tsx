import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import {
  adminAPI,
  AdminQuestion,
  AdminScenario,
  ContentAction,
} from './api/admin';
import { authAPI } from './api/auth';
import {
  AdminLayout,
  AdminListControls,
  NewItemButton,
  StatusBadge,
  useDebouncedValue,
} from './admin-ui';
import { ErrorState, Loading } from './components';
import { AdminMediaPicker } from './media';
import { RichTextContent, RichTextEditor } from './rich-text';
import { ScenarioEditor } from './scenario-editor';
import { AdminFullscreenPreview } from './admin-preview';
import {
  AdminQuestionInteractionEditor,
  initialInteractiveQuestion,
} from './admin-question-interaction';
import { QuestionInput } from './question-input';
import type { QuestionAnswer } from './api/types';

const questionBlank = (): AdminQuestion => ({
  id: '',
  topicId: '',
  text: '',
  textEn: '',
  difficulty: 'easy',
  type: 'single_choice',
  options: [
    { id: 'a', text: '', textEn: '' },
    { id: 'b', text: '', textEn: '' },
  ],
  correctAnswerId: 'a',
  correctAnswerIds: ['a'],
  interaction: {},
  correctAnswer: { answerIds: ['a'] },
  explanationNl: '',
  explanationEn: '',
  learningObjective: '',
  sourceUrl: '',
  legalArticle: '',
  lastVerifiedAt: '',
  variantGroup: '',
  examEligible: false,
  lessonIds: [],
  mediaIds: [],
  status: 'draft',
  version: 0,
  sourceReference: '',
  flaggedForReview: false,
});
const scenarioBlank = (): AdminScenario => ({
  id: '',
  title: '',
  topicId: '',
  difficulty: 'easy',
  description: '',
  mediaType: 'image',
  mediaId: '',
  questionText: '',
  questionType: 'single_select',
  options: [
    { id: 'a', text: '' },
    { id: 'b', text: '' },
  ],
  correctAnswerIds: ['a'],
  explanation: '',
  examEligible: true,
  status: 'draft',
  version: 0,
  flaggedForReview: false,
});
const transitionedStatus = (action: ContentAction) =>
  action === 'submit-review'
    ? 'in_review'
    : action === 'publish'
      ? 'published'
      : 'archived';

function TopicSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const topics = useQuery({
    queryKey: ['admin-topics'],
    queryFn: adminAPI.topics,
  });
  return (
    <select
      required
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="admin-field"
    >
      <option value="">Choose a topic…</option>
      {topics.data?.topics.map((topic) => (
        <option key={topic.id} value={topic.id}>
          {topic.titleNl}
        </option>
      ))}
    </select>
  );
}

export function AdminQuestionsPage() {
  const pageSize = 25;
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const committedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [topic, setTopic] = useState(searchParams.get('topic') ?? '');
  const [questionType, setQuestionType] = useState(
    searchParams.get('type') ?? '',
  );
  const [difficulty, setDifficulty] = useState(
    searchParams.get('difficulty') ?? '',
  );
  const [quality, setQuality] = useState(searchParams.get('quality') ?? '');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const topics = useQuery({
    queryKey: ['admin-topics'],
    queryFn: adminAPI.topics,
    enabled: me.data?.role === 'admin',
  });
  const questions = useQuery({
    queryKey: [
      'admin-questions',
      committedSearch,
      status,
      topic,
      questionType,
      difficulty,
      quality,
      offset,
    ],
    queryFn: () =>
      adminAPI.listQuestions({
        limit: pageSize,
        offset,
        status: status as import('./api/admin').ContentStatus | '',
        topic,
        search: committedSearch,
        type: questionType as import('./api/types').QuestionType | '',
        difficulty: difficulty as AdminQuestion['difficulty'] | '',
        quality: quality as 'translation' | 'asset' | 'error' | '',
      }),
    placeholderData: (previous) => previous,
    enabled: me.data?.role === 'admin',
  });
  const client = useQueryClient();
  const [item, setItem] = useState(questionBlank());
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (deepLinkApplied.current || !questions.data) return;
    const requestedID = searchParams.get('question');
    const existing = questions.data.questions.find(
      (question) => question.id === requestedID,
    );
    if (existing) {
      setItem(existing);
      setEditorOpen(true);
    } else if (searchParams.get('create') === '1') {
      setItem({ ...questionBlank(), topicId: searchParams.get('topic') ?? '' });
      setEditorOpen(true);
    }
    deepLinkApplied.current = true;
  }, [questions.data, searchParams]);
  const [validation, setValidation] = useState('');
  const save = useMutation({
    mutationFn: () =>
      item.version
        ? adminAPI.updateQuestion(item)
        : adminAPI.createQuestion(item),
    onSuccess: (saved) => {
      client.invalidateQueries({ queryKey: ['admin-questions'] });
      setItem(saved);
      setValidation('');
    },
  });
  const transition = useMutation({
    mutationFn: (action: ContentAction) =>
      adminAPI.transition('questions', item.id, action, item.version),
    onSuccess: (_data, action) => {
      client.invalidateQueries({ queryKey: ['admin-questions'] });
      setItem((value) => ({
        ...value,
        status: transitionedStatus(action),
        version: value.version + 1,
      }));
    },
  });
  const bulkTransition = useMutation({
    mutationFn: (nextStatus: 'in_review' | 'published' | 'archived') =>
      adminAPI.bulkQuestionStatus(selected, nextStatus),
    onSuccess: () => {
      setSelected([]);
      client.invalidateQueries({ queryKey: ['admin-questions'] });
      client.invalidateQueries({ queryKey: ['question-bank-dashboard'] });
    },
  });
  const qualityReport = useQuery({
    queryKey: ['admin-question-validation', item.id, item.version],
    queryFn: () => adminAPI.questionValidation(item.id),
    enabled: editorOpen && item.version > 0,
  });
  if (me.isPending || questions.isPending || topics.isPending)
    return <Loading />;
  if (!me.data || me.data.role !== 'admin')
    return <Navigate to="/dashboard" replace />;
  if (!questions.data || !topics.data)
    return <ErrorState message="Questions could not be loaded." />;
  const selectedCorrectAnswerIDs =
    item.type === 'multiple_choice'
      ? (item.correctAnswerIds ?? [])
      : item.correctAnswerId
        ? [item.correctAnswerId]
        : [];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const usesOptions = [
      'single_choice',
      'multiple_choice',
      'boolean',
    ].includes(item.type);
    const hasValidCorrectAnswer =
      !usesOptions ||
      (item.type === 'multiple_choice'
        ? selectedCorrectAnswerIDs.length > 0
        : selectedCorrectAnswerIDs.length === 1);
    if (
      !item.id ||
      !item.topicId ||
      !item.text ||
      !item.explanationNl ||
      (usesOptions && item.options.some((option) => !option.text)) ||
      !hasValidCorrectAnswer
    ) {
      setValidation(
        item.type === 'multiple_choice'
          ? 'Complete question, explanation, options and at least one correct answer.'
          : 'Complete question, explanation, options and correct answer.',
      );
      return;
    }
    save.mutate();
  };
  return (
    <AdminLayout
      title="Questions"
      description="Compose the complete learner experience with formatted copy, answer choices and reusable media."
      action={
        <NewItemButton
          label="New question"
          onClick={() => {
            setItem(questionBlank());
            setEditorOpen(true);
          }}
        />
      }
    >
      <div className={`mt-6 ${editorOpen ? '' : 'grid gap-6'}`}>
        {!editorOpen && (
          <section className="admin-card max-h-[75vh] overflow-y-auto p-2">
            <AdminListControls
              search={search}
              onSearch={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              status={status}
              onStatus={(value) => {
                setStatus(value);
                setOffset(0);
              }}
              count={questions.data.questions.length}
              offset={offset}
              pageSize={pageSize}
              onPrevious={() =>
                setOffset((value) => Math.max(0, value - pageSize))
              }
              onNext={() => setOffset((value) => value + pageSize)}
            />
            <label className="admin-label px-3 pt-2">
              Topic
              <select
                className="admin-field"
                value={topic}
                onChange={(event) => {
                  setTopic(event.target.value);
                  setOffset(0);
                }}
                aria-label="Filter questions by topic"
              >
                <option value="">All topics</option>
                {topics.data.topics.map((availableTopic) => (
                  <option key={availableTopic.id} value={availableTopic.id}>
                    {availableTopic.titleNl}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 px-3 pb-3 sm:grid-cols-2">
              <label className="admin-label">
                Type
                <select
                  className="admin-field"
                  value={questionType}
                  onChange={(event) => {
                    setQuestionType(event.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">All types</option>
                  <option value="single_choice">Single choice</option>
                  <option value="multiple_choice">Multiple choice</option>
                  <option value="boolean">Yes / no</option>
                  <option value="numeric_input">Numeric input</option>
                  <option value="hotspot">Hotspot</option>
                  <option value="drag_single">Single drag</option>
                  <option value="drag_order">Drag order</option>
                </select>
              </label>
              <label className="admin-label">
                Difficulty
                <select
                  className="admin-field"
                  value={difficulty}
                  onChange={(event) => {
                    setDifficulty(event.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">All difficulties</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label className="admin-label sm:col-span-2">
                Quality signal
                <select
                  className="admin-field"
                  value={quality}
                  onChange={(event) => {
                    setQuality(event.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">All quality states</option>
                  <option value="error">Critical signals</option>
                  <option value="translation">Missing translations</option>
                  <option value="asset">Missing interactive assets</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-y px-3 py-3">
              <Link
                className="admin-secondary-button"
                to="/admin/question-bank"
              >
                Quality dashboard
              </Link>
              <span className="text-xs text-slate-500">
                {selected.length} selected
              </span>
              {selected.length > 0 && (
                <>
                  <button
                    type="button"
                    className="admin-secondary-button"
                    disabled={bulkTransition.isPending}
                    onClick={() => bulkTransition.mutate('in_review')}
                  >
                    Send to review
                  </button>
                  <button
                    type="button"
                    className="admin-secondary-button"
                    disabled={bulkTransition.isPending}
                    onClick={() => bulkTransition.mutate('published')}
                  >
                    Publish
                  </button>
                  <button
                    type="button"
                    className="admin-secondary-button"
                    disabled={bulkTransition.isPending}
                    onClick={() => bulkTransition.mutate('archived')}
                  >
                    Archive
                  </button>
                </>
              )}
            </div>
            {questions.data.questions.map((question) => (
              <div
                key={question.id}
                className={`mb-1 flex items-start gap-3 rounded-xl p-3 ${item.id === question.id ? 'bg-sky ring-1 ring-ocean' : 'hover:bg-slate-50'}`}
              >
                <input
                  type="checkbox"
                  className="mt-1"
                  aria-label={`Select ${question.id}`}
                  checked={selected.includes(question.id)}
                  onChange={() =>
                    setSelected((current) =>
                      current.includes(question.id)
                        ? current.filter((id) => id !== question.id)
                        : [...current, question.id],
                    )
                  }
                />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    setItem(question);
                    setEditorOpen(true);
                  }}
                >
                  <span className="flex gap-2">
                    <strong className="line-clamp-2 flex-1">
                      {question.text.replace(/[#*_]/g, '')}
                    </strong>
                    <StatusBadge status={question.status} />
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {question.topicId} · {question.type.replaceAll('_', ' ')} ·{' '}
                    {question.difficulty} · v{question.version}
                  </span>
                </button>
              </div>
            ))}
            {bulkTransition.error && (
              <div className="p-3">
                <ErrorState message={bulkTransition.error.message} />
              </div>
            )}
            {!questions.data.questions.length && (
              <p className="p-6 text-center text-sm text-slate-500">
                No questions match these filters.
              </p>
            )}
          </section>
        )}
        {editorOpen && (
          <form onSubmit={submit} className="admin-card space-y-5">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h2 className="text-xl font-bold">
                  {item.version ? 'Edit question' : 'Create question'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Formatting and media preview exactly as learners will see
                  them.
                </p>
              </div>
              {item.version > 0 && <StatusBadge status={item.status} />}
              {item.topicId && (
                <Link
                  className="admin-secondary-button"
                  to={`/admin/topics/${item.topicId}`}
                >
                  Back to topic
                </Link>
              )}
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setEditorOpen(false)}
              >
                Back to questions
              </button>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setPreviewOpen(true)}
              >
                Preview
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="admin-label">
                Question ID
                <input
                  required
                  disabled={!!item.version}
                  value={item.id}
                  onChange={(e) => setItem({ ...item, id: e.target.value })}
                  className="admin-field"
                />
              </label>
              <label className="admin-label">
                Topic
                <TopicSelect
                  value={item.topicId}
                  onChange={(topicId) => setItem({ ...item, topicId })}
                />
              </label>
              <label className="admin-label">
                Difficulty
                <select
                  value={item.difficulty}
                  onChange={(e) =>
                    setItem({
                      ...item,
                      difficulty: e.target.value as AdminQuestion['difficulty'],
                    })
                  }
                  className="admin-field"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label className="admin-label">
                Question type
                <select
                  value={item.type}
                  onChange={(e) => {
                    const nextType = e.target.value as AdminQuestion['type'];
                    setItem({
                      ...item,
                      type: nextType,
                      ...initialInteractiveQuestion(nextType),
                    });
                  }}
                  className="admin-field"
                >
                  <option value="single_choice">Single choice</option>
                  <option value="multiple_choice">Multiple choice</option>
                  <option value="boolean">Yes / no</option>
                  <option value="numeric_input">Numeric input</option>
                  <option value="hotspot">Image hotspot</option>
                  <option value="drag_single">Single drag</option>
                  <option value="drag_order">Drag order</option>
                </select>
              </label>
              <label className="admin-label">
                Source / legal reference
                <input
                  value={item.sourceReference}
                  onChange={(e) =>
                    setItem({ ...item, sourceReference: e.target.value })
                  }
                  className="admin-field"
                />
              </label>
              <label className="admin-label">
                Source URL
                <input
                  type="url"
                  value={item.sourceUrl}
                  onChange={(e) =>
                    setItem({ ...item, sourceUrl: e.target.value })
                  }
                  className="admin-field"
                  placeholder="https://wetten.overheid.nl/…"
                />
              </label>
              <label className="admin-label">
                Legal article
                <input
                  value={item.legalArticle}
                  onChange={(e) =>
                    setItem({ ...item, legalArticle: e.target.value })
                  }
                  className="admin-field"
                  placeholder="RVV 1990, article …"
                />
              </label>
              <label className="admin-label">
                Last verified
                <input
                  type="date"
                  value={item.lastVerifiedAt ?? ''}
                  onChange={(e) =>
                    setItem({ ...item, lastVerifiedAt: e.target.value })
                  }
                  className="admin-field"
                />
              </label>
              <label className="admin-label">
                Variant group
                <input
                  value={item.variantGroup}
                  onChange={(e) =>
                    setItem({ ...item, variantGroup: e.target.value })
                  }
                  className="admin-field"
                  placeholder="priority-junction-v1"
                />
              </label>
              <label className="admin-label md:col-span-2">
                Learning objective
                <input
                  value={item.learningObjective}
                  onChange={(e) =>
                    setItem({ ...item, learningObjective: e.target.value })
                  }
                  className="admin-field"
                />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={item.examEligible}
                  onChange={(e) =>
                    setItem({ ...item, examEligible: e.target.checked })
                  }
                />
                Eligible for mock exams
              </label>
            </div>
            <div>
              <label className="admin-label mb-1">
                Question prompt — Dutch
              </label>
              <RichTextEditor
                label="Dutch question prompt"
                minHeight="8rem"
                value={item.text}
                onChange={(text) => setItem({ ...item, text })}
              />
            </div>
            <div>
              <label className="admin-label mb-1">
                Question prompt — English
              </label>
              <RichTextEditor
                label="English question prompt"
                minHeight="8rem"
                value={item.textEn}
                onChange={(textEn) => setItem({ ...item, textEn })}
              />
            </div>
            {['single_choice', 'multiple_choice', 'boolean'].includes(
              item.type,
            ) && (
              <fieldset>
                <div className="flex items-center justify-between">
                  <legend className="admin-label">
                    {item.type === 'multiple_choice'
                      ? 'Answer options — select all correct answers'
                      : 'Answer options — select the correct answer'}
                  </legend>
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() =>
                      setItem({
                        ...item,
                        options: [
                          ...item.options,
                          {
                            id: `option_${crypto.randomUUID().slice(0, 8)}`,
                            text: '',
                            textEn: '',
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="mr-1 inline" size={15} />
                    Add option
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {item.options.map((option, index) => {
                    const isCorrect =
                      item.type === 'multiple_choice'
                        ? (item.correctAnswerIds ?? []).includes(option.id)
                        : item.correctAnswerId === option.id;
                    const toggleCorrect = () => {
                      if (item.type === 'multiple_choice') {
                        const nextCorrectAnswerIds = (
                          item.correctAnswerIds ?? []
                        ).includes(option.id)
                          ? (item.correctAnswerIds ?? []).filter(
                              (id) => id !== option.id,
                            )
                          : [...(item.correctAnswerIds ?? []), option.id];
                        setItem({
                          ...item,
                          correctAnswerIds: nextCorrectAnswerIds,
                          correctAnswerId: nextCorrectAnswerIds[0] ?? '',
                          correctAnswer: {
                            ...(item.correctAnswer ?? {}),
                            answerIds: nextCorrectAnswerIds,
                          },
                        });
                        return;
                      }
                      setItem({
                        ...item,
                        correctAnswerId: option.id,
                        correctAnswerIds: [option.id],
                        correctAnswer: {
                          ...(item.correctAnswer ?? {}),
                          answerIds: [option.id],
                        },
                      });
                    };
                    return (
                      <label
                        key={option.id}
                        className="flex items-center gap-2 rounded-xl border p-3"
                      >
                        <input
                          type={
                            item.type === 'multiple_choice'
                              ? 'checkbox'
                              : 'radio'
                          }
                          name={
                            item.type === 'multiple_choice'
                              ? `correct-${item.id || 'new'}`
                              : 'correct'
                          }
                          checked={isCorrect}
                          onChange={toggleCorrect}
                        />
                        <span className="grid min-w-0 flex-1 gap-2 md:grid-cols-2">
                          <input
                            required
                            value={option.text}
                            onChange={(e) =>
                              setItem({
                                ...item,
                                options: item.options.map((value, position) =>
                                  position === index
                                    ? { ...value, text: e.target.value }
                                    : value,
                                ),
                              })
                            }
                            placeholder={`Dutch option ${index + 1}`}
                            className="min-w-0 rounded-lg border px-3 py-2 outline-none"
                          />
                          <input
                            required
                            value={option.textEn ?? ''}
                            onChange={(e) =>
                              setItem({
                                ...item,
                                options: item.options.map((value, position) =>
                                  position === index
                                    ? { ...value, textEn: e.target.value }
                                    : value,
                                ),
                              })
                            }
                            placeholder={`English option ${index + 1}`}
                            className="min-w-0 rounded-lg border px-3 py-2 outline-none"
                          />
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove option ${index + 1}`}
                          disabled={item.options.length <= 2}
                          onClick={() => {
                            const options = item.options.filter(
                              (_, position) => position !== index,
                            );
                            const nextCorrectAnswerIds = (
                              item.correctAnswerIds ?? []
                            ).filter((answerId) => answerId !== option.id);
                            setItem({
                              ...item,
                              options,
                              correctAnswerIds:
                                item.type === 'multiple_choice'
                                  ? nextCorrectAnswerIds
                                  : nextCorrectAnswerIds.length > 0
                                    ? [nextCorrectAnswerIds[0]]
                                    : [],
                              correctAnswerId:
                                item.type === 'multiple_choice'
                                  ? (nextCorrectAnswerIds[0] ?? '')
                                  : item.correctAnswerId === option.id
                                    ? (options[0]?.id ?? '')
                                    : item.correctAnswerId,
                              correctAnswer: {
                                ...(item.correctAnswer ?? {}),
                                answerIds:
                                  item.type === 'multiple_choice'
                                    ? nextCorrectAnswerIds
                                    : item.correctAnswerId === option.id
                                      ? options[0]?.id
                                        ? [options[0].id]
                                        : []
                                      : (item.correctAnswer?.answerIds ?? []),
                              },
                            });
                          }}
                          className="text-red-700 disabled:opacity-30"
                        >
                          <Trash2 size={17} />
                        </button>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <AdminQuestionInteractionEditor
              question={item}
              onChange={setItem}
            />
            <div>
              <label className="admin-label mb-1">
                Answer explanation — Dutch
              </label>
              <RichTextEditor
                label="Question answer explanation"
                minHeight="8rem"
                value={item.explanationNl}
                onChange={(explanationNl) =>
                  setItem({ ...item, explanationNl })
                }
              />
            </div>
            <div>
              <label className="admin-label mb-1">
                Answer explanation — English
              </label>
              <RichTextEditor
                label="English answer explanation"
                minHeight="8rem"
                value={item.explanationEn}
                onChange={(explanationEn) =>
                  setItem({ ...item, explanationEn })
                }
              />
            </div>
            <details open className="rounded-xl border bg-slate-50 p-4">
              <summary className="cursor-pointer font-bold">
                Live learner preview
              </summary>
              <div className="mt-4 rounded-xl bg-white p-5 shadow-sm">
                <RichTextContent
                  value={item.text || 'Question prompt appears here'}
                />
                <AdminQuestionLearnerPreview question={item} />
              </div>
            </details>
            <AdminMediaPicker
              type="question"
              contentId={item.version ? item.id : ''}
            />
            {item.version > 0 && (
              <section className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold">Quality assurance</h3>
                    <p className="text-sm text-slate-600">
                      Critical errors must be resolved before publication.
                    </p>
                  </div>
                  {qualityReport.data && (
                    <span className="text-sm font-semibold">
                      {qualityReport.data.errors} errors ·{' '}
                      {qualityReport.data.warnings} warnings
                    </span>
                  )}
                </div>
                {qualityReport.isPending && (
                  <p className="mt-3 text-sm text-slate-500">Validating…</p>
                )}
                {qualityReport.data?.issues.length ? (
                  <ul className="mt-3 space-y-2">
                    {qualityReport.data.issues.map((issue, index) => (
                      <li
                        key={`${issue.code}-${index}`}
                        className={`rounded-lg p-3 text-sm ${issue.severity === 'error' ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'}`}
                      >
                        <strong>{issue.field || issue.code}:</strong>{' '}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                ) : qualityReport.data ? (
                  <p className="mt-3 text-sm font-semibold text-emerald-700">
                    No quality issues found.
                  </p>
                ) : null}
              </section>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className="admin-primary-button"
                disabled={save.isPending}
              >
                {save.isPending
                  ? 'Saving…'
                  : item.version
                    ? 'Save changes'
                    : 'Create draft'}
              </button>
              {item.version > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => transition.mutate('submit-review')}
                    className="admin-secondary-button"
                  >
                    Send to review
                  </button>
                  <button
                    type="button"
                    onClick={() => transition.mutate('publish')}
                    className="admin-secondary-button"
                  >
                    Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => transition.mutate('archive')}
                    className="admin-secondary-button"
                  >
                    Archive
                  </button>
                  <Link
                    to={`/admin/questions/${item.id}/revisions`}
                    className="admin-secondary-button"
                  >
                    Revision history
                  </Link>
                </>
              )}
            </div>
            {(validation || save.error || transition.error) && (
              <ErrorState
                message={validation || 'Question could not be saved.'}
              />
            )}
          </form>
        )}
      </div>
      {previewOpen && (
        <AdminFullscreenPreview
          title={item.text || 'Untitled question'}
          content={item.text}
          onClose={() => setPreviewOpen(false)}
        >
          <AdminQuestionLearnerPreview question={item} />
        </AdminFullscreenPreview>
      )}
    </AdminLayout>
  );
}

function AdminQuestionLearnerPreview({
  question,
}: {
  question: AdminQuestion;
}) {
  const [answer, setAnswer] = useState<QuestionAnswer>({});
  const media = useQuery({
    queryKey: ['admin-question-preview-media', question.id, question.version],
    queryFn: () => adminAPI.contentMedia('question', question.id),
    enabled: question.version > 0,
  });
  useEffect(() => setAnswer({}), [question.id, question.type]);
  return (
    <QuestionInput
      question={question}
      value={answer}
      onChange={setAnswer}
      mediaID={media.data?.media.find((asset) => asset.kind !== 'video')?.id}
    />
  );
}

export function AdminScenariosPage() {
  const pageSize = 25;
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const committedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState('');
  const [topic, setTopic] = useState(searchParams.get('topic') ?? '');
  const [offset, setOffset] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const scenarios = useQuery({
    queryKey: ['admin-scenarios', committedSearch, status, topic, offset],
    queryFn: () =>
      adminAPI.listScenarios({
        limit: pageSize,
        offset,
        status: status as import('./api/admin').ContentStatus | '',
        topic,
        search: committedSearch,
      }),
    placeholderData: (previous) => previous,
    enabled: me.data?.role === 'admin',
  });
  const client = useQueryClient();
  const [item, setItem] = useState(scenarioBlank());
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (deepLinkApplied.current || !scenarios.data) return;
    const requestedID = searchParams.get('scenario');
    const existing = scenarios.data.scenarios.find(
      (scenario) => scenario.id === requestedID,
    );
    if (existing) {
      setItem(existing);
      setEditorOpen(true);
    } else if (searchParams.get('create') === '1') {
      setItem({ ...scenarioBlank(), topicId: searchParams.get('topic') ?? '' });
      setEditorOpen(true);
    }
    deepLinkApplied.current = true;
  }, [scenarios.data, searchParams]);
  const [validation, setValidation] = useState('');
  const save = useMutation({
    mutationFn: (value: AdminScenario) =>
      value.version
        ? adminAPI.updateScenario(value)
        : adminAPI.createScenario(value),
    onSuccess: (saved) => {
      client.invalidateQueries({ queryKey: ['admin-scenarios'] });
      setItem(saved);
      setValidation('');
    },
  });
  const transition = useMutation({
    mutationFn: (action: ContentAction) =>
      adminAPI.transition('scenarios', item.id, action, item.version),
    onSuccess: (_data, action) => {
      client.invalidateQueries({ queryKey: ['admin-scenarios'] });
      setItem((value) => ({
        ...value,
        status: transitionedStatus(action),
        version: value.version + 1,
      }));
    },
  });
  if (me.isPending || scenarios.isPending) return <Loading />;
  if (!me.data || me.data.role !== 'admin')
    return <Navigate to="/dashboard" replace />;
  if (!scenarios.data)
    return <ErrorState message="Scenarios could not be loaded." />;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (
      !item.id ||
      !item.title ||
      !item.topicId ||
      !item.mediaId ||
      !item.questionText ||
      !item.explanation ||
      !(item.options?.length ?? 0) ||
      (item.questionType === 'single_select' &&
        item.correctAnswerIds?.length !== 1) ||
      (item.questionType === 'multi_select' &&
        (item.correctAnswerIds?.length ?? 0) < 1)
    ) {
      setValidation(
        'Add a title, topic, media asset, question, answer options, correct answer(s), and explanation.',
      );
      return;
    }
    save.mutate(item);
  };
  return (
    <AdminLayout
      title="Scenarios"
      description="Create the scenario with one media asset, a question, and answer validation."
      action={
        <NewItemButton
          label="New scenario"
          onClick={() => {
            setItem(scenarioBlank());
            setEditorOpen(true);
          }}
        />
      }
    >
      <div className={`mt-6 ${editorOpen ? '' : 'grid gap-6'}`}>
        {!editorOpen && (
          <section className="admin-card max-h-[75vh] overflow-y-auto p-2">
            <AdminListControls
              search={search}
              onSearch={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              status={status}
              onStatus={(value) => {
                setStatus(value);
                setOffset(0);
              }}
              count={scenarios.data.scenarios.length}
              offset={offset}
              pageSize={pageSize}
              onPrevious={() =>
                setOffset((value) => Math.max(0, value - pageSize))
              }
              onNext={() => setOffset((value) => value + pageSize)}
            />
            <label className="admin-label px-3 pt-2">
              Topic
              <input
                className="admin-field"
                value={topic}
                onChange={(event) => {
                  setTopic(event.target.value);
                  setOffset(0);
                }}
                placeholder="Filter by topic ID"
              />
            </label>
            {scenarios.data.scenarios.map((scenario) => (
              <button
                type="button"
                key={scenario.id}
                onClick={() => {
                  setItem(scenario);
                  setEditorOpen(true);
                  setValidation('');
                }}
                className={`mb-1 block w-full rounded-xl p-3 text-left ${item.id === scenario.id ? 'bg-sky ring-1 ring-ocean' : 'hover:bg-slate-50'}`}
              >
                <div className="flex gap-2">
                  <strong className="flex-1">{scenario.title}</strong>
                  <StatusBadge status={scenario.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {scenario.topicId} · v{scenario.version}
                </p>
              </button>
            ))}
          </section>
        )}
        {editorOpen && (
          <form onSubmit={submit} className="admin-card space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h2 className="text-xl font-bold">
                  {item.version ? 'Edit scenario' : 'Create scenario'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Choose one media asset, author the question, and keep the
                  scenario ready for publishing.
                </p>
              </div>
              {item.version > 0 && <StatusBadge status={item.status} />}
              {item.topicId && (
                <Link
                  className="admin-secondary-button"
                  to={`/admin/topics/${item.topicId}`}
                >
                  Back to topic
                </Link>
              )}
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setEditorOpen(false)}
              >
                Back to scenarios
              </button>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setPreviewOpen(true)}
              >
                Preview
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="admin-label">
                Scenario ID
                <input
                  required
                  disabled={!!item.version}
                  value={item.id}
                  onChange={(e) => setItem({ ...item, id: e.target.value })}
                  className="admin-field"
                />
              </label>
              <label className="admin-label">
                Topic
                <TopicSelect
                  value={item.topicId}
                  onChange={(topicId) => setItem({ ...item, topicId })}
                />
              </label>
              <label className="admin-label md:col-span-2">
                Title
                <input
                  required
                  value={item.title}
                  onChange={(e) => setItem({ ...item, title: e.target.value })}
                  className="admin-field"
                />
              </label>
              <label className="admin-label">
                Difficulty
                <select
                  value={item.difficulty}
                  onChange={(event) =>
                    setItem({
                      ...item,
                      difficulty: event.target
                        .value as AdminScenario['difficulty'],
                    })
                  }
                  className="admin-field"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                </select>
              </label>
            </div>
            <ScenarioEditor value={item} onChange={setItem} />
            <AdminMediaPicker
              type="scenario"
              contentId={item.version ? item.id : ''}
            />
            <div className="sticky bottom-3 flex flex-wrap gap-2 rounded-xl border bg-white/95 p-3 shadow-lg backdrop-blur">
              <button
                className="admin-primary-button"
                disabled={save.isPending}
              >
                {save.isPending
                  ? 'Saving…'
                  : item.version
                    ? 'Save changes'
                    : 'Create draft'}
              </button>
              {item.version > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => transition.mutate('submit-review')}
                    className="admin-secondary-button"
                  >
                    Send to review
                  </button>
                  <button
                    type="button"
                    onClick={() => transition.mutate('publish')}
                    className="admin-secondary-button"
                  >
                    Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => transition.mutate('archive')}
                    className="admin-secondary-button"
                  >
                    Archive
                  </button>
                  <Link
                    to={`/admin/scenarios/${item.id}/revisions`}
                    className="admin-secondary-button"
                  >
                    Revision history
                  </Link>
                </>
              )}
            </div>
            {(validation || save.error || transition.error) && (
              <ErrorState
                message={validation || 'Scenario could not be saved.'}
              />
            )}
          </form>
        )}
      </div>
      {previewOpen && (
        <AdminFullscreenPreview
          title={item.title || 'Untitled scenario'}
          content={item.questionText || item.description || ''}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </AdminLayout>
  );
}

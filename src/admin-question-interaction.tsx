import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Circle, Redo2, Square, Trash2, Triangle, Undo2 } from 'lucide-react';
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type SetStateAction,
} from 'react';
import { adminAPI, type AdminQuestion } from './api/admin';
import type {
  CorrectQuestionAnswer,
  InteractiveRegion,
  QuestionInteraction,
} from './api/types';

type Snapshot = {
  interaction: QuestionInteraction;
  correctAnswer: CorrectQuestionAnswer;
};

const snapshot = (question: AdminQuestion): Snapshot => ({
  interaction: structuredClone(question.interaction ?? {}),
  correctAnswer: structuredClone(question.correctAnswer ?? {}),
});

const regionStyle = (region: InteractiveRegion): CSSProperties => {
  if (region.shape === 'polygon')
    return {
      inset: 0,
      clipPath: `polygon(${(region.points ?? []).map((point) => `${point.x * 100}% ${point.y * 100}%`).join(',')})`,
    };
  const radius = region.radius ?? 0;
  return {
    left: `${((region.x ?? 0) - (region.shape === 'circle' ? radius : 0)) * 100}%`,
    top: `${((region.y ?? 0) - (region.shape === 'circle' ? radius : 0)) * 100}%`,
    width: `${(region.shape === 'circle' ? radius * 2 : (region.width ?? 0)) * 100}%`,
    height: `${(region.shape === 'circle' ? radius * 2 : (region.height ?? 0)) * 100}%`,
    borderRadius: region.shape === 'circle' ? '9999px' : '0.5rem',
  };
};

const newRegion = (
  shape: InteractiveRegion['shape'],
  index: number,
): InteractiveRegion => {
  const id = `region_${crypto.randomUUID().slice(0, 8)}`;
  if (shape === 'circle')
    return { id, label: `Area ${index}`, shape, x: 0.5, y: 0.5, radius: 0.12 };
  if (shape === 'polygon')
    return {
      id,
      label: `Area ${index}`,
      shape,
      points: [
        { x: 0.35, y: 0.65 },
        { x: 0.5, y: 0.35 },
        { x: 0.65, y: 0.65 },
      ],
    };
  return {
    id,
    label: `Area ${index}`,
    shape,
    x: 0.35,
    y: 0.35,
    width: 0.3,
    height: 0.25,
  };
};

export function initialInteractiveQuestion(
  type: AdminQuestion['type'],
): Pick<
  AdminQuestion,
  | 'options'
  | 'correctAnswerId'
  | 'correctAnswerIds'
  | 'interaction'
  | 'correctAnswer'
> {
  if (type === 'single_choice' || type === 'multiple_choice')
    return {
      options: [
        { id: 'a', text: '' },
        { id: 'b', text: '' },
      ],
      correctAnswerId: 'a',
      correctAnswerIds: ['a'],
      interaction: {},
      correctAnswer: { answerIds: ['a'] },
    };
  if (type === 'boolean')
    return {
      options: [
        { id: 'yes', text: 'Yes' },
        { id: 'no', text: 'No' },
      ],
      correctAnswerId: 'yes',
      correctAnswerIds: ['yes'],
      interaction: {},
      correctAnswer: { answerIds: ['yes'] },
    };
  if (type === 'numeric_input')
    return {
      options: [],
      correctAnswerId: '',
      correctAnswerIds: [],
      interaction: { unit: 'km/h' },
      correctAnswer: { numericValue: 0, tolerance: 0 },
    };
  if (type === 'hotspot') {
    const region = newRegion('rectangle', 1);
    return {
      options: [],
      correctAnswerId: '',
      correctAnswerIds: [],
      interaction: { regions: [region] },
      correctAnswer: { regionId: region.id },
    };
  }
  if (type === 'drag_single') {
    const zones = [
      newRegion('rectangle', 1),
      { ...newRegion('rectangle', 2), x: 0.65 },
    ];
    return {
      options: [],
      correctAnswerId: '',
      correctAnswerIds: [],
      interaction: { zones },
      correctAnswer: { zoneId: zones[0].id },
    };
  }
  const zones = [newRegion('circle', 1), { ...newRegion('circle', 2), x: 0.7 }];
  const markers = [
    { id: 'marker_1', label: '1' },
    { id: 'marker_2', label: '2' },
  ];
  return {
    options: [],
    correctAnswerId: '',
    correctAnswerIds: [],
    interaction: { zones, markers },
    correctAnswer: {
      placements: markers.map((marker, index) => ({
        markerId: marker.id,
        zoneId: zones[index].id,
      })),
    },
  };
}

export function AdminQuestionInteractionEditor({
  question,
  onChange,
  mediaID,
}: {
  question: AdminQuestion;
  onChange: (question: AdminQuestion) => void;
  mediaID?: string;
}) {
  const imageInteractive = ['hotspot', 'drag_single', 'drag_order'].includes(
    question.type,
  );
  const interactive = question.type === 'numeric_input' || imageInteractive;
  const choiceAssets = useQuery({
    queryKey: ['option-image-assets'],
    queryFn: () => adminAPI.media({ status: 'available', kind: 'image' }),
    enabled: ['single_choice', 'multiple_choice', 'boolean'].includes(
      question.type,
    ),
    retry: false,
  });
  const client = useQueryClient();
  const media = useQuery({
    queryKey: ['interactive-editor-media', question.id, mediaID],
    queryFn: async () =>
      mediaID
        ? { media: [await adminAPI.getMedia(mediaID)] }
        : adminAPI.contentMedia('question', question.id),
    enabled: interactive && Boolean(mediaID || question.version),
  });
  const scenarios = useQuery({
    queryKey: ['interactive-editor-scenarios'],
    queryFn: adminAPI.scenarios,
    enabled: imageInteractive && question.version > 0,
  });
  const reuseScenario = useMutation({
    mutationFn: async (scenarioMediaID: string) => {
      const current = await adminAPI.contentMedia('question', question.id);
      const ids = [
        scenarioMediaID,
        ...current.media
          .map((asset) => asset.id)
          .filter((id) => id !== scenarioMediaID),
      ];
      await adminAPI.setContentMedia('question', question.id, ids);
    },
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ['interactive-editor-media', question.id],
      });
      client.invalidateQueries({
        queryKey: ['content-media-admin', 'question', question.id],
      });
    },
  });
  const [undo, setUndo] = useState<Snapshot[]>([]);
  const [redo, setRedo] = useState<Snapshot[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | {
        id: string;
        startX: number;
        startY: number;
        original: InteractiveRegion;
        resizing: boolean;
        pointIndex?: number;
      }
    | undefined
  >(undefined);
  useEffect(() => {
    setUndo([]);
    setRedo([]);
  }, [question.id, question.type]);

  const apply = (next: Snapshot, remember = true) => {
    if (remember)
      setUndo((history) => [...history.slice(-29), snapshot(question)]);
    setRedo([]);
    onChange({ ...question, ...next });
  };
  const historyMove = (
    from: Snapshot[],
    setFrom: (value: Snapshot[]) => void,
    setTo: Dispatch<SetStateAction<Snapshot[]>>,
  ) => {
    const next = from.at(-1);
    if (!next) return;
    setTo((history) => [...history, snapshot(question)]);
    setFrom(from.slice(0, -1));
    onChange({ ...question, ...next });
  };
  if (['single_choice', 'multiple_choice', 'boolean'].includes(question.type)) {
    return (
      <section className="grid gap-3 rounded-xl border bg-slate-50 p-4">
        {question.type === 'multiple_choice' && (
          <label className="admin-label">
            Maximum selections (leave empty for no limit)
            <input
              type="number"
              min="1"
              max={question.options.length}
              className="admin-field"
              value={question.interaction?.maxSelections ?? ''}
              onChange={(event) =>
                apply({
                  interaction: {
                    ...question.interaction,
                    maxSelections: event.target.value
                      ? Number(event.target.value)
                      : undefined,
                  },
                  correctAnswer: question.correctAnswer ?? {},
                })
              }
            />
          </label>
        )}
        {question.options.map((option) => (
          <label key={option.id} className="admin-label">
            Image for {option.text || option.id}
            <select
              className="admin-field"
              value={question.interaction?.optionMedia?.[option.id] ?? ''}
              onChange={(event) => {
                const optionMedia = { ...question.interaction?.optionMedia };
                if (event.target.value)
                  optionMedia[option.id] = event.target.value;
                else delete optionMedia[option.id];
                apply({
                  interaction: { ...question.interaction, optionMedia },
                  correctAnswer: question.correctAnswer ?? {},
                });
              }}
            >
              <option value="">Text only</option>
              {(choiceAssets.data?.media ?? []).map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.altText || asset.id}
                </option>
              ))}
            </select>
          </label>
        ))}
        {choiceAssets.isError && (
          <p role="alert">Option images could not be loaded.</p>
        )}
      </section>
    );
  }
  if (question.type === 'numeric_input') {
    const range =
      question.correctAnswer?.minimum !== undefined ||
      question.correctAnswer?.maximum !== undefined;
    return (
      <section className="rounded-xl border bg-slate-50 p-4">
        <h3 className="font-bold">Numeric answer</h3>
        <label className="admin-label mt-3">
          Answer mode
          <select
            className="admin-field"
            value={range ? 'range' : 'value'}
            onChange={(event) =>
              apply({
                interaction: question.interaction ?? {},
                correctAnswer:
                  event.target.value === 'range'
                    ? { minimum: 0, maximum: 0 }
                    : { numericValue: 0, tolerance: 0 },
              })
            }
          >
            <option value="value">Exact value or tolerance</option>
            <option value="range">Accepted range</option>
          </select>
        </label>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {range ? (
            <>
              {(['minimum', 'maximum'] as const).map((field) => (
                <label className="admin-label" key={field}>
                  {field === 'minimum' ? 'Minimum' : 'Maximum'}
                  <input
                    type="number"
                    step="any"
                    className="admin-field"
                    value={question.correctAnswer?.[field] ?? ''}
                    onChange={(event) =>
                      apply({
                        interaction: question.interaction ?? {},
                        correctAnswer: {
                          ...question.correctAnswer,
                          [field]:
                            event.target.value === ''
                              ? undefined
                              : Number(event.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </>
          ) : (
            <>
              <label className="admin-label">
                Correct value
                <input
                  type="number"
                  step="any"
                  className="admin-field"
                  value={question.correctAnswer?.numericValue ?? ''}
                  onChange={(event) =>
                    apply({
                      interaction: question.interaction ?? {},
                      correctAnswer: {
                        ...(question.correctAnswer ?? {}),
                        numericValue: Number(event.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="admin-label">
                Accepted tolerance
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="admin-field"
                  value={question.correctAnswer?.tolerance ?? 0}
                  onChange={(event) =>
                    apply({
                      interaction: question.interaction ?? {},
                      correctAnswer: {
                        ...(question.correctAnswer ?? {}),
                        tolerance: Number(event.target.value),
                      },
                    })
                  }
                />
              </label>
            </>
          )}
          <label className="admin-label">
            Unit
            <input
              className="admin-field"
              value={question.interaction?.unit ?? ''}
              onChange={(event) =>
                apply({
                  interaction: {
                    ...(question.interaction ?? {}),
                    unit: event.target.value,
                  },
                  correctAnswer: question.correctAnswer ?? {},
                })
              }
              placeholder="km/h"
            />
          </label>
        </div>
      </section>
    );
  }
  if (!['hotspot', 'drag_single', 'drag_order'].includes(question.type))
    return null;

  const key = question.type === 'hotspot' ? 'regions' : 'zones';
  const regions = question.interaction?.[key] ?? [];
  const replaceRegions = (next: InteractiveRegion[], remember = true) =>
    apply(
      {
        interaction: { ...(question.interaction ?? {}), [key]: next },
        correctAnswer: question.correctAnswer ?? {},
      },
      remember,
    );
  const updateRegion = (
    id: string,
    update: Partial<InteractiveRegion>,
    remember = true,
  ) =>
    replaceRegions(
      regions.map((region) =>
        region.id === id ? { ...region, ...update } : region,
      ),
      remember,
    );
  const beginDrag = (
    event: PointerEvent,
    region: InteractiveRegion,
    resizing: boolean,
    pointIndex?: number,
  ) => {
    event.stopPropagation();
    drag.current = {
      id: region.id,
      startX: event.clientX,
      startY: event.clientY,
      original: structuredClone(region),
      resizing,
      pointIndex,
    };
    setUndo((history) => [...history.slice(-29), snapshot(question)]);
    setRedo([]);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent) => {
    const active = drag.current;
    const bounds = stage.current?.getBoundingClientRect();
    if (!active || !bounds) return;
    const dx = (event.clientX - active.startX) / bounds.width;
    const dy = (event.clientY - active.startY) / bounds.height;
    const region = active.original;
    if (active.pointIndex !== undefined) {
      updateRegion(
        active.id,
        {
          points: region.points?.map((point, index) =>
            index === active.pointIndex
              ? {
                  x: Math.max(0, Math.min(1, point.x + dx)),
                  y: Math.max(0, Math.min(1, point.y + dy)),
                }
              : point,
          ),
        },
        false,
      );
      return;
    }
    if (active.resizing) {
      if (region.shape === 'circle')
        updateRegion(
          active.id,
          {
            radius: Math.max(
              0.04,
              Math.min(0.4, (region.radius ?? 0.1) + Math.max(dx, dy)),
            ),
          },
          false,
        );
      else if (region.shape === 'rectangle')
        updateRegion(
          active.id,
          {
            width: Math.max(
              0.05,
              Math.min(1 - (region.x ?? 0), (region.width ?? 0.2) + dx),
            ),
            height: Math.max(
              0.05,
              Math.min(1 - (region.y ?? 0), (region.height ?? 0.2) + dy),
            ),
          },
          false,
        );
      return;
    }
    if (region.shape === 'polygon')
      updateRegion(
        active.id,
        {
          points: region.points?.map((point) => ({
            x: Math.max(0, Math.min(1, point.x + dx)),
            y: Math.max(0, Math.min(1, point.y + dy)),
          })),
        },
        false,
      );
    else
      updateRegion(
        active.id,
        {
          x: Math.max(
            region.shape === 'circle' ? (region.radius ?? 0) : 0,
            Math.min(
              1 -
                (region.shape === 'circle'
                  ? (region.radius ?? 0)
                  : (region.width ?? 0)),
              (region.x ?? 0) + dx,
            ),
          ),
          y: Math.max(
            region.shape === 'circle' ? (region.radius ?? 0) : 0,
            Math.min(
              1 -
                (region.shape === 'circle'
                  ? (region.radius ?? 0)
                  : (region.height ?? 0)),
              (region.y ?? 0) + dy,
            ),
          ),
        },
        false,
      );
  };
  const nudgeRegion = (
    event: KeyboardEvent,
    region: InteractiveRegion,
    pointIndex?: number,
  ) => {
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-0.01, 0],
      ArrowRight: [0.01, 0],
      ArrowUp: [0, -0.01],
      ArrowDown: [0, 0.01],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const [dx, dy] = offset;
    if (region.shape === 'polygon') {
      updateRegion(region.id, {
        points: region.points?.map((point, index) =>
          pointIndex === undefined || pointIndex === index
            ? {
                x: Math.max(0, Math.min(1, point.x + dx)),
                y: Math.max(0, Math.min(1, point.y + dy)),
              }
            : point,
        ),
      });
      return;
    }
    const horizontalInset =
      region.shape === 'circle' ? (region.radius ?? 0) : 0;
    const verticalInset = horizontalInset;
    const maxX =
      1 -
      (region.shape === 'circle' ? (region.radius ?? 0) : (region.width ?? 0));
    const maxY =
      1 -
      (region.shape === 'circle' ? (region.radius ?? 0) : (region.height ?? 0));
    updateRegion(region.id, {
      x: Math.max(horizontalInset, Math.min(maxX, (region.x ?? 0) + dx)),
      y: Math.max(verticalInset, Math.min(maxY, (region.y ?? 0) + dy)),
    });
  };
  const resizeRegion = (region: InteractiveRegion, delta: number) => {
    if (region.shape === 'polygon') return;
    if (region.shape === 'circle') {
      const maxRadius = Math.min(
        region.x ?? 0.5,
        region.y ?? 0.5,
        1 - (region.x ?? 0.5),
        1 - (region.y ?? 0.5),
        0.4,
      );
      updateRegion(region.id, {
        radius: Math.max(
          0.04,
          Math.min(maxRadius, (region.radius ?? 0.1) + delta),
        ),
      });
      return;
    }
    updateRegion(region.id, {
      width: Math.max(
        0.05,
        Math.min(1 - (region.x ?? 0), (region.width ?? 0.2) + delta),
      ),
      height: Math.max(
        0.05,
        Math.min(1 - (region.y ?? 0), (region.height ?? 0.2) + delta),
      ),
    });
  };
  const image = media.data?.media.find((asset) => asset.kind !== 'video');
  return (
    <section className="rounded-xl border bg-slate-50 p-4">
      {question.type === 'drag_order' && (
        <label className="mb-4 flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={Boolean(question.interaction?.textOnly)}
            onChange={(event) =>
              apply({
                interaction: {
                  ...question.interaction,
                  textOnly: event.target.checked,
                },
                correctAnswer: question.correctAnswer ?? {},
              })
            }
          />
          Text-only ordering (no image required)
        </label>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold">Interactive image regions</h3>
          <p className="text-sm text-slate-600">
            Drag regions to move them. Drag the lower-right handle to resize.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="wysiwyg-tool"
            aria-label="Undo region edit"
            disabled={!undo.length}
            onClick={() => historyMove(undo, setUndo, setRedo)}
          >
            <Undo2 />
          </button>
          <button
            type="button"
            className="wysiwyg-tool"
            aria-label="Redo region edit"
            disabled={!redo.length}
            onClick={() => historyMove(redo, setRedo, setUndo)}
          >
            <Redo2 />
          </button>
        </div>
      </div>
      {question.version > 0 && (
        <label className="admin-label mt-4 max-w-xl">
          Reuse a scenario image
          <select
            className="admin-field"
            value=""
            disabled={reuseScenario.isPending}
            onChange={(event) => {
              if (event.target.value) reuseScenario.mutate(event.target.value);
            }}
          >
            <option value="">Choose a scenario…</option>
            {(scenarios.data?.scenarios ?? [])
              .filter((scenario) => scenario.mediaId)
              .map((scenario) => (
                <option key={scenario.id} value={scenario.mediaId}>
                  {scenario.title}
                </option>
              ))}
          </select>
        </label>
      )}
      {reuseScenario.isSuccess && (
        <p role="status" className="mt-2 text-sm text-emerald-700">
          Scenario image attached. Position regions on the updated image.
        </p>
      )}
      {reuseScenario.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Scenario image could not be attached.
        </p>
      )}
      {question.type === 'drag_order' &&
      question.interaction?.textOnly ? null : !mediaID && !question.version ? (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm">
          Save the question draft, attach an image below, then return here to
          draw regions.
        </p>
      ) : media.isPending ? (
        <p className="mt-4 text-sm">Loading attached image…</p>
      ) : !image ? (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm">
          Attach an image to this question before positioning regions.
        </p>
      ) : (
        <div
          ref={stage}
          className="relative mt-4 touch-none overflow-hidden rounded-xl bg-slate-200"
        >
          <img
            src={image.url}
            alt={image.altText || 'Interactive question image'}
            className="block h-auto w-full select-none"
            draggable={false}
          />
          {regions.map((region) => (
            <Fragment key={region.id}>
              <button
                type="button"
                style={regionStyle(region)}
                className="absolute cursor-move border-2 border-sun bg-yellow-300/30 text-xs font-black text-ink ring-1 ring-black/20"
                aria-label={`Move ${region.label || region.id}`}
                onKeyDown={(event) => nudgeRegion(event, region)}
                onPointerDown={(event) => beginDrag(event, region, false)}
                onPointerMove={moveDrag}
                onPointerUp={() => {
                  drag.current = undefined;
                }}
              >
                <span className="rounded bg-white/90 px-1">{region.label}</span>
                {region.shape !== 'polygon' && (
                  <span
                    aria-label={`Resize ${region.label}`}
                    className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize rounded-tl bg-sun"
                    onPointerDown={(event) => beginDrag(event, region, true)}
                  />
                )}
              </button>
              {region.shape === 'polygon' &&
                region.points?.map((point, pointIndex) => (
                  <button
                    type="button"
                    key={`${region.id}-${pointIndex}`}
                    aria-label={`Move ${region.label || region.id} point ${pointIndex + 1}`}
                    className="absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-white bg-ocean shadow"
                    style={{
                      left: `${point.x * 100}%`,
                      top: `${point.y * 100}%`,
                    }}
                    onKeyDown={(event) =>
                      nudgeRegion(event, region, pointIndex)
                    }
                    onPointerDown={(event) =>
                      beginDrag(event, region, false, pointIndex)
                    }
                    onPointerMove={moveDrag}
                    onPointerUp={() => {
                      drag.current = undefined;
                    }}
                  />
                ))}
            </Fragment>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="admin-secondary-button"
          onClick={() =>
            replaceRegions([
              ...regions,
              newRegion('rectangle', regions.length + 1),
            ])
          }
        >
          <Square size={15} /> Rectangle
        </button>
        <button
          type="button"
          className="admin-secondary-button"
          onClick={() =>
            replaceRegions([
              ...regions,
              newRegion('circle', regions.length + 1),
            ])
          }
        >
          <Circle size={15} /> Circle
        </button>
        <button
          type="button"
          className="admin-secondary-button"
          onClick={() =>
            replaceRegions([
              ...regions,
              newRegion('polygon', regions.length + 1),
            ])
          }
        >
          <Triangle size={15} /> Polygon
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {regions.map((region) => (
          <div
            key={region.id}
            className="grid items-center gap-2 rounded-xl border bg-white p-3 sm:grid-cols-[1fr_auto_auto]"
          >
            <input
              aria-label={`Label for ${region.id}`}
              className="admin-field mt-0"
              value={region.label ?? ''}
              onChange={(event) =>
                updateRegion(region.id, { label: event.target.value })
              }
            />
            {question.type !== 'drag_order' && (
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="radio"
                  name={`correct-${question.id}`}
                  checked={
                    (question.type === 'hotspot'
                      ? question.correctAnswer?.regionId
                      : question.correctAnswer?.zoneId) === region.id
                  }
                  onChange={() =>
                    apply({
                      interaction: question.interaction ?? {},
                      correctAnswer:
                        question.type === 'hotspot'
                          ? {
                              ...(question.correctAnswer ?? {}),
                              regionId: region.id,
                            }
                          : {
                              ...(question.correctAnswer ?? {}),
                              zoneId: region.id,
                            },
                    })
                  }
                />{' '}
                Correct
              </label>
            )}
            {region.shape !== 'polygon' && (
              <div
                className="flex gap-1"
                aria-label={`Resize ${region.label || region.id}`}
              >
                <button
                  type="button"
                  className="wysiwyg-tool"
                  aria-label={`Make ${region.label || region.id} smaller`}
                  onClick={() => resizeRegion(region, -0.02)}
                >
                  −
                </button>
                <button
                  type="button"
                  className="wysiwyg-tool"
                  aria-label={`Make ${region.label || region.id} larger`}
                  onClick={() => resizeRegion(region, 0.02)}
                >
                  +
                </button>
              </div>
            )}
            <button
              type="button"
              className="wysiwyg-tool text-red-700"
              aria-label={`Delete ${region.label}`}
              onClick={() =>
                replaceRegions(regions.filter((item) => item.id !== region.id))
              }
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {question.type === 'drag_order' && (
        <MarkerAssignments
          question={question}
          onChange={(interaction, correctAnswer) =>
            apply({ interaction, correctAnswer })
          }
        />
      )}
    </section>
  );
}

function MarkerAssignments({
  question,
  onChange,
}: {
  question: AdminQuestion;
  onChange: (
    interaction: QuestionInteraction,
    correct: CorrectQuestionAnswer,
  ) => void;
}) {
  const markers = question.interaction?.markers ?? [];
  const zones = question.interaction?.zones ?? [];
  const placements = question.correctAnswer?.placements ?? [];
  const updateMarker = (index: number, label: string) =>
    onChange(
      {
        ...(question.interaction ?? {}),
        markers: markers.map((marker, itemIndex) =>
          itemIndex === index ? { ...marker, label } : marker,
        ),
      },
      question.correctAnswer ?? {},
    );
  return (
    <div className="mt-5 border-t pt-4">
      <div className="flex items-center justify-between">
        <h4 className="font-bold">Numbered markers and destinations</h4>
        <button
          type="button"
          className="admin-secondary-button"
          onClick={() => {
            const id = `marker_${crypto.randomUUID().slice(0, 8)}`;
            onChange(
              {
                ...(question.interaction ?? {}),
                markers: [
                  ...markers,
                  { id, label: String(markers.length + 1) },
                ],
              },
              {
                ...(question.correctAnswer ?? {}),
                placements: [
                  ...placements,
                  {
                    markerId: id,
                    zoneId:
                      zones.find(
                        (zone) =>
                          !placements.some(
                            (placement) => placement.zoneId === zone.id,
                          ),
                      )?.id ?? '',
                  },
                ],
              },
            );
          }}
        >
          Add marker
        </button>
      </div>
      {markers.map((marker, index) => (
        <div
          key={marker.id}
          className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            className="admin-field mt-0"
            value={marker.label}
            onChange={(event) => updateMarker(index, event.target.value)}
            aria-label={`Marker ${index + 1} label`}
          />
          <select
            className="admin-field mt-0"
            aria-label={`Marker ${index + 1} destination`}
            value={
              placements.find((placement) => placement.markerId === marker.id)
                ?.zoneId ?? ''
            }
            onChange={(event) =>
              onChange(question.interaction ?? {}, {
                ...(question.correctAnswer ?? {}),
                placements: [
                  ...placements.filter(
                    (placement) =>
                      placement.markerId !== marker.id &&
                      placement.zoneId !== event.target.value,
                  ),
                  { markerId: marker.id, zoneId: event.target.value },
                ],
              })
            }
          >
            <option value="">Choose destination…</option>
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.label || zone.id}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="wysiwyg-tool text-red-700"
            aria-label={`Delete marker ${index + 1}`}
            onClick={() =>
              onChange(
                {
                  ...(question.interaction ?? {}),
                  markers: markers.filter((item) => item.id !== marker.id),
                },
                {
                  ...(question.correctAnswer ?? {}),
                  placements: placements.filter(
                    (placement) => placement.markerId !== marker.id,
                  ),
                },
              )
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}

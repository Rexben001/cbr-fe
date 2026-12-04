import { useQuery } from '@tanstack/react-query';
import { Check, Delete, Grip, RotateCcw } from 'lucide-react';
import {
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { learningAPI } from './api/learning';
import type {
  CorrectQuestionAnswer,
  InteractiveRegion,
  QuestionAnswer,
  QuestionInteraction,
  QuestionType,
} from './api/types';

export type InteractiveQuestion = {
  id: string;
  type?: QuestionType;
  options: Array<{ id: string; text: string }>;
  interaction?: QuestionInteraction;
};

export function answerIsEmpty(answer: QuestionAnswer | undefined) {
  return (
    !answer ||
    (!answer.answerIds?.length &&
      answer.numericValue === undefined &&
      !answer.point &&
      !answer.zoneId &&
      !answer.placements?.length)
  );
}

export function answerIsComplete(
  question: InteractiveQuestion,
  answer: QuestionAnswer | undefined,
) {
  if (answerIsEmpty(answer)) return false;
  if (question.type !== 'drag_order') return true;
  const markers = question.interaction?.markers ?? [];
  const placements = answer?.placements ?? [];
  return (
    markers.length > 0 &&
    placements.length === markers.length &&
    new Set(placements.map((placement) => placement.markerId)).size ===
      markers.length &&
    new Set(placements.map((placement) => placement.zoneId)).size ===
      markers.length
  );
}

function regionStyle(region: InteractiveRegion): CSSProperties {
  if (region.shape === 'polygon') {
    return {
      inset: 0,
      clipPath: `polygon(${(region.points ?? []).map((point) => `${point.x * 100}% ${point.y * 100}%`).join(',')})`,
    };
  }
  const radius = region.radius ?? 0;
  return {
    left: `${((region.x ?? 0) - (region.shape === 'circle' ? radius : 0)) * 100}%`,
    top: `${((region.y ?? 0) - (region.shape === 'circle' ? radius : 0)) * 100}%`,
    width: `${(region.shape === 'circle' ? radius * 2 : (region.width ?? 0)) * 100}%`,
    height: `${(region.shape === 'circle' ? radius * 2 : (region.height ?? 0)) * 100}%`,
    borderRadius: region.shape === 'circle' ? '9999px' : '0.5rem',
  };
}

function MediaStage({
  contentID,
  mediaID,
  children,
  onPoint,
  point,
}: {
  contentID: string;
  mediaID?: string;
  children?: React.ReactNode;
  onPoint?: (point: { x: number; y: number }) => void;
  point?: { x: number; y: number };
}) {
  const media = useQuery({
    queryKey: ['interactive-question-media', contentID, mediaID],
    queryFn: async () => {
      if (mediaID) return (await learningAPI.mediaAccess(mediaID)).media;
      const assets = await learningAPI.contentMedia('question', contentID);
      return assets.find((asset) => asset.kind !== 'video') ?? null;
    },
    retry: false,
  });
  const selectPoint = (event: PointerEvent<HTMLDivElement>) => {
    if (!onPoint) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    onPoint({
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    });
  };
  const movePoint = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onPoint || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const current = point ?? { x: 0.5, y: 0.5 };
    const step = event.shiftKey ? 0.05 : 0.01;
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const [dx, dy] = offsets[event.key];
    onPoint({
      x: Math.max(0, Math.min(1, current.x + dx)),
      y: Math.max(0, Math.min(1, current.y + dy)),
    });
  };
  if (media.isPending)
    return (
      <div className="aspect-video animate-pulse rounded-2xl bg-slate-100" />
    );
  if (!media.data)
    return (
      <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        This interactive question needs an attached image.
      </p>
    );
  return (
    <div
      className="relative mx-auto max-w-4xl touch-manipulation overflow-hidden rounded-2xl bg-slate-100"
      onPointerUp={selectPoint}
      onKeyDown={movePoint}
      tabIndex={onPoint ? 0 : undefined}
      role={onPoint ? 'application' : undefined}
      aria-label={
        onPoint
          ? 'Interactive image. Click or use arrow keys to position your answer.'
          : undefined
      }
    >
      <img
        src={media.data.url}
        alt={media.data.altText || 'Question illustration'}
        className="block h-auto w-full select-none"
        draggable={false}
      />
      <div className="absolute inset-0">{children}</div>
    </div>
  );
}

function ZoneOverlay({
  zones,
  activeZone,
  labels,
  correctLabels,
  onSelect,
  onDropMarker,
}: {
  zones: InteractiveRegion[];
  activeZone?: string;
  labels?: Record<string, string>;
  correctLabels?: Record<string, string>;
  onSelect: (zoneID: string) => void;
  onDropMarker?: (zoneID: string, markerID: string) => void;
}) {
  return zones.map((zone) => (
    <button
      type="button"
      key={zone.id}
      style={regionStyle(zone)}
      className={`absolute grid place-items-center border-2 border-dashed p-1 text-center text-sm font-black transition ${correctLabels?.[zone.id] ? 'border-emerald-500 bg-emerald-300/45 text-emerald-950' : activeZone === zone.id || labels?.[zone.id] ? 'border-sun bg-yellow-300/45 text-ink' : 'border-white bg-ocean/15 text-white hover:bg-ocean/25'}`}
      aria-label={`Place answer in ${zone.label || zone.id}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(zone.id);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const markerID = event.dataTransfer.getData('text/marker-id');
        if (markerID) onDropMarker?.(zone.id, markerID);
      }}
    >
      <span>
        {labels?.[zone.id] ?? (activeZone === zone.id ? <Check /> : zone.label)}
      </span>
      {correctLabels?.[zone.id] &&
        correctLabels[zone.id] !== labels?.[zone.id] && (
          <span className="mt-1 rounded bg-white/90 px-1 text-[10px] uppercase tracking-wide text-emerald-800">
            Correct: {correctLabels[zone.id]}
          </span>
        )}
    </button>
  ));
}

export function QuestionInput({
  question,
  value = {},
  onChange,
  disabled = false,
  mediaID,
  reveal = false,
  correctAnswer,
}: {
  question: InteractiveQuestion;
  value?: QuestionAnswer;
  onChange: (answer: QuestionAnswer) => void;
  disabled?: boolean;
  mediaID?: string;
  reveal?: boolean;
  correctAnswer?: CorrectQuestionAnswer;
}) {
  const type = question.type ?? 'single_choice';
  const config = question.interaction ?? {};
  const [selectedMarker, setSelectedMarker] = useState('');
  const choice = (id: string) => {
    if (disabled) return;
    const current = value.answerIds ?? [];
    onChange({
      answerIds:
        type === 'multiple_choice'
          ? current.includes(id)
            ? current.filter((answerID) => answerID !== id)
            : [...current, id]
          : [id],
    });
  };

  if (
    type === 'single_choice' ||
    type === 'multiple_choice' ||
    type === 'boolean'
  ) {
    return (
      <div
        className="mt-4 grid gap-3"
        role={type === 'multiple_choice' ? 'group' : 'radiogroup'}
        aria-label="Answer choices"
      >
        {question.options.map((option, index) => {
          const active = value.answerIds?.includes(option.id) ?? false;
          const correct =
            reveal && correctAnswer?.answerIds?.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => choice(option.id)}
              aria-pressed={active}
              className={`flex min-h-14 items-center gap-3 rounded-xl border-2 p-3 text-left transition sm:p-4 ${correct ? 'border-emerald-500 bg-emerald-50' : active ? 'border-ocean bg-sky' : 'border-slate-200 hover:border-teal-300'} disabled:cursor-default`}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border bg-white text-sm font-bold text-ocean">
                {type === 'boolean'
                  ? index === 0
                    ? '✓'
                    : '×'
                  : String.fromCharCode(65 + index)}
              </span>
              <span>{option.text}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (type === 'numeric_input') {
    const display =
      value.numericValue === undefined ? '' : String(value.numericValue);
    const setDisplay = (next: string) => {
      if (disabled) return;
      if (!next || next === '-' || next === '.') {
        onChange({});
        return;
      }
      const number = Number(next);
      if (Number.isFinite(number)) onChange({ numericValue: number });
    };
    return (
      <div className="mx-auto mt-5 max-w-xs">
        <label className="block text-sm font-bold">
          Numeric answer
          <span className="mt-2 flex overflow-hidden rounded-xl border-2 border-slate-300 bg-white focus-within:border-ocean">
            <input
              inputMode="decimal"
              value={display}
              disabled={disabled}
              onChange={(event) => setDisplay(event.target.value)}
              className="min-w-0 flex-1 p-4 text-center text-2xl font-black outline-none"
            />
            {config.unit && (
              <span className="grid place-items-center bg-slate-100 px-4 font-bold">
                {config.unit}
              </span>
            )}
          </span>
        </label>
        <div
          className="mt-3 grid grid-cols-3 gap-2"
          aria-label="Numeric keypad"
        >
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map(
            (key) => (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => setDisplay(display + key)}
                className="rounded-xl border bg-white p-3 text-lg font-bold hover:bg-sky"
              >
                {key}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Delete digit"
            disabled={disabled}
            onClick={() => setDisplay(display.slice(0, -1))}
            className="grid place-items-center rounded-xl border bg-white p-3 hover:bg-sky"
          >
            <Delete size={19} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({})}
            className="col-span-3 inline-flex items-center justify-center gap-2 rounded-xl border p-2 text-sm font-bold"
          >
            <RotateCcw size={15} /> Clear
          </button>
        </div>
      </div>
    );
  }

  if (type === 'hotspot') {
    return (
      <div className="mt-5">
        <p className="mb-2 text-sm text-slate-600">
          Select the correct place in the image. You can change it before
          submitting.
        </p>
        <MediaStage
          contentID={question.id}
          mediaID={mediaID}
          onPoint={disabled ? undefined : (point) => onChange({ point })}
          point={value.point}
        >
          {reveal &&
            (config.regions ?? [])
              .filter((region) => region.id === correctAnswer?.regionId)
              .map((region) => (
                <span
                  key={region.id}
                  style={regionStyle(region)}
                  className="pointer-events-none absolute border-4 border-emerald-500 bg-emerald-300/20"
                />
              ))}
          {value.point && (
            <span
              aria-label="Selected location"
              className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-sun shadow-lg"
              style={{
                left: `${value.point.x * 100}%`,
                top: `${value.point.y * 100}%`,
              }}
            />
          )}
        </MediaStage>
      </div>
    );
  }

  if (type === 'drag_single') {
    return (
      <div className="mt-5">
        <p className="mb-2 flex items-center gap-2 text-sm text-slate-600">
          <span
            draggable={!disabled}
            onDragStart={(event: DragEvent) =>
              event.dataTransfer.setData('text/marker-id', 'check')
            }
            className="inline-grid h-9 w-9 cursor-grab place-items-center rounded-full bg-sun text-ink"
          >
            <Check />
          </span>{' '}
          Drag the checkmark, or tap a drop zone.
        </p>
        <MediaStage contentID={question.id} mediaID={mediaID}>
          <ZoneOverlay
            zones={config.zones ?? []}
            activeZone={value.zoneId}
            correctLabels={
              reveal && correctAnswer?.zoneId
                ? { [correctAnswer.zoneId]: 'Checkmark' }
                : undefined
            }
            onSelect={(zoneId) => !disabled && onChange({ zoneId })}
            onDropMarker={(zoneId) => !disabled && onChange({ zoneId })}
          />
        </MediaStage>
      </div>
    );
  }

  const placements = value.placements ?? [];
  const labels = Object.fromEntries(
    placements.map((placement) => [
      placement.zoneId,
      config.markers?.find((marker) => marker.id === placement.markerId)
        ?.label ?? placement.markerId,
    ]),
  );
  const correctLabels = reveal
    ? Object.fromEntries(
        (correctAnswer?.placements ?? []).map((placement) => [
          placement.zoneId,
          config.markers?.find((marker) => marker.id === placement.markerId)
            ?.label ?? placement.markerId,
        ]),
      )
    : undefined;
  const place = (zoneId: string, markerId = selectedMarker) => {
    if (disabled || !markerId) return;
    onChange({
      placements: [
        ...placements.filter(
          (placement) =>
            placement.markerId !== markerId && placement.zoneId !== zoneId,
        ),
        { markerId, zoneId },
      ],
    });
    setSelectedMarker('');
  };
  return (
    <div className="mt-5">
      <div className="mb-3 flex flex-wrap gap-2" aria-label="Draggable markers">
        {(config.markers ?? []).map((marker) => (
          <button
            key={marker.id}
            type="button"
            draggable={!disabled}
            disabled={disabled}
            onDragStart={(event) =>
              event.dataTransfer.setData('text/marker-id', marker.id)
            }
            onClick={() => setSelectedMarker(marker.id)}
            aria-pressed={selectedMarker === marker.id}
            className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2 font-black ${selectedMarker === marker.id ? 'border-ocean bg-sky' : 'bg-white'}`}
          >
            <Grip size={16} />
            {marker.label}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({})}
          className="rounded-xl border px-3 text-sm font-bold"
        >
          Reset
        </button>
      </div>
      <p className="mb-2 text-sm text-slate-600">
        Drag each marker, or select a marker and then tap its destination.
      </p>
      <MediaStage contentID={question.id} mediaID={mediaID}>
        <ZoneOverlay
          zones={config.zones ?? []}
          labels={labels}
          correctLabels={correctLabels}
          onSelect={place}
          onDropMarker={(zoneID, markerID) => place(zoneID, markerID)}
        />
      </MediaStage>
    </div>
  );
}

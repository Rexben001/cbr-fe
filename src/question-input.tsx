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
import { useTranslation } from './i18n';
import type {
  CorrectQuestionAnswer,
  InteractiveRegion,
  QuestionAnswer,
  QuestionInteraction,
  QuestionDefinition,
  QuestionType,
} from './api/types';

export type InteractiveQuestion = {
  id: string;
  type?: QuestionType;
  options: Array<{ id: string; text: string; textEn?: string }>;
  interaction?: QuestionInteraction;
};

function normalizedQuestion(question: InteractiveQuestion): QuestionDefinition {
  const options = question.options ?? [];
  const interaction = question.interaction ?? {};
  switch (question.type) {
    case 'multiple_choice':
      return { type: question.type, options, interaction };
    case 'numeric_input':
      return { type: question.type, options, interaction };
    case 'hotspot':
      return { type: question.type, options, interaction };
    case 'drag_single':
    case 'drag_order':
      return { type: question.type, options, interaction };
    case 'boolean':
      return { type: question.type, options, interaction };
    default:
      return { type: 'single_choice', options, interaction };
  }
}

function OptionImage({ mediaID, alt }: { mediaID: string; alt: string }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const media = useQuery({
    queryKey: ['media-access', mediaID],
    queryFn: () => learningAPI.mediaAccess(mediaID),
    retry: false,
  });
  if (media.isPending)
    return (
      <span
        className="inline-block h-12 w-12 animate-pulse rounded bg-slate-100"
        aria-label={t('common.loading')}
      />
    );
  if (!media.data || failed || media.data.media.kind === 'video')
    return (
      <span role="status" className="text-sm text-amber-800">
        {t('media.loadError')}
      </span>
    );
  return (
    <img
      src={media.data.media.url}
      alt={alt}
      onError={() => setFailed(true)}
      className="max-h-24 max-w-32 object-contain"
    />
  );
}

function NumericAnswer({
  value,
  disabled,
  unit,
  onChange,
}: {
  value?: number;
  disabled: boolean;
  unit?: string;
  onChange: (answer: QuestionAnswer) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value === undefined ? '' : String(value));
  const setDisplay = (next: string) => {
    if (disabled || !/^-?\d*(?:[.,]\d*)?$/.test(next)) return;
    setDraft(next);
    const normalized = next.replace(',', '.');
    if (
      !normalized ||
      normalized === '-' ||
      normalized === '.' ||
      normalized === '-.'
    ) {
      onChange({});
      return;
    }
    const number = Number(normalized);
    if (Number.isFinite(number)) onChange({ numericValue: number });
  };
  return (
    <div className="mx-auto mt-5 max-w-xs">
      <label className="block text-sm font-bold">
        {t('question.numeric')}
        <span className="mt-2 flex overflow-hidden rounded-xl border-2 border-slate-300 bg-white focus-within:border-ocean">
          <input
            inputMode="decimal"
            value={draft}
            disabled={disabled}
            onChange={(event) => setDisplay(event.target.value)}
            className="min-w-0 flex-1 p-4 text-center text-2xl font-black outline-none"
          />
          {unit && (
            <span className="grid place-items-center bg-slate-100 px-4 font-bold">
              {unit}
            </span>
          )}
        </span>
      </label>
      <div
        className="mt-3 grid grid-cols-3 gap-2"
        aria-label={t('question.keypad')}
      >
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => setDisplay(draft + key)}
            className="rounded-xl border bg-white p-3 text-lg font-bold hover:bg-sky"
          >
            {key}
          </button>
        ))}
        <button
          type="button"
          aria-label={t('question.deleteDigit')}
          disabled={disabled}
          onClick={() => setDisplay(draft.slice(0, -1))}
          className="grid place-items-center rounded-xl border bg-white p-3 hover:bg-sky"
        >
          <Delete size={19} />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setDisplay('')}
          className="col-span-3 inline-flex items-center justify-center gap-2 rounded-xl border p-2 text-sm font-bold"
        >
          <RotateCcw size={15} /> {t('question.clear')}
        </button>
      </div>
    </div>
  );
}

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
  const { t } = useTranslation();
  const [failedURL, setFailedURL] = useState('');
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
    if (!bounds.width || !bounds.height) return;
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
  if (
    !media.data ||
    failedURL === media.data.url ||
    media.data.kind === 'video'
  )
    return (
      <p
        role="alert"
        className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
      >
        {t('question.imageMissing')}
      </p>
    );
  return (
    <div
      className="relative mx-auto max-w-4xl touch-manipulation overflow-hidden rounded-2xl bg-slate-100"
      onPointerUp={selectPoint}
      onKeyDown={movePoint}
      tabIndex={onPoint ? 0 : undefined}
      role={onPoint ? 'application' : undefined}
      aria-label={onPoint ? t('question.imageControls') : undefined}
    >
      <img
        src={media.data.url}
        alt={media.data.altText || t('question.illustration')}
        onError={() => setFailedURL(media.data!.url)}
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
  const { t } = useTranslation();
  return zones.map((zone) => (
    <button
      type="button"
      key={zone.id}
      style={regionStyle(zone)}
      className={`absolute grid place-items-center border-2 border-dashed p-1 text-center text-sm font-black transition ${correctLabels?.[zone.id] ? 'border-emerald-500 bg-emerald-300/45 text-emerald-950' : activeZone === zone.id || labels?.[zone.id] ? 'border-sun bg-yellow-300/45 text-ink' : 'border-white bg-ocean/15 text-white hover:bg-ocean/25'}`}
      aria-label={t('question.zone', { zone: zone.label || zone.id })}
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
            {t('question.correct', { answer: correctLabels[zone.id] })}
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
  const { t, locale } = useTranslation();
  const { type, interaction: config } = normalizedQuestion(question);
  const [selectedMarker, setSelectedMarker] = useState('');
  const choice = (id: string) => {
    if (disabled) return;
    const current = value.answerIds ?? [];
    if (
      type === 'multiple_choice' &&
      !current.includes(id) &&
      config.maxSelections &&
      current.length >= config.maxSelections
    )
      return;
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
      <fieldset className="mt-4 grid gap-3">
        <legend className="text-sm font-semibold text-slate-600">
          {type === 'multiple_choice'
            ? t('question.selectMultiple')
            : t('question.selectOne')}
        </legend>
        {type === 'multiple_choice' && Boolean(config.maxSelections) && (
          <p className="text-sm text-slate-600">
            {t('question.limit', { count: config.maxSelections! })}
          </p>
        )}
        {question.options.map((option, index) => {
          const active = value.answerIds?.includes(option.id) ?? false;
          const correct =
            reveal && correctAnswer?.answerIds?.includes(option.id);
          return (
            <label
              key={option.id}
              className={`flex min-h-14 items-center gap-3 rounded-xl border-2 p-3 text-left transition sm:p-4 ${correct ? 'border-emerald-500 bg-emerald-50' : reveal && active ? 'border-red-500 bg-red-50' : active ? 'border-ocean bg-sky' : 'border-slate-200 hover:border-teal-300'}`}
            >
              <input
                type={type === 'multiple_choice' ? 'checkbox' : 'radio'}
                name={`question-${question.id}`}
                checked={active}
                disabled={
                  disabled ||
                  Boolean(
                    type === 'multiple_choice' &&
                    !active &&
                    config.maxSelections &&
                    (value.answerIds?.length ?? 0) >= config.maxSelections,
                  )
                }
                onChange={() => choice(option.id)}
                className="h-5 w-5 accent-ocean"
              />
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border bg-white text-sm font-bold text-ocean">
                {type === 'boolean'
                  ? index === 0
                    ? '✓'
                    : '×'
                  : String.fromCharCode(65 + index)}
              </span>
              <span>
                {locale === 'en' && option.textEn ? option.textEn : option.text}
              </span>
              {config.optionMedia?.[option.id] && (
                <OptionImage
                  key={config.optionMedia[option.id]}
                  mediaID={config.optionMedia[option.id]}
                  alt=""
                />
              )}
            </label>
          );
        })}
      </fieldset>
    );
  }

  if (type === 'numeric_input') {
    return (
      <>
        <NumericAnswer
          key={question.id}
          value={value.numericValue}
          disabled={disabled}
          unit={config.unit}
          onChange={onChange}
        />
        {reveal && correctAnswer && (
          <p className="mt-3 font-semibold text-emerald-800">
            {t('question.correctNumeric', {
              answer:
                correctAnswer.minimum !== undefined &&
                correctAnswer.maximum !== undefined
                  ? `${correctAnswer.minimum}–${correctAnswer.maximum}${config.unit ? ` ${config.unit}` : ''}`
                  : `${correctAnswer.numericValue ?? '—'}${correctAnswer.tolerance ? ` ± ${correctAnswer.tolerance}` : ''}${config.unit ? ` ${config.unit}` : ''}`,
            })}
          </p>
        )}
      </>
    );
  }

  if (type === 'hotspot') {
    return (
      <div className="mt-5">
        <p className="mb-2 text-sm text-slate-600">{t('question.hotspot')}</p>
        <MediaStage
          contentID={question.id}
          mediaID={mediaID}
          onPoint={disabled ? undefined : (point) => onChange({ point })}
          point={value.point}
        >
          {reveal &&
            (correctAnswer?.region
              ? [correctAnswer.region]
              : (config.regions ?? [])
            )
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
              aria-label={t('question.selectedLocation')}
              className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-sun shadow-lg"
              style={{
                left: `${value.point.x * 100}%`,
                top: `${value.point.y * 100}%`,
              }}
            />
          )}
        </MediaStage>
        {config.accessibleRegions?.length ? (
          <div
            className="mt-3 flex flex-wrap gap-2"
            role="group"
            aria-label={t('question.imageControls')}
          >
            {config.accessibleRegions.map((region) => (
              <button
                key={region.id}
                type="button"
                className="rounded-xl border border-ocean px-4 py-2 font-semibold"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    point: {
                      x: (region.x ?? 0) + (region.width ?? 0) / 2,
                      y: (region.y ?? 0) + (region.height ?? 0) / 2,
                    },
                  })
                }
              >
                {region.label || region.id}
              </button>
            ))}
          </div>
        ) : null}
        {reveal && correctAnswer?.region && (
          <p className="mt-2 font-semibold text-emerald-800">
            {t('question.correct', {
              answer: correctAnswer.region.label || correctAnswer.region.id,
            })}
          </p>
        )}
        {value.point && (
          <p className="mt-2 text-sm text-slate-600" aria-live="polite">
            {t('question.position', {
              x: Math.round(value.point.x * 100),
              y: Math.round(value.point.y * 100),
            })}
          </p>
        )}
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
          {t('question.dragSingle')}
        </p>
        <MediaStage contentID={question.id} mediaID={mediaID}>
          <ZoneOverlay
            zones={config.zones ?? []}
            activeZone={value.zoneId}
            correctLabels={
              reveal && correctAnswer?.zoneId
                ? { [correctAnswer.zoneId]: t('question.checkmark') }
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
      <div
        className="mb-3 flex flex-wrap gap-2"
        aria-label={t('question.markers')}
      >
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
          {t('question.reset')}
        </button>
      </div>
      <p className="mb-2 text-sm text-slate-600">{t('question.dragOrder')}</p>
      {config.textOnly ? (
        <div className="grid gap-2">
          {(config.zones ?? []).map((zone, index) => (
            <button
              key={zone.id}
              type="button"
              disabled={disabled}
              onClick={() => place(zone.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                place(zone.id, event.dataTransfer.getData('text/marker-id'));
              }}
              className="min-h-12 rounded-xl border-2 border-slate-300 bg-white p-3 text-left"
            >
              {zone.label || String(index + 1)}: {labels[zone.id] ?? '—'}
              {correctLabels?.[zone.id] && (
                <span className="ml-2 text-emerald-700">
                  {t('question.correct', { answer: correctLabels[zone.id] })}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <MediaStage contentID={question.id} mediaID={mediaID}>
          <ZoneOverlay
            zones={config.zones ?? []}
            labels={labels}
            correctLabels={correctLabels}
            onSelect={place}
            onDropMarker={(zoneID, markerID) => place(zoneID, markerID)}
          />
        </MediaStage>
      )}
    </div>
  );
}

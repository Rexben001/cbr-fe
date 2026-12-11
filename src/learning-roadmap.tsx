import { useQueries, useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  Gamepad2,
  LayoutList,
  Lock,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { authAPI } from './api/auth';
import { learningAPI } from './api/learning';
import type { Lesson, Topic } from './api/types';
import { ErrorState, Loading } from './components';
import './learning-roadmap.css';
import { useTranslation } from './i18n';

const AdventureRoadmap = lazy(() =>
  import('./adventure-roadmap').then((module) => ({
    default: module.AdventureRoadmap,
  })),
);
export type RoadmapMode = 'classic' | 'adventure';
export type RoadmapStop = {
  topic: Topic;
  lessons: Lesson[];
  done: number;
  status: 'complete' | 'current' | 'available' | 'locked';
  nextLesson?: Lesson;
  lessonStates: Record<string, { completed: boolean; unlocked: boolean }>;
  checkpointPending: boolean;
};

export function roadmapModeKey(userID: string) {
  return `rijfiks.roadmap-mode.${userID}`;
}
export function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function ClassicRoadmap({
  stops,
  selectedTopicID,
  onSelect,
}: {
  stops: RoadmapStop[];
  selectedTopicID: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      className="classic-roadmap"
      aria-label={`${t('roadmap.classic')} ${t('roadmap.title')}`}
    >
      <ol>
        {stops.map((stop, index) => {
          const selected = stop.topic.id === selectedTopicID;
          const locked = stop.status === 'locked';
          return (
            <li
              key={stop.topic.id}
              className={`classic-stop classic-${stop.status}`}
            >
              <span className="classic-line" aria-hidden="true" />
              <button
                type="button"
                disabled={locked}
                aria-expanded={selected && !locked}
                onClick={() => onSelect(stop.topic.id)}
                className="classic-topic-button"
              >
                <span className="classic-index">
                  {stop.status === 'complete' ? (
                    <Check size={19} />
                  ) : locked ? (
                    <Lock size={17} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="classic-copy">
                  <strong>{stop.topic.title}</strong>
                  <small>
                    {stop.done} {t('common.of')} {stop.lessons.length}{' '}
                    {t('topic.lessons').toLowerCase()} ·{' '}
                    {stop.checkpointPending
                      ? t('roadmap.checkpointRequired')
                      : stop.status === 'complete'
                        ? t('common.completed')
                        : stop.status === 'current'
                          ? t('roadmap.current')
                          : locked
                            ? t('roadmap.locked')
                            : t('roadmap.available')}
                  </small>
                </span>
                <span className="classic-progress">
                  <i
                    style={{
                      width: `${stop.lessons.length ? (stop.done / stop.lessons.length) * 100 : 0}%`,
                    }}
                  />
                </span>
                <ChevronDown size={19} />
              </button>
              {selected && !locked && (
                <div className="classic-lessons">
                  <p>{stop.topic.description}</p>
                  <div>
                    {stop.lessons.map((lesson) => {
                      const isNext = lesson.id === stop.nextLesson?.id;
                      const state = stop.lessonStates[lesson.id];
                      return state?.unlocked || state?.completed ? (
                        <Link
                          key={lesson.id}
                          to={`/lessons/${lesson.id}`}
                          className={isNext ? 'next' : ''}
                        >
                          <span>
                            {state.completed ? (
                              <Check size={15} />
                            ) : isNext ? (
                              <Play size={15} />
                            ) : (
                              <BookOpen size={15} />
                            )}
                          </span>
                          {lesson.title}
                          {isNext && <small>{t('home.continue')}</small>}
                        </Link>
                      ) : (
                        <span key={lesson.id} className="classic-locked-lesson">
                          <Lock size={14} />
                          {lesson.title}
                        </span>
                      );
                    })}
                  </div>
                  {stop.checkpointPending && (
                    <Link
                      className="classic-checkpoint"
                      to={`/topics/${stop.topic.id}/checkpoint`}
                    >
                      <Flag size={16} /> {t('roadmap.takeCheckpoint')}
                    </Link>
                  )}
                  <Link
                    className="classic-open-topic"
                    to={`/topics/${stop.topic.id}`}
                  >
                    {t('roadmap.openTopic')} <ChevronRight size={16} />
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Link to="/exams" className="classic-exam">
        <Flag size={20} />
        <span>
          <strong>{t('roadmap.final')}</strong>
          <small>{t('roadmap.finalDetail')}</small>
        </span>
        <ChevronRight size={18} />
      </Link>
    </section>
  );
}

export function LearningRoadmap() {
  const { t } = useTranslation();
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const path = useQuery({
    queryKey: ['learning-path'],
    queryFn: authAPI.learningPath,
    retry: false,
  });
  const topics = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
  });
  const lessonQueries = useQueries({
    queries: (topics.data ?? []).map((topic) => ({
      queryKey: ['lessons', topic.id],
      queryFn: () => learningAPI.listLessons(topic.id),
    })),
  });
  const [mode, setMode] = useState<RoadmapMode>('classic');
  const [modeLoaded, setModeLoaded] = useState(false);
  const [selectedTopicID, setSelectedTopicID] = useState('');
  const webGL = useMemo(supportsWebGL, []);
  useEffect(() => {
    if (modeLoaded || me.isPending) return;
    const saved = localStorage.getItem(roadmapModeKey(me.data?.id ?? 'guest'));
    setMode(saved === 'adventure' && webGL ? 'adventure' : 'classic');
    setModeLoaded(true);
  }, [me.data?.id, me.isPending, modeLoaded, webGL]);
  if (
    path.isPending ||
    topics.isPending ||
    lessonQueries.some((query) => query.isPending)
  )
    return <Loading />;
  if (
    path.error ||
    !path.data ||
    topics.error ||
    !topics.data ||
    lessonQueries.some((query) => query.error)
  )
    return <ErrorState message={t('dashboard.loadError')} />;
  const progress = new Map(path.data.map((item) => [item.id, item]));
  const stages = topics.data
    .map((topic, index) => {
      const lessons = lessonQueries[index]?.data ?? [];
      const states = lessons.map((lesson) => progress.get(lesson.id));
      const done = states.filter((state) => state?.completed).length;
      const complete =
        lessons.length > 0 && states.every((state) => state?.completed);
      const unlocked = states.some((state) => state?.unlocked);
      return { topic, lessons, states, done, complete, unlocked };
    })
    .filter((stage) => stage.lessons.length > 0);
  const lessonCurrentIndex = stages.findIndex(
    (stage) => stage.unlocked && !stage.complete,
  );
  const checkpointIndex = stages.findIndex(
    (stage, index) =>
      stage.complete &&
      index < stages.length - 1 &&
      !stages[index + 1].unlocked,
  );
  const currentIndex =
    lessonCurrentIndex >= 0 ? lessonCurrentIndex : checkpointIndex;
  const stops: RoadmapStop[] = stages.map((stage, index) => {
    const checkpointPending = index === checkpointIndex;
    return {
      topic: stage.topic,
      lessons: stage.lessons,
      done: stage.done,
      status:
        checkpointPending || index === currentIndex
          ? 'current'
          : stage.complete
            ? 'complete'
            : stage.unlocked
              ? 'available'
              : 'locked',
      nextLesson: stage.lessons.find((lesson) => {
        const state = progress.get(lesson.id);
        return state?.unlocked && !state.completed;
      }),
      lessonStates: Object.fromEntries(
        stage.lessons.map((lesson) => {
          const state = progress.get(lesson.id);
          return [
            lesson.id,
            {
              completed: Boolean(state?.completed),
              unlocked: Boolean(state?.unlocked),
            },
          ];
        }),
      ),
      checkpointPending,
    };
  });
  const currentStop = stops[currentIndex] ?? stops.at(-1);
  const selected = stops.find((stop) => stop.topic.id === selectedTopicID);
  const completed = path.data.filter((item) => item.completed).length;
  const percent = path.data.length
    ? Math.round((completed / path.data.length) * 100)
    : 0;
  const chooseMode = (next: RoadmapMode) => {
    if (next === 'adventure' && !webGL) return;
    setMode(next);
    localStorage.setItem(roadmapModeKey(me.data?.id ?? 'guest'), next);
  };
  return (
    <main className="roadmap-shell">
      <header className="roadmap-header">
        <div>
          <p>{t('roadmap.eyebrow')}</p>
          <h1>{t('roadmap.title')}</h1>
          <span>{t('roadmap.description')}</span>
        </div>
        <div
          className="roadmap-mode"
          role="group"
          aria-label={t('roadmap.mode')}
        >
          <button
            type="button"
            aria-pressed={mode === 'classic'}
            onClick={() => chooseMode('classic')}
          >
            <LayoutList size={17} />
            {t('roadmap.classic')}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'adventure'}
            disabled={!webGL}
            title={!webGL ? t('roadmap.webglRequired') : undefined}
            onClick={() => chooseMode('adventure')}
          >
            <Gamepad2 size={17} />
            {t('roadmap.adventure')}
          </button>
        </div>
      </header>
      {!webGL && (
        <p className="roadmap-webgl-note">{t('roadmap.webglUnavailable')}</p>
      )}
      <div className="roadmap-summary">
        <div>
          <strong>{percent}%</strong>
          <span>{t('roadmap.overall')}</span>
          <div>
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div>
          <small>{t('roadmap.currentTopic')}</small>
          <strong>
            {currentStop?.topic.title ?? t('roadmap.routeComplete')}
          </strong>
          <span>
            {currentStop?.checkpointPending
              ? t('roadmap.checkpointUnlock')
              : (currentStop?.nextLesson?.title ?? t('roadmap.examOrRevisit'))}
          </span>
        </div>
        {currentStop?.checkpointPending ? (
          <Link to={`/topics/${currentStop.topic.id}/checkpoint`}>
            <Flag size={17} />
            {t('roadmap.takeCheckpoint')}
          </Link>
        ) : currentStop?.nextLesson ? (
          <Link to={`/lessons/${currentStop.nextLesson.id}`}>
            <Play size={17} />
            {t('home.continue')}
          </Link>
        ) : (
          <Link to="/exams">
            <Flag size={17} />
            {t('roadmap.openExams')}
          </Link>
        )}
      </div>
      <nav className="roadmap-quick" aria-label="Roadmap shortcuts">
        <Link to="/search">
          <Search size={16} />
          Search lessons
        </Link>
        <Link to="/practice">
          <BookOpen size={16} />
          Practice
        </Link>
        <Link to="/practice/revision">
          <RotateCcw size={16} />
          Review mistakes
        </Link>
        <details>
          <summary>Progress details</summary>
          <p>
            {completed} of {path.data.length} lessons completed.
          </p>
        </details>
      </nav>
      {mode === 'classic' ? (
        <ClassicRoadmap
          stops={stops}
          selectedTopicID={selected?.topic.id ?? currentStop?.topic.id ?? ''}
          onSelect={setSelectedTopicID}
        />
      ) : (
        <Suspense
          fallback={
            <div className="adventure-loading">
              <Loading />
            </div>
          }
        >
          <AdventureRoadmap
            stops={stops}
            selectedTopicID={selected?.topic.id ?? currentStop?.topic.id ?? ''}
            currentTopicID={currentStop?.topic.id}
            onSelect={setSelectedTopicID}
          />
        </Suspense>
      )}
    </main>
  );
}
export function RoadmapPage() {
  return <LearningRoadmap />;
}

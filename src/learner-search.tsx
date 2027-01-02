import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Gauge,
  Languages,
  Lock,
  Search,
  Signpost,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import vocabularySource from './data/vocabulary.json';
import { learningAPI } from './api/learning';
import { authAPI } from './api/auth';
import type { LearningSearchResult } from './api/types';
import { publishedDashboardSymbols } from './dashboard-symbols';
import { useTranslation } from './i18n';

type SearchScope = 'all' | 'learning' | 'signs' | 'dashboard' | 'vocabulary';
type SignManifestItem = { code: string; series: string; file: string };
type VocabularyEntry = {
  id: string;
  nl: string;
  en: string;
  category: string;
  noteEn?: string;
  exampleNl?: string;
  exampleEn?: string;
};
type UnifiedResult = {
  type: 'topic' | 'lesson' | 'sign' | 'dashboard' | 'vocabulary';
  id: string;
  title: string;
  description?: string;
  href: string;
};

const vocabularyEntries = vocabularySource.entries as VocabularyEntry[];
const signCategories: Record<string, string> = {
  A: 'Speed · Snelheid',
  B: 'Priority · Voorrang',
  C: 'Prohibitions · Verboden en geslotenverklaringen',
  D: 'Mandatory directions · Verplichte rijrichting',
  E: 'Parking and stopping · Parkeren en stilstaan',
  F: 'Other traffic rules · Overige geboden en verboden',
  G: 'Road information · Verkeersregels',
  H: 'Built-up areas · Bebouwde kom',
  J: 'Warnings · Waarschuwingen',
  K: 'Direction signs · Bewegwijzering',
  L: 'Information · Informatie',
};
const commonSignKeywords: Record<string, string> = {
  A1: 'maximum speed speed limit maximumsnelheid',
  A2: 'end maximum speed einde maximumsnelheid',
  B1: 'priority road voorrangsweg',
  B2: 'end priority road einde voorrangsweg',
  B6: 'give way yield voorrang verlenen haaientanden',
  B7: 'stop stop sign stoppen voorrang verlenen',
  C1: 'closed both directions gesloten beide richtingen',
  C2: 'no entry eenrichtingsweg inrijden verboden',
  D1: 'roundabout rotonde verplichte rijrichting',
  E1: 'no parking parkeerverbod parkeren verboden',
  E2: 'no stopping stopverbod stilstaan verboden',
  E4: 'parking parking area parkeerplaats parkeren',
  G1: 'motorway autosnelweg snelweg',
  G2: 'end motorway einde autosnelweg snelweg',
  G3: 'expressway autoweg',
  G4: 'end expressway einde autoweg',
  G7: 'footpath pedestrian path voetpad voetganger',
  G11: 'cycle path fietspad fietsers',
  G12: 'end cycle path einde fietspad',
  G13: 'optional cycle path onverplicht fietspad',
  J22: 'pedestrian crossing zebra crossing voetgangersoversteekplaats zebrapad',
};

function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return debounced;
}

function Match({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'));
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark className="rounded bg-yellow-200 px-0.5" key={index}>
            {part}
          </mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function learningResult(item: LearningSearchResult): UnifiedResult {
  return {
    ...item,
    href: item.type === 'topic' ? `/topics/${item.id}` : `/lessons/${item.id}`,
  };
}

const resultLabelKeys: Record<UnifiedResult['type'], string> = {
  topic: 'search.result.topic',
  lesson: 'search.result.lesson',
  sign: 'search.result.sign',
  dashboard: 'search.result.dashboard',
  vocabulary: 'search.result.vocabulary',
};

function ResultIcon({ type }: { type: UnifiedResult['type'] }) {
  if (type === 'sign') return <Signpost size={18} />;
  if (type === 'dashboard') return <Gauge size={18} />;
  if (type === 'vocabulary') return <Languages size={18} />;
  return <BookOpen size={18} />;
}

export function LearningSearch({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [params] = useSearchParams();
  const urlQuery = params.get('q') ?? '';
  const [search, setSearch] = useState(urlQuery);
  useEffect(() => setSearch(urlQuery), [urlQuery, location.key]);
  const [topic, setTopic] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const query = useDebounced(search.trim());
  const normalized = query.toLocaleLowerCase();
  const resultsRef = useRef<HTMLDivElement>(null);
  const canSearch = query.length >= 2;
  const searchLearning = canSearch && (scope === 'all' || scope === 'learning');
  const searchSigns =
    canSearch && !topic && (scope === 'all' || scope === 'signs');
  const searchDashboard =
    canSearch && !topic && (scope === 'all' || scope === 'dashboard');
  const searchVocabulary =
    canSearch && !topic && (scope === 'all' || scope === 'vocabulary');

  const topics = useQuery({
    queryKey: ['topics'],
    queryFn: learningAPI.listTopics,
  });
  const path = useQuery({
    queryKey: ['learning-path'],
    queryFn: authAPI.learningPath,
    retry: false,
    enabled: searchLearning,
  });
  const learningResults = useQuery({
    queryKey: ['learning-search', query, topic],
    queryFn: () => learningAPI.search(query, topic),
    enabled: searchLearning,
  });
  const signs = useQuery({
    queryKey: ['official-traffic-sign-manifest'],
    queryFn: async () => {
      const response = await fetch('/traffic-signs/official-manifest.json');
      if (!response.ok) throw new Error('manifest unavailable');
      const items = (await response.json()) as SignManifestItem[];
      if (!Array.isArray(items)) throw new Error('invalid manifest');
      return items;
    },
    enabled: searchSigns,
    staleTime: Infinity,
  });

  const results = useMemo<UnifiedResult[]>(() => {
    if (!canSearch) return [];
    const combined = searchLearning
      ? (learningResults.data ?? []).map(learningResult)
      : [];
    if (searchSigns) {
      for (const sign of signs.data ?? []) {
        const category = signCategories[sign.series] ?? sign.series;
        if (
          `${sign.code} traffic sign verkeersbord ${category} ${commonSignKeywords[sign.code.toUpperCase()] ?? ''}`
            .toLocaleLowerCase()
            .includes(normalized)
        ) {
          combined.push({
            type: 'sign',
            id: sign.code,
            title: `Traffic sign ${sign.code}`,
            description: `${category} · ${sign.series} series`,
            href: `/traffic-signs?card=${encodeURIComponent(sign.code.toLocaleLowerCase())}`,
          });
        }
      }
    }
    if (searchDashboard) {
      for (const symbol of publishedDashboardSymbols) {
        const searchable =
          `${symbol.name} ${symbol.category} ${symbol.kind} ${symbol.severity} ${symbol.meaning} ${symbol.action} dashboard light lights lighting lightings warning warnings waarschuwing controlelampje`.toLocaleLowerCase();
        if (searchable.includes(normalized)) {
          combined.push({
            type: 'dashboard',
            id: symbol.id,
            title: symbol.name,
            description: `${symbol.category} · ${symbol.meaning}`,
            href: `/dashboard-symbols?card=${encodeURIComponent(symbol.id)}`,
          });
        }
      }
    }
    if (searchVocabulary) {
      for (const entry of vocabularyEntries) {
        const searchable =
          `${entry.nl} ${entry.en} ${entry.noteEn ?? ''} ${entry.exampleNl ?? ''} ${entry.exampleEn ?? ''}`.toLocaleLowerCase();
        if (searchable.includes(normalized)) {
          combined.push({
            type: 'vocabulary',
            id: entry.id,
            title: `${entry.nl} — ${entry.en}`,
            description: entry.noteEn,
            href: `/vocabulary?term=${encodeURIComponent(entry.id)}`,
          });
        }
      }
    }
    return combined.slice(0, 80);
  }, [
    canSearch,
    learningResults.data,
    normalized,
    searchLearning,
    searchDashboard,
    searchSigns,
    searchVocabulary,
    signs.data,
  ]);

  const isFetching =
    (searchLearning && learningResults.isFetching) ||
    (searchSigns && signs.isFetching);
  const hasError =
    (searchLearning && learningResults.error) || (searchSigns && signs.error);

  return (
    <section
      className={`learning-search min-w-0 ${compact ? '' : 'mx-auto max-w-4xl'}`}
      aria-labelledby={compact ? undefined : 'learning-search-title'}
    >
      {!compact && (
        <>
          <p className="font-bold text-ocean">{t('search.eyebrow')}</p>
          <h1 id="learning-search-title" className="mt-1 text-3xl font-bold">
            {t('search.title')}
          </h1>
          <p className="mt-2 text-slate-600">{t('search.description')}</p>
        </>
      )}
      <div
        className={`learning-search-controls min-w-0 ${compact ? '' : 'mt-5'} grid gap-3 lg:grid-cols-[minmax(0,1fr)_12rem_13rem]`}
      >
        <label className="learning-search-input relative min-w-0">
          <span className="sr-only">{t('search.input')}</span>
          <Search
            className="absolute left-4 top-3.5 text-slate-400"
            size={20}
          />
          <input
            className="w-full min-w-0 rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 focus:border-ocean focus:outline-none focus:ring-2 focus:ring-sky"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                resultsRef.current
                  ?.querySelector<HTMLAnchorElement>('a')
                  ?.focus();
              }
            }}
            placeholder={t('search.placeholder')}
          />
        </label>
        <select
          aria-label={t('search.typeFilter')}
          className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3"
          value={scope}
          onChange={(event) => {
            const next = event.target.value as SearchScope;
            setScope(next);
            if (
              next === 'signs' ||
              next === 'dashboard' ||
              next === 'vocabulary'
            )
              setTopic('');
          }}
        >
          <option value="all">{t('search.all')}</option>
          <option value="learning">{t('search.learning')}</option>
          <option value="signs">{t('search.signs')}</option>
          <option value="dashboard">{t('search.dashboard')}</option>
          <option value="vocabulary">{t('search.vocabulary')}</option>
        </select>
        <select
          aria-label={t('search.topicFilter')}
          className="learning-search-topic-filter w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 disabled:opacity-50"
          value={topic}
          disabled={
            scope === 'signs' || scope === 'dashboard' || scope === 'vocabulary'
          }
          onChange={(event) => setTopic(event.target.value)}
        >
          <option value="">{t('search.allTopics')}</option>
          {topics.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </div>
      {query.length > 0 && query.length < 2 && (
        <p className="mt-3 text-sm text-slate-500">{t('search.minChars')}</p>
      )}
      {isFetching && (
        <p className="mt-4 text-sm text-slate-500" role="status">
          {t('search.searching')}
        </p>
      )}
      {hasError && (
        <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-800" role="alert">
          {t('search.partialError')}
        </p>
      )}
      {canSearch && !isFetching && (
        <div
          ref={resultsRef}
          className="learning-search-results mt-4 grid gap-3"
        >
          {results.map((item) => (
            <Link
              key={`${item.type}-${item.id}`}
              to={item.href}
              className="flex min-w-0 gap-3 rounded-xl border bg-white p-4 shadow-sm hover:border-ocean focus:outline-none focus:ring-2 focus:ring-ocean"
            >
              <span className="mt-0.5 text-ocean" aria-hidden="true">
                <ResultIcon type={item.type} />
              </span>
              <span className="min-w-0">
                <span className="text-xs font-bold uppercase text-ocean">
                  {t(resultLabelKeys[item.type])}
                </span>
                <span className="mt-1 block font-bold">
                  <Match text={item.title} query={query} />
                </span>
                {item.description && (
                  <span className="mt-1 line-clamp-2 block text-sm text-slate-600">
                    <Match text={item.description} query={query} />
                  </span>
                )}
              </span>
              {item.type === 'lesson' &&
                path.data?.some(
                  (lesson) =>
                    lesson.id === item.id &&
                    !lesson.unlocked &&
                    !lesson.completed,
                ) && (
                  <span className="ml-auto flex items-center gap-1 self-center text-sm font-semibold text-slate-600">
                    <Lock size={16} aria-hidden="true" /> {t('roadmap.locked')}
                  </span>
                )}
            </Link>
          ))}
          {results.length === 0 && !hasError && (
            <p className="rounded-xl bg-slate-100 p-4 text-slate-600">
              {t('search.empty')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function SearchPage() {
  return <LearningSearch />;
}

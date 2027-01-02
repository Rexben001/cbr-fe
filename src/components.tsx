import {
  AlertCircle,
  ArrowRight,
  CarFront,
  ChevronLeft,
  ClipboardCheck,
  Home,
  LayoutDashboard,
  LoaderCircle,
  LogIn,
  LogOut,
  Target,
  Search,
  Settings,
  Signpost,
  Menu,
  X,
  MoreHorizontal,
  ChevronDown,
  Bookmark,
  User,
  School,
  Languages,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { authAPI, type Learner } from './api/auth';
import { useFeatureFlags } from './use-feature-flags';
import type { FeatureKey } from './api/features';
import { BrandLogo } from './brand';
import { useTranslation } from './i18n';

export function Shell({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { data: learner } = useQuery({
    queryKey: ['me'],
    queryFn: authAPI.me,
    retry: false,
    staleTime: 60_000,
  });
  const logout = useMutation({
    mutationFn: authAPI.logout,
    onSuccess: () => queryClient.removeQueries({ queryKey: ['me'] }),
  });
  const adminPage =
    learner?.role === 'admin' && location.pathname.startsWith('/admin');
  const immersiveExam = /^\/exams\/[^/]+$/.test(location.pathname);
  useEffect(() => {
    if (!learner) return;
    try {
      const saved = JSON.parse(
        localStorage.getItem(`rijfiks.preferences.${learner.id}`) ?? '{}',
      );
      const dark =
        saved.theme === 'dark' ||
        (saved.theme !== 'light' &&
          matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.dataset.readingFont = saved.fontSize ?? 'medium';
      document.documentElement.dataset.readingSpacing =
        saved.lineSpacing ?? 'relaxed';
      document.documentElement.dataset.readingWidth =
        saved.readingWidth ?? 'normal';
      document.documentElement.dataset.readingMode = String(
        saved.readingMode ?? false,
      );
    } catch {
      /* Keep default visual settings when stored preferences are invalid. */
    }
  }, [learner]);
  if (immersiveExam) return <>{children}</>;
  // AdminLayout owns navigation in Studio. Rendering the learner header here
  // used to duplicate the same navigation above the sidebar.
  if (adminPage)
    return (
      <div className="min-h-screen bg-slate-100 text-ink">
        <main className="admin-app-frame">{children}</main>
      </div>
    );
  return (
    <div className="min-h-screen bg-slate-50 text-ink">
      {learner && (
        <LearnerHeader
          learner={learner}
          logout={() => logout.mutate()}
          loggingOut={logout.isPending}
        />
      )}
      <main
        className={`mx-auto max-w-6xl px-4 py-8 ${learner ? 'pb-24 md:pb-8' : ''}`}
      >
        {children}
      </main>
      {learner && <MobileBottomNav />}
    </div>
  );
}

const primaryNav = [
  {
    to: '/',
    labelKey: 'nav.learn',
    icon: Home,
    features: ['learning_roadmap'] as FeatureKey[],
  },
  {
    to: '/practice',
    labelKey: 'nav.practice',
    icon: Target,
    features: ['practice_hub'] as FeatureKey[],
  },
  {
    to: '/search',
    labelKey: 'nav.search',
    icon: Search,
    features: ['global_search'] as FeatureKey[],
  },
  {
    to: '/exams',
    labelKey: 'nav.exam',
    icon: ClipboardCheck,
    features: ['mock_exams'] as FeatureKey[],
  },
];
const secondaryNav = [
  {
    to: '/traffic-signs',
    labelKey: 'nav.signs',
    icon: Signpost,
    features: ['traffic_signs', 'dashboard_symbols'] as FeatureKey[],
  },
  {
    to: '/vocabulary',
    labelKey: 'nav.vocabulary',
    icon: Languages,
    features: [] as FeatureKey[],
  },
  {
    to: '/scenarios',
    labelKey: 'nav.scenarios',
    icon: CarFront,
    features: ['scenarios'] as FeatureKey[],
  },
  {
    to: '/dashboard',
    labelKey: 'nav.progress',
    icon: LayoutDashboard,
    features: ['learner_dashboard'] as FeatureKey[],
  },
  {
    to: '/highlights',
    labelKey: 'nav.saved',
    icon: Bookmark,
    features: ['saved_items'] as FeatureKey[],
  },
  {
    to: '/driving-schools',
    labelKey: 'nav.schools',
    icon: School,
    features: ['driving_school_finder'] as FeatureKey[],
  },
];

function MobileBottomNav() {
  const { t } = useTranslation();
  const location = useLocation();
  const featureFlags = useFeatureFlags();
  const signsPath =
    featureFlags.data?.traffic_signs === false
      ? '/dashboard-symbols'
      : '/traffic-signs';
  const items = [
    {
      to: '/',
      labelKey: 'nav.home',
      icon: Home,
      enabled: featureFlags.data?.learning_roadmap !== false,
    },
    {
      to: '/search',
      labelKey: 'nav.search',
      icon: Search,
      enabled: featureFlags.data?.global_search !== false,
    },
    {
      to: signsPath,
      labelKey: 'nav.signs',
      icon: Signpost,
      enabled:
        featureFlags.data?.traffic_signs !== false ||
        featureFlags.data?.dashboard_symbols !== false,
    },
    {
      to: '/practice',
      labelKey: 'nav.practice',
      icon: Target,
      enabled: featureFlags.data?.practice_hub !== false,
    },
    {
      to: '/dashboard',
      labelKey: 'nav.progress',
      icon: LayoutDashboard,
      enabled: featureFlags.data?.learner_dashboard !== false,
    },
  ].filter((item) => item.enabled);
  return (
    <nav className="mobile-bottom-nav md:hidden" aria-label={t('nav.quick')}>
      {items.map(({ to, labelKey, icon: Icon }) => {
        const active =
          to === '/'
            ? location.pathname === '/'
            : location.pathname === to ||
              location.pathname.startsWith(`${to}/`);
        return (
          <Link
            key={to}
            to={to}
            className={`mobile-bottom-nav-link ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={20} />
            <span>{t(labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function LearnerHeader({
  learner,
  logout,
  loggingOut,
}: {
  learner?: Learner;
  logout: () => void;
  loggingOut: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const featureFlags = useFeatureFlags();
  const enabled = (features: FeatureKey[]) =>
    features.length === 0 ||
    features.some((feature) => featureFlags.data?.[feature] !== false);
  const visiblePrimary = primaryNav
    .filter((item) => enabled(item.features))
    .map((item) =>
      item.to === '/traffic-signs' && featureFlags.data?.traffic_signs === false
        ? { ...item, to: '/dashboard-symbols' }
        : item,
    );
  const visibleSecondary = secondaryNav.filter((item) =>
    enabled(item.features),
  );
  const settingsEnabled = featureFlags.data?.account_settings !== false;
  const homeDestination =
    visiblePrimary[0]?.to ?? (settingsEnabled ? '/settings' : '/login');
  const [moreOpen, setMoreOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setMoreOpen(false);
        setUserOpen(false);
      }
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        setUserOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, []);
  const close = () => {
    setMoreOpen(false);
    setUserOpen(false);
    setMobileOpen(false);
  };
  return (
    <header
      ref={root}
      className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur"
    >
      <div className="header-inner mx-auto max-w-6xl px-4">
        <Link
          to={homeDestination}
          onClick={close}
          className="flex shrink-0 items-center"
          aria-label={`RijFiks ${t('nav.home')}`}
        >
          <BrandLogo className="h-9 w-auto" />
        </Link>
        <nav
          aria-label={t('nav.main')}
          className="hidden items-center gap-1 md:flex"
        >
          {visiblePrimary
            .filter(({ to }) => to !== '/search')
            .map(({ to, labelKey, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `header-nav-link ${isActive ? 'header-nav-active' : ''}`
                }
              >
                <Icon size={16} />
                {t(labelKey)}
              </NavLink>
            ))}
          {visibleSecondary.length > 0 && (
            <div className="relative">
              <button
                type="button"
                className={`header-nav-link ${moreOpen ? 'header-nav-active' : ''}`}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setMoreOpen((v) => !v);
                  setUserOpen(false);
                }}
              >
                <MoreHorizontal size={17} />
                {t('nav.more')}
                <ChevronDown size={14} />
              </button>
              {moreOpen && (
                <div role="menu" className="header-menu">
                  {visibleSecondary.map(({ to, labelKey, icon: Icon }) => (
                    <NavLink
                      role="menuitem"
                      key={to}
                      to={to}
                      onClick={close}
                      className="header-menu-item"
                    >
                      <Icon size={16} />
                      {t(labelKey)}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          <span className="hidden text-xs font-semibold text-slate-500 lg:inline">CBR B</span>
          {featureFlags.data?.global_search !== false && (
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                const query = headerSearch.trim();
                navigate(
                  query ? `/search?q=${encodeURIComponent(query)}` : '/search',
                );
                close();
              }}
              className="header-search"
            >
              <button type="submit" aria-label={t('nav.search')}>
                <Search size={17} aria-hidden="true" />
              </button>
              <input
                aria-label={t('search.input')}
                placeholder={t('nav.search')}
                value={headerSearch}
                onChange={(event) => setHeaderSearch(event.target.value)}
              />
            </form>
          )}
          {learner ? (
            <div className="relative">
              <button
                type="button"
                className="header-user"
                aria-label={`${learner.displayName} — ${t('nav.profile')}`}
                aria-expanded={userOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setUserOpen((v) => !v);
                  setMoreOpen(false);
                }}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-ocean text-sm font-bold text-white">
                  {learner.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-28 truncate text-sm font-semibold">
                  {learner.displayName}
                </span>
                <ChevronDown size={15} />
              </button>
              {userOpen && (
                <div role="menu" className="header-menu right-0">
                  {settingsEnabled && (
                    <>
                      <Link
                        role="menuitem"
                        to="/settings"
                        onClick={close}
                        className="header-menu-item"
                      >
                        <User size={16} />
                        {t('nav.profile')}
                      </Link>
                      <Link
                        role="menuitem"
                        to="/settings"
                        onClick={close}
                        className="header-menu-item"
                      >
                        <Settings size={16} />
                        {t('nav.settings')}
                      </Link>
                    </>
                  )}
                  {learner.role === 'admin' && (
                    <Link
                      role="menuitem"
                      to="/admin"
                      onClick={close}
                      className="header-menu-item"
                    >
                      <LayoutDashboard size={16} />
                      Admin
                    </Link>
                  )}
                  <button
                    role="menuitem"
                    className="header-menu-item w-full"
                    onClick={() => {
                      logout();
                      close();
                    }}
                    disabled={loggingOut}
                  >
                    <LogOut size={16} />
                    {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="header-nav-link">
                <LogIn size={16} />
                {t('nav.login')}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-ocean px-3 py-2 text-sm font-bold text-white"
              >
                {t('nav.signup')}
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          aria-label={t('nav.open')}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
          className="grid h-10 w-10 place-items-center rounded-lg text-ocean md:hidden"
        >
          {mobileOpen ? <X /> : <Menu />}
        </button>
      </div>
      {mobileOpen && (
        <nav
          aria-label={t('nav.mobile')}
          className="border-t bg-white px-4 pb-4 pt-2 md:hidden"
        >
          <div className="mx-auto grid max-w-6xl gap-1">
            {[...visiblePrimary, ...visibleSecondary].map(
              ({ to, labelKey, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={close}
                  className={({ isActive }) =>
                    `header-mobile-link ${isActive ? 'header-nav-active' : ''}`
                  }
                >
                  <Icon size={18} />
                  {t(labelKey)}
                </NavLink>
              ),
            )}
            {learner && (
              <>
                {settingsEnabled && (
                  <Link
                    to="/settings"
                    onClick={close}
                    className="header-mobile-link"
                  >
                    <User size={18} />
                    {t('nav.profileSettings')}
                  </Link>
                )}
                {learner.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={close}
                    className="header-mobile-link"
                  >
                    <LayoutDashboard size={18} />
                    Admin
                  </Link>
                )}
                <button
                  className="header-mobile-link"
                  onClick={() => {
                    logout();
                    close();
                  }}
                  disabled={loggingOut}
                >
                  <LogOut size={18} />
                  {t('nav.logout')}
                </button>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

export function Loading() {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-48 place-items-center text-slate-500">
      <LoaderCircle className="animate-spin" />{' '}
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}
export function ErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"
    >
      <AlertCircle className="mr-2 inline" size={18} />
      {message}
    </div>
  );
}
export function BackLink({ to, children }: PropsWithChildren<{ to: string }>) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className="mb-5 inline-flex items-center gap-1 text-sm font-semibold text-ocean hover:underline"
    >
      <ChevronLeft size={17} />
      {children ?? t('common.back')}
    </Link>
  );
}
export function PrimaryLink({
  to,
  children,
}: PropsWithChildren<{ to: string }>) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2 rounded-xl bg-ocean px-4 py-3 font-bold text-white shadow-sm transition hover:bg-teal-800"
    >
      {children}
      <ArrowRight size={18} />
    </Link>
  );
}

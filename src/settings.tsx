import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, Palette, Text } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { authAPI } from './api/auth';
import { Loading } from './components';
import { useNotifications } from './notifications';
import { useTranslation } from './i18n';

type Preferences = {
  theme: 'light' | 'dark' | 'system';
  fontSize: 'small' | 'medium' | 'large';
  lineSpacing: 'normal' | 'relaxed';
  readingWidth: 'normal' | 'wide';
  readingMode: boolean;
};
const defaults: Preferences = {
  theme: 'system',
  fontSize: 'medium',
  lineSpacing: 'relaxed',
  readingWidth: 'normal',
  readingMode: false,
};
const key = (id: string) => `rijfiks.preferences.${id}`;
export function loadPreferences(id: string): Preferences {
  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem(key(id)) ?? '{}'),
    };
  } catch {
    return defaults;
  }
}
export function applyPreferences(p: Preferences) {
  const dark =
    p.theme === 'dark' ||
    (p.theme === 'system' &&
      matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.dataset.readingFont = p.fontSize;
  document.documentElement.dataset.readingSpacing = p.lineSpacing;
  document.documentElement.dataset.readingWidth = p.readingWidth;
  document.documentElement.dataset.readingMode = String(p.readingMode);
}
export function SettingsPage() {
  const { setLocale, t } = useTranslation();
  const client = useQueryClient();
  const notifications = useNotifications();
  const me = useQuery({ queryKey: ['me'], queryFn: authAPI.me, retry: false });
  const [prefs, setPrefs] = useState<Preferences>(defaults);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<'nl' | 'en'>('nl');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  useEffect(() => {
    if (me.data) {
      const p = loadPreferences(me.data.id);
      setPrefs(p);
      applyPreferences(p);
      setName(me.data.displayName);
      setLanguage(me.data.preferredLanguage === 'en' ? 'en' : 'nl');
    }
  }, [me.data]);
  const profile = useMutation({
    mutationFn: () => authAPI.updateProfile(name, language),
    onSuccess: (user) => {
      client.setQueryData(['me'], user);
      setLocale(user.preferredLanguage === 'en' ? 'en' : 'nl');
      notifications.success(t('settings.profileUpdated'));
    },
    onError: () => notifications.error(t('settings.profileError')),
  });
  const password = useMutation({
    mutationFn: () => authAPI.changePassword(current, next),
    onSuccess: () => {
      notifications.success('Password changed. Sign in again.');
      client.clear();
      window.location.assign('/login');
    },
    onError: () => notifications.error('Password could not be changed.'),
  });
  const verification = useMutation({
    mutationFn: authAPI.requestEmailVerification,
    onSuccess: () => notifications.success('Verification email requested.'),
    onError: () =>
      notifications.error('Verification email could not be requested.'),
  });
  if (me.isPending) return <Loading />;
  if (!me.data) return <Navigate to="/login" replace />;
  const update = (value: Partial<Preferences>) => {
    const p = { ...prefs, ...value };
    setPrefs(p);
    localStorage.setItem(key(me.data.id), JSON.stringify(p));
    applyPreferences(p);
  };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="font-bold text-ocean">{t('settings.eyebrow')}</p>
        <h1 className="mt-1 text-3xl font-bold">{t('settings.title')}</h1>
      </header>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="text-xl font-bold">{t('settings.profile')}</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            profile.mutate();
          }}
        >
          <label className="admin-label">
            {t('settings.displayName')}
            <input
              className="admin-field"
              minLength={2}
              maxLength={80}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="admin-label">
            {t('settings.language')}
            <select
              className="admin-field"
              value={language}
              onChange={(e) => {
                const nextLanguage = e.target.value as 'nl' | 'en';
                setLanguage(nextLanguage);
                setLocale(nextLanguage);
              }}
            >
              <option value="nl">Nederlands</option>
              <option value="en">{t('language.english')}</option>
            </select>
          </label>
          <label className="admin-label sm:col-span-2">
            {t('settings.email')}
            <input
              className="admin-field bg-slate-50"
              value={me.data.email}
              readOnly
            />
          </label>
          <div className="sm:col-span-2">
            <button
              className="admin-primary-button"
              disabled={profile.isPending}
            >
              {t('settings.saveProfile')}
            </button>
            {profile.isSuccess && (
              <p role="status" className="mt-2 text-sm text-emerald-700">
                {t('settings.profileSaved')}
              </p>
            )}
            {profile.error && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {t('settings.profileError')}
              </p>
            )}
          </div>
        </form>
        {!me.data.emailVerified && (
          <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Email not verified</strong>
            <p className="mt-1">
              Verify your email to secure account recovery.
            </p>
            <button
              type="button"
              className="admin-secondary-button mt-3"
              disabled={verification.isPending}
              onClick={() => verification.mutate()}
            >
              Send verification email
            </button>
            {verification.data && (
              <p role="status" className="mt-2">
                {verification.data.message}
                {verification.data.verificationToken && (
                  <>
                    {' '}
                    <a
                      className="font-bold underline"
                      href={`/verify-email?token=${encodeURIComponent(verification.data.verificationToken)}`}
                    >
                      Verify with development token
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="text-xl font-bold">{t('settings.changePassword')}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {t('settings.passwordInfo')}
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (next === confirm) password.mutate();
          }}
        >
          <label className="admin-label">
            {t('settings.currentPassword')}
            <input
              className="admin-field"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label className="admin-label">
            {t('settings.newPassword')}
            <input
              className="admin-field"
              type="password"
              minLength={12}
              autoComplete="new-password"
              required
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <label className="admin-label">
            {t('settings.confirmPassword')}
            <input
              className="admin-field"
              type="password"
              minLength={12}
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          {confirm && next !== confirm && (
            <p role="alert" className="text-sm text-red-700">
              {t('auth.passwordMismatch')}
            </p>
          )}
          {password.error && (
            <p role="alert" className="text-sm text-red-700">
              Password could not be changed.
            </p>
          )}
          <button
            className="admin-primary-button"
            disabled={password.isPending || next !== confirm}
          >
            {t('settings.changePassword')}
          </button>
        </form>
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Palette size={20} className="text-ocean" />
          {t('settings.appearance')}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {t('settings.appearanceInfo')}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(['light', 'dark', 'system'] as const).map((value) => (
            <Choice
              key={value}
              selected={prefs.theme === value}
              onClick={() => update({ theme: value })}
            >
              {t(`settings.${value}`)}
            </Choice>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Text size={20} className="text-ocean" />
          {t('settings.reading')}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="admin-label">
            {t('settings.fontSize')}
            <select
              className="admin-field"
              value={prefs.fontSize}
              onChange={(e) =>
                update({ fontSize: e.target.value as Preferences['fontSize'] })
              }
            >
              <option value="small">{t('settings.small')}</option>
              <option value="medium">{t('settings.medium')}</option>
              <option value="large">{t('settings.large')}</option>
            </select>
          </label>
          <label className="admin-label">
            {t('settings.lineSpacing')}
            <select
              className="admin-field"
              value={prefs.lineSpacing}
              onChange={(e) =>
                update({
                  lineSpacing: e.target.value as Preferences['lineSpacing'],
                })
              }
            >
              <option value="normal">{t('settings.normal')}</option>
              <option value="relaxed">{t('settings.relaxed')}</option>
            </select>
          </label>
          <label className="admin-label">
            {t('settings.readingWidth')}
            <select
              className="admin-field"
              value={prefs.readingWidth}
              onChange={(e) =>
                update({
                  readingWidth: e.target.value as Preferences['readingWidth'],
                })
              }
            >
              <option value="normal">{t('settings.normal')}</option>
              <option value="wide">{t('settings.wide')}</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => update({ readingMode: !prefs.readingMode })}
          className={`mt-5 inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-bold ${prefs.readingMode ? 'border-teal-600 bg-emerald-50 text-teal-800' : 'border-slate-300'}`}
        >
          <Eye size={18} />
          {prefs.readingMode
            ? t('settings.readingEnabled')
            : t('settings.enableReading')}
          {prefs.readingMode && <Check size={18} />}
        </button>
      </section>
    </div>
  );
}
function Choice({
  children,
  selected,
  onClick,
}: {
  children: ReactNode;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-4 py-2 font-semibold ${selected ? 'border-ocean bg-sky text-ocean' : 'border-slate-200 bg-white'}`}
    >
      {children}
    </button>
  );
}

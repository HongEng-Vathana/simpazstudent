import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  AuthStatusResponse,
  AuthUser,
  TelegramQrSessionResponse,
  checkTelegramQrStatus,
  claimInitialAdmin,
  createTelegramQrSession,
  loginGoogleAdmin,
  loginWithPassword,
  registerStudentAccount,
} from '../services/backendApi';
import { googleSignIn } from '../services/googleAuth';
import { getTranslations, Language } from '../utils/i18n';
import { APP_LOGO_PATH } from '../utils/invoicePdf';
import { GoogleSignInButton } from './GoogleSignInButton';
import { LanguageToggle } from './LanguageToggle';

interface AuthPortalViewProps {
  lang: Language;
  onChangeLang: (next: Language) => void;
  authStatus: AuthStatusResponse;
  onAuthSuccess: (user: AuthUser) => void;
  onRefreshStatus: () => Promise<void>;
}

export const AuthPortalView: React.FC<AuthPortalViewProps> = ({
  lang,
  onChangeLang,
  authStatus,
  onAuthSuccess,
  onRefreshStatus,
}) => {
  const t = getTranslations(lang);
  const [tab, setTab] = useState<'login' | 'register'>('login');

  // Login / Admin claim state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [claimUsername, setClaimUsername] = useState('admin');
  const [claimPassword, setClaimPassword] = useState('');

  // Student registration + Telegram QR state
  const [tgSession, setTgSession] = useState<TelegramQrSessionResponse | null>(
    null
  );
  const [tgVerifiedPhone, setTgVerifiedPhone] = useState<string | null>(null);
  const [tgVerifiedName, setTgVerifiedName] = useState<string>('');
  const [tgUsername, setTgUsername] = useState<string>('');
  const [regFullName, setRegFullName] = useState('');
  const [regClassGroup, setRegClassGroup] = useState('AI & Software Dev');
  const [regGender, setRegGender] = useState<'Male' | 'Female' | 'Other'>(
    'Male'
  );
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initQrSession = useCallback(async () => {
    setError(null);
    setTgVerifiedPhone(null);
    setTgVerifiedName('');
    setTgUsername('');
    try {
      const session = await createTelegramQrSession();
      setTgSession(session);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create QR code.'
      );
    }
  }, []);

  useEffect(() => {
    if (tab === 'register' && !tgSession) {
      initQrSession();
    }
  }, [tab, tgSession, initQrSession]);

  // Poll Telegram verification status while waiting for student QR scan
  useEffect(() => {
    if (
      tab !== 'register' ||
      !tgSession ||
      !tgSession.configured ||
      tgVerifiedPhone
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await checkTelegramQrStatus(tgSession.token);
        if (res.status === 'verified' && res.phone) {
          setTgVerifiedPhone(res.phone);
          setTgVerifiedName(res.firstName || '');
          setTgUsername(res.telegramUsername || '');
          if (!regFullName && res.firstName) {
            setRegFullName(res.firstName);
          }
        } else if (res.status === 'expired') {
          await initQrSession();
        }
      } catch {
        // Keep polling on transient network issue
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [tab, tgSession, tgVerifiedPhone, regFullName, initQrSession]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsBusy(true);
    try {
      const res = await claimInitialAdmin(claimUsername.trim(), claimPassword);
      await onRefreshStatus();
      onAuthSuccess(res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to initialize admin.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsBusy(true);
    try {
      const res = await loginWithPassword(username.trim(), password);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const res = await googleSignIn();
      if (!res) {
        setIsBusy(false);
        return;
      }
      const idToken = await res.user.getIdToken();
      const backendRes = await loginGoogleAdmin(idToken);
      onAuthSuccess(backendRes.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google Admin sign-in failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgSession || !tgVerifiedPhone) {
      setError(
        'Please scan the Telegram QR code to verify your phone number first.'
      );
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      const res = await registerStudentAccount({
        verificationToken: tgSession.token,
        username: regUsername.trim(),
        password: regPassword,
        fullName: regFullName.trim(),
        classGroup: regClassGroup.trim() || 'General',
        gender: regGender,
      });
      onAuthSuccess(res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Student registration failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col items-start gap-2.5">
            <img
              src={APP_LOGO_PATH}
              alt="Simpaz logo"
              className="h-10 w-auto object-contain"
            />
            <h1 className="text-base sm:text-lg font-bold leading-snug text-slate-900">
              {t.welcomeGreeting}
            </h1>
            <p className="text-xs text-slate-500">{t.appSubtitle}</p>
          </div>
          <LanguageToggle lang={lang} onChange={onChangeLang} />
        </div>

        {authStatus.postgresError && (
          <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            <span>
              {authStatus.postgresError}{' '}
              {lang === 'km'
                ? 'ប្រព័ន្ធកំពុងដំណើរការជាបណ្ដោះអាសន្នដោយប្រើ Node.js API Storage។'
                : 'Using Node.js API local storage until PostgreSQL is reachable.'}
            </span>
            <button
              type="button"
              onClick={onRefreshStatus}
              className="shrink-0 font-semibold underline hover:text-amber-950"
            >
              {lang === 'km' ? 'ពិនិត្យម្ដងទៀត' : 'Retry'}
            </button>
          </div>
        )}

        {!authStatus.adminClaimed ? (
          <form
            onSubmit={handleClaimAdmin}
            className="mt-6 rounded-xl border border-blue-200 bg-blue-50/50 p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
              <ShieldCheck className="h-4 w-4" />
              <span>{t.portal.adminSetupBadge}</span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.portal.adminSetupTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t.portal.adminSetupDesc}
              </p>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.portal.usernameLabel}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={claimUsername}
                  onChange={(e) => setClaimUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.portal.passwordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Min 6 characters"
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {t.portal.adminSetupBtn}
            </button>
          </form>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-medium transition-colors ${
                  tab === 'login'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                {t.portal.loginTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-medium transition-colors ${
                  tab === 'register'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                {t.portal.registerTab}
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {tab === 'login' ? (
              <div className="mt-5 space-y-5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                    <ShieldCheck className="h-3 w-3" />
                    {t.portal.roleAdmin}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    <UserCheck className="h-3 w-3" />
                    {t.portal.roleStudent}
                  </span>
                </div>

                <form onSubmit={handlePasswordLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.portal.usernameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder={t.portal.usernamePlaceholder}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.portal.passwordLabel}
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder={t.portal.passwordPlaceholder}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                  >
                    {isBusy ? t.portal.signingInBtn : t.portal.signInBtn}
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="grow border-t border-slate-200" />
                  <span className="mx-3 shrink text-[11px] font-medium text-slate-400">
                    {t.portal.orAdminGoogle}
                  </span>
                  <div className="grow border-t border-slate-200" />
                </div>

                <GoogleSignInButton
                  onClick={handleGoogleAdminLogin}
                  disabled={isBusy}
                  label={t.auth.signIn}
                />
              </div>
            ) : (
              <form onSubmit={handleRegisterStudent} className="mt-5 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <QrCode className="h-4 w-4 text-blue-600" />
                      {t.portal.tgStep1Title}
                    </h2>
                    <button
                      type="button"
                      onClick={initQrSession}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {t.portal.tgRefreshQr}
                    </button>
                  </div>

                  {!authStatus.telegramConfigured ? (
                    <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-3 text-xs text-orange-800 space-y-1">
                      <p className="font-semibold">
                        {t.portal.tgNotConfiguredTitle}
                      </p>
                      <p>{t.portal.tgNotConfiguredDesc}</p>
                    </div>
                  ) : tgVerifiedPhone ? (
                    <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      <div className="text-xs">
                        <p className="font-semibold">
                          {t.portal.tgVerifiedBadge}
                        </p>
                        <p className="font-mono font-bold text-sm text-emerald-900 mt-0.5">
                          {tgVerifiedPhone}{' '}
                          {tgUsername ? `(${tgUsername})` : ''}
                        </p>
                        {tgVerifiedName && (
                          <p className="text-emerald-700">{tgVerifiedName}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {tgSession?.qrDataUrl && (
                        <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2">
                          <img
                            src={tgSession.qrDataUrl}
                            alt="Telegram phone verification QR code"
                            className="h-40 w-40 object-contain"
                          />
                        </div>
                      )}
                      <div className="space-y-2.5 text-center sm:text-left">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {t.portal.tgStep1Desc}
                        </p>
                        {tgSession?.telegramUrl && (
                          <a
                            href={tgSession.telegramUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 transition-colors"
                          >
                            {t.portal.tgOpenBot} (@{tgSession.botUsername})
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <p className="text-[11px] font-medium text-blue-600 animate-pulse">
                          {t.portal.tgWaiting}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {t.portal.tgStep2Title}
                  </h2>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.portal.fullNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={t.portal.fullNamePlaceholder}
                        value={regFullName}
                        onChange={(e) => setRegFullName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.portal.classLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={regClassGroup}
                        onChange={(e) => setRegClassGroup(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.portal.genderLabel}
                      </label>
                      <select
                        value={regGender}
                        onChange={(e) =>
                          setRegGender(
                            e.target.value as 'Male' | 'Female' | 'Other'
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="Male">{t.common.male}</option>
                        <option value="Female">{t.common.female}</option>
                        <option value="Other">{t.common.other}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.portal.usernameLabel} *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        placeholder={t.portal.usernamePlaceholder}
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.portal.passwordLabel} *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder={t.portal.passwordPlaceholder}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy || !tgVerifiedPhone}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {isBusy
                    ? t.portal.creatingAccountBtn
                    : t.portal.createAccountBtn}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

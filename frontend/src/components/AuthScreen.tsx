import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  LockKeyhole,
  Mail,
  Send,
  ShieldCheck,
  UserRound,
  CheckCircle2,
  Key,
  Sun,
  Moon,
  Briefcase,
  Target,
  Scale,
  X,
} from 'lucide-react';
import { pb, setSessionPersistence } from '../lib/pocketbase';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import {
  buildCleanUrlWithoutAuthParams,
  parseAuthUrlAction,
  type AuthUrlAction,
} from '../lib/auth-url';
import {
  isNativePlatform,
  openExternalAuthUrl,
  registerCapacitorDeepLinkHandler,
} from '../lib/capacitor-auth';

type TelegramUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
};

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify';
type LegalPage = 'privacy' | 'terms' | 'help';

const telegramBot = import.meta.env.VITE_TELEGRAM_BOT_USERNAME;

const LEGAL_COPY: Record<
  LegalPage,
  { titleId: string; titleEn: string; bodyId: string[]; bodyEn: string[] }
> = {
  privacy: {
    titleId: 'Kebijakan Privasi ApplyFlow',
    titleEn: 'ApplyFlow Privacy Policy',
    bodyId: [
      'Seluruh data lamaran, wawancara, CV, dan catatan karier Anda terisolasi per akun dengan aturan PocketBase owner = @request.auth.id.',
      'Token Gmail OAuth dan Telegram Bot dienkripsi AES-256-GCM saat tersimpan di server dan tidak pernah dibaca lintas akun.',
      'Pada Mode Lokal (Offline), data disimpan terpisah hanya di browser Anda pada namespace ::guest.',
    ],
    bodyEn: [
      'All application, interview, CV, and career records are strictly isolated per account using PocketBase owner = @request.auth.id rules.',
      'Gmail OAuth tokens and Telegram bot secrets are AES-256-GCM encrypted at rest on the server and isolated per user.',
      'In Local Offline Mode, records stay strictly in your browser under the isolated ::guest storage scope.',
    ],
  },
  terms: {
    titleId: 'Syarat & Ketentuan Penggunaan',
    titleEn: 'Terms of Service',
    bodyId: [
      'ApplyFlow membantu pelacakan lamaran kerja, evaluasi kesesuaian JD, dan simulasi Take Home Pay pribadi secara bertanggung jawab.',
      'Pengguna menjaga kerahasiaan kata sandi dan memastikan kepatuhan pada aturan platform rekrutmen pihak ketiga yang dihubungkan.',
    ],
    bodyEn: [
      'ApplyFlow provides personal job application tracking, JD evaluation, and Take Home Pay simulation tools.',
      'Users are responsible for safeguarding account credentials and adhering to terms of connected recruitment services.',
    ],
  },
  help: {
    titleId: 'Bantuan Masuk & Pemulihan Akun',
    titleEn: 'Sign-In & Account Recovery Help',
    bodyId: [
      'Gunakan Email & Kata Sandi terdaftar untuk mengakses workspace Cloud Anda lintas perangkat.',
      'Jika membuka tautan Verifikasi Email atau Reset Kata Sandi, formulir akan terisi otomatis atau Anda dapat menempel token secara manual.',
      'Ingin mencoba tanpa akun Cloud? Klik "Masuk Mode Lokal (Offline)" di bagian bawah form.',
    ],
    bodyEn: [
      'Sign in with your registered email and password to access your isolated Cloud workspace across devices.',
      'Opening an email verification or password reset link automatically populates the token, or you can paste it manually.',
      'Want to explore without a Cloud account? Select "Continue in Local Offline Mode" below the form.',
    ],
  },
};

export function AuthScreen({ onPreview }: { onPreview: () => void }) {
  const { locale, setLocale } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const isId = locale === 'id';
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [name, setName] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [legalModal, setLegalModal] = useState<LegalPage | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [enabledProviders, setEnabledProviders] = useState<string[]>([]);
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const handledVerifyTokens = useRef<Set<string>>(new Set());

  const applyUrlAction = useCallback(
    async (action: AuthUrlAction) => {
      if (action.type === 'legal') {
        setLegalModal(action.page);
        return;
      }
      if (action.type === 'reset') {
        setMode('reset');
        setResetToken(action.token);
        setError('');
        setNotice(
          isId
            ? 'Token pemulihan terdeteksi dari tautan. Tentukan kata sandi baru minimal 10 karakter.'
            : 'Recovery token loaded from link. Enter a new password with at least 10 characters.'
        );
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', buildCleanUrlWithoutAuthParams(window.location.href));
        }
        return;
      }
      if (action.type === 'verify') {
        setMode('verify');
        setVerificationCode(action.token);
        setError('');
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', buildCleanUrlWithoutAuthParams(window.location.href));
        }
        if (handledVerifyTokens.current.has(action.token)) return;
        handledVerifyTokens.current.add(action.token);
        setBusy(true);
        try {
          await pb.collection('users').confirmVerification(action.token);
          setMode('login');
          setVerificationCode('');
          setNotice(
            isId
              ? 'Email berhasil diverifikasi! Silakan masuk dengan akun Anda.'
              : 'Email verified successfully! You can now sign in.'
          );
        } catch (cause) {
          setError(
            cause instanceof Error
              ? cause.message
              : isId
              ? 'Token verifikasi tidak valid atau sudah kedaluwarsa.'
              : 'Verification token is invalid or expired.'
          );
        } finally {
          setBusy(false);
        }
      }
    },
    [isId]
  );

  // Discover active server OAuth providers & Telegram login capability
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      pb.collection('users').listAuthMethods({ requestKey: null }),
      pb.send<{ telegramEnabled?: boolean }>('/api/junction/auth/capabilities', {
        method: 'GET',
        requestKey: null,
      }),
    ])
      .then(([methodsRes, capRes]) => {
        if (!active) return;
        if (methodsRes.status === 'fulfilled') {
          const providers = Array.isArray(methodsRes.value?.authProviders)
            ? methodsRes.value.authProviders.map((p) => String(p.name || '').toLowerCase())
            : [];
          setEnabledProviders(providers);
        }
        if (capRes.status === 'fulfilled') {
          setTelegramEnabled(Boolean(capRes.value?.telegramEnabled));
        }
      })
      .finally(() => {
        if (active) setCapabilitiesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Parse query/hash verification, reset, legal footer routes, and Capacitor deep links
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const initial = parseAuthUrlAction(window.location.href);
      if (initial) {
        void applyUrlAction(initial);
      }
      const onHashChange = () => {
        const nextAction = parseAuthUrlAction(window.location.href);
        if (nextAction) {
          void applyUrlAction(nextAction);
        }
      };
      window.addEventListener('hashchange', onHashChange);
      const unsubDeepLink = registerCapacitorDeepLinkHandler((act) => {
        void applyUrlAction(act);
      });
      return () => {
        window.removeEventListener('hashchange', onHashChange);
        unsubDeepLink();
      };
    }
    return undefined;
  }, [applyUrlAction]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    // 1. Forgot password
    if (mode === 'forgot') {
      if (!email.trim()) {
        setError(isId ? 'Masukkan alamat email akun Anda.' : 'Enter your account email address.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').requestPasswordReset(email.trim());
        setNotice(
          isId
            ? 'Tautan pemulihan kata sandi telah dikirim ke email Anda.'
            : 'Password reset link has been sent to your inbox.'
        );
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : isId
            ? 'Gagal mengirim email reset.'
            : 'Failed to send password reset email.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // 2. Reset password with token
    if (mode === 'reset') {
      if (!resetToken.trim() || password.length < 10) {
        setError(
          isId
            ? 'Masukkan kode token dan kata sandi baru minimal 10 karakter.'
            : 'Enter the reset token and a new password with at least 10 characters.'
        );
        return;
      }
      if (password !== passwordConfirm) {
        setError(isId ? 'Konfirmasi kata sandi tidak cocok.' : 'Password confirmation does not match.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').confirmPasswordReset(resetToken.trim(), password, passwordConfirm);
        setNotice(
          isId
            ? 'Kata sandi berhasil diperbarui. Silakan masuk.'
            : 'Password updated successfully. You can now sign in.'
        );
        setPassword('');
        setPasswordConfirm('');
        setResetToken('');
        setMode('login');
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : isId
            ? 'Token tidak valid atau telah kedaluwarsa.'
            : 'Reset token is invalid or expired.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3. Email verification
    if (mode === 'verify') {
      if (!verificationCode.trim()) {
        setError(
          isId
            ? 'Tempelkan token verifikasi email dari kotak masuk Anda.'
            : 'Paste the verification token from your inbox.'
        );
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').confirmVerification(verificationCode.trim());
        setNotice(
          isId
            ? 'Email berhasil diverifikasi. Akun Anda telah aktif, silakan masuk.'
            : 'Email verified. Your account is now active, please sign in.'
        );
        setVerificationCode('');
        setMode('login');
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : isId
            ? 'Token verifikasi tidak valid atau kedaluwarsa.'
            : 'Verification token is invalid or expired.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // 4. Register
    if (mode === 'register') {
      if (!name.trim() || !email.trim() || password.length < 10) {
        setError(
          isId
            ? 'Lengkapi nama, email valid, dan kata sandi minimal 10 karakter.'
            : 'Enter your name, valid email, and a password with at least 10 characters.'
        );
        return;
      }
      if (password !== passwordConfirm) {
        setError(isId ? 'Konfirmasi kata sandi tidak sesuai.' : 'Password confirmation does not match.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').create({
          email: email.trim(),
          password,
          passwordConfirm,
          displayName: name.trim(),
          name: name.trim(),
        });
        await pb.collection('users').requestVerification(email.trim()).catch(() => {});
        try {
          setSessionPersistence(remember);
          await pb.collection('users').authWithPassword(email.trim(), password);
        } catch (authCause) {
          const authMsg = authCause instanceof Error ? authCause.message : String(authCause);
          if (/verification/i.test(authMsg) || (authCause as { status?: number })?.status === 403) {
            setMode('verify');
            setNotice(
              isId
                ? `Akun dibuat! Tautan dan token verifikasi telah dikirim ke ${email.trim()}.`
                : `Account created! A verification email has been sent to ${email.trim()}.`
            );
          } else {
            throw authCause;
          }
        }
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : isId
            ? 'Gagal membuat akun.'
            : 'Could not create account.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // 5. Login (do not reject valid pre-existing users with shorter admin-set passwords client-side)
    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError(
          isId
            ? 'Masukkan email dan kata sandi akun Anda.'
            : 'Enter your account email and password.'
        );
        return;
      }
      setBusy(true);
      try {
        setSessionPersistence(remember);
        await pb.collection('users').authWithPassword(email.trim(), password);
      } catch (cause) {
        const msg =
          cause instanceof Error
            ? cause.message
            : isId
            ? 'Email atau kata sandi tidak sesuai.'
            : 'Invalid email or password.';
        const errStatus = (cause as { status?: number })?.status;
        if (/verification/i.test(msg) || errStatus === 403) {
          setMode('verify');
          setError(
            isId
              ? 'Email akun Anda belum diverifikasi. Periksa kotak masuk atau kirim ulang email verifikasi.'
              : 'Your email address is not verified yet. Check your inbox or resend verification.'
          );
        } else {
          setError(msg);
        }
      } finally {
        setBusy(false);
      }
    }
  };

  const social = async (provider: 'google' | 'github') => {
    setError('');
    setBusy(true);
    try {
      setSessionPersistence(remember);
      await pb.collection('users').authWithOAuth2({
        provider,
        ...(isNativePlatform()
          ? {
              urlCallback: (url: string) => {
                void openExternalAuthUrl(url);
              },
            }
          : {}),
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : isId
          ? `Login ${provider} gagal.`
          : `${provider} sign-in failed.`
      );
    } finally {
      setBusy(false);
    }
  };

  const hasGoogle = enabledProviders.includes('google');
  const hasGithub = enabledProviders.includes('github');
  const hasTelegram = Boolean(telegramBot) && telegramEnabled;
  const hasAnySocial = hasGoogle || hasGithub || hasTelegram;

  const title =
    mode === 'forgot' ? (
      <>
        {isId ? 'Pulihkan akses' : 'Recover your'}
        <br />
        <em>{isId ? 'ruang kerja Anda.' : 'next move.'}</em>
      </>
    ) : mode === 'reset' ? (
      <>
        {isId ? 'Atur ulang' : 'Set a fresh'}
        <br />
        <em>{isId ? 'kata sandi baru.' : 'master key.'}</em>
      </>
    ) : mode === 'verify' ? (
      <>
        {isId ? 'Konfirmasi' : 'Confirm your'}
        <br />
        <em>{isId ? 'alamat email.' : 'inbox address.'}</em>
      </>
    ) : mode === 'register' ? (
      <>
        {isId ? 'Bangun alur' : 'Own every stage of'}
        <br />
        <em>{isId ? 'karier terstruktur.' : 'your career funnel.'}</em>
      </>
    ) : (
      <>
        {isId ? 'Kelola setiap' : 'Your next move,'}
        <br />
        <em>{isId ? 'peluang karier.' : 'kept private.'}</em>
      </>
    );

  const lede =
    mode === 'forgot'
      ? isId
        ? 'Kami akan mengirimkan tautan pemulihan kata sandi ke alamat email akun Anda.'
        : 'We will send a secure reset link to your account email.'
      : mode === 'reset'
      ? isId
        ? 'Masukkan kode token reset dan tentukan kata sandi baru minimal 10 karakter.'
        : 'Enter your reset token and set a strong password with at least 10 characters.'
      : mode === 'verify'
      ? isId
        ? 'Periksa kotak masuk Anda lalu tempelkan token verifikasi untuk mengaktifkan akun.'
        : 'Check your inbox and paste the verification token to activate your workspace.'
      : mode === 'register'
      ? isId
        ? 'Catat lamaran, evaluasi kecocokan CV, jadwal wawancara, dan bandingkan penawaran gaji dalam satu tempat.'
        : 'Track applications, evaluate role fit, schedule interviews, and compare compensation in one workspace.'
      : isId
      ? 'Satu ruang kerja terenkripsi untuk melacak lamaran, wawancara, dan simulasi Take Home Pay.'
      : 'One isolated workspace to keep every application, contact, interview, and CV experiment organized.';

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <div className="flex items-center justify-between gap-3 auth-brand">
          <div className="brand" style={{ minWidth: 0 }}>
            <div className="brand-mark">AF</div>
            <div>
              <strong>ApplyFlow</strong>
              <span>Career CRM &amp; Funnel</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="arc-pill-group text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setLocale('id')}
                className={`arc-pill-button px-2 py-0.5 ${locale === 'id' ? 'active' : ''}`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`arc-pill-button px-2 py-0.5 ${locale === 'en' ? 'active' : ''}`}
              >
                EN
              </button>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Toggle theme"
              title={isDark ? 'Mode Terang' : 'Mode Gelap'}
            >
              {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="eyebrow" style={{ margin: 0 }}>
            {isId ? 'RUANG KERJA KARIER PRIVAT' : 'PRIVATE CAREER WORKSPACE'}
          </span>
          <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-semibold">
            {mode.toUpperCase()}
          </span>
        </div>

        <h1>{title}</h1>
        <p className="auth-lede">{lede}</p>

        {/* Render OAuth buttons strictly from active server providers */}
        {['login', 'register'].includes(mode) && hasAnySocial && (
          <>
            <div className="social-grid">
              {hasGoogle && (
                <button
                  type="button"
                  className="social-button"
                  disabled={busy}
                  onClick={() => social('google')}
                >
                  <span className="google-g">G</span> Google
                </button>
              )}
              {hasGithub && (
                <button
                  type="button"
                  className="social-button"
                  disabled={busy}
                  onClick={() => social('github')}
                >
                  <Github size={16} /> GitHub
                </button>
              )}
              {hasTelegram && (
                <TelegramButton
                  busy={busy}
                  remember={remember}
                  onBusyChange={setBusy}
                  onError={setError}
                />
              )}
            </div>
            <div className="auth-divider">
              <span>{isId ? 'atau lanjutkan dengan email' : 'or continue with email'}</span>
            </div>
          </>
        )}

        {['login', 'register'].includes(mode) && capabilitiesLoaded && !hasAnySocial && (
          <div className="mb-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-[11px] text-zinc-500 dark:text-zinc-400">
            <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
            <span>
              {isId
                ? 'Autentikasi aktif saat ini menggunakan Email & Kata Sandi terenkripsi.'
                : 'Active authentication uses encrypted Email & Password.'}
            </span>
          </div>
        )}

        <form onSubmit={submit}>
          {/* Mode Register: Name */}
          {mode === 'register' && (
            <label>
              <UserRound size={15} /> {isId ? 'Nama Lengkap' : 'Name'}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={isId ? 'Nama lengkap Anda' : 'Your full name'}
                autoComplete="name"
              />
            </label>
          )}

          {/* Mode Login, Register, Forgot: Email */}
          {['login', 'register', 'forgot'].includes(mode) && (
            <label>
              <Mail size={15} /> Email
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@domain.com"
                type="email"
                autoComplete="email"
              />
            </label>
          )}

          {/* Mode Reset Password: Token */}
          {mode === 'reset' && (
            <label>
              <Key size={15} /> {isId ? 'Token Pemulihan' : 'Reset Token'}
              <input
                value={resetToken}
                onChange={(event) => setResetToken(event.target.value)}
                placeholder={isId ? 'Tempel token dari email' : 'Paste token from email'}
              />
            </label>
          )}

          {/* Mode Verify: Email & Token */}
          {mode === 'verify' && (
            <>
              <label>
                <Mail size={15} /> Email
                <input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@domain.com"
                  type="email"
                  autoComplete="email"
                />
              </label>
              <label>
                <CheckCircle2 size={15} /> {isId ? 'Token Verifikasi Email' : 'Email Verification Token'}
                <input
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value)}
                  placeholder={isId ? 'Tempel token dari tautan email' : 'Paste token from email link'}
                />
              </label>
              <div className="form-options">
                <button
                  type="button"
                  className="inline-link"
                  disabled={busy}
                  onClick={async () => {
                    if (!email.trim()) {
                      setError(isId ? 'Masukkan email terlebih dahulu.' : 'Enter your email first.');
                      return;
                    }
                    setError('');
                    setNotice('');
                    setBusy(true);
                    try {
                      await pb.collection('users').requestVerification(email.trim());
                      setNotice(
                        isId
                          ? `Tautan verifikasi baru telah dikirim ke ${email.trim()}.`
                          : `A fresh verification email was sent to ${email.trim()}.`
                      );
                    } catch (cause) {
                      setError(
                        cause instanceof Error
                          ? cause.message
                          : isId
                          ? 'Gagal mengirim ulang verifikasi.'
                          : 'Failed to resend verification email.'
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {isId ? 'Kirim Ulang Email Verifikasi' : 'Resend Verification Email'}
                </button>
              </div>
            </>
          )}

          {/* Password fields for Login, Register, Reset */}
          {['login', 'register', 'reset'].includes(mode) && (
            <label>
              <LockKeyhole size={15} />{' '}
              {mode === 'reset' ? (isId ? 'Kata Sandi Baru' : 'New Password') : isId ? 'Kata Sandi' : 'Password'}
              <div className="password-field">
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={
                    mode === 'login'
                      ? isId
                        ? 'Masukkan kata sandi akun'
                        : 'Enter your password'
                      : isId
                      ? 'Minimal 10 karakter'
                      : 'At least 10 characters'
                  }
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' || mode === 'reset' ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          )}

          {/* Password Confirm for Register and Reset */}
          {['register', 'reset'].includes(mode) && (
            <label>
              <LockKeyhole size={15} /> {isId ? 'Konfirmasi Kata Sandi' : 'Confirm Password'}
              <div className="password-field">
                <input
                  value={passwordConfirm}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  placeholder={isId ? 'Ulangi kata sandi' : 'Re-enter password'}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                />
              </div>
            </label>
          )}

          {/* Form Options on Login */}
          {mode === 'login' && (
            <div className="form-options">
              <label className="check-option">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />{' '}
                {isId ? 'Ingat sesi' : 'Remember me'}
              </label>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setNotice('');
                  }}
                >
                  {isId ? 'Lupa kata sandi?' : 'Forgot password?'}
                </button>
              </div>
            </div>
          )}

          {error && <p className="auth-error">{error}</p>}
          {notice && (
            <p className="auth-notice">
              <ShieldCheck size={15} /> {notice}
            </p>
          )}

          <button className="primary full" disabled={busy} type="submit">
            {busy
              ? isId
                ? 'Memproses...'
                : 'Processing...'
              : mode === 'forgot'
              ? isId
                ? 'Kirim tautan pemulihan'
                : 'Send reset link'
              : mode === 'reset'
              ? isId
                ? 'Simpan kata sandi baru'
                : 'Save new password'
              : mode === 'verify'
              ? isId
                ? 'Verifikasi & lanjutkan'
                : 'Verify and continue'
              : mode === 'register'
              ? isId
                ? 'Buat ruang kerja privat'
                : 'Create private workspace'
              : isId
              ? 'Masuk ke Ruang Kerja'
              : 'Sign in'}
            {!busy && <ArrowRight size={16} />}
          </button>
        </form>

        {/* Navigation between auth modes */}
        <div className="flex flex-col gap-2 mt-4">
          {mode !== 'login' && (
            <button
              type="button"
              className="auth-switch"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
            >
              <KeyRound size={14} /> {isId ? 'Kembali ke halaman masuk' : 'Back to sign in'}
            </button>
          )}

          {mode === 'login' && (
            <button
              type="button"
              className="auth-switch"
              onClick={() => {
                setMode('register');
                setError('');
                setNotice('');
              }}
            >
              {isId ? 'Belum punya akun? Buat ruang kerja gratis' : 'New here? Create an account'}
            </button>
          )}

          <div className="flex items-center justify-center gap-3 text-[11px] text-zinc-400 mt-1">
            <button
              type="button"
              className="inline-link"
              onClick={() => {
                setMode('verify');
                setError('');
                setNotice('');
              }}
            >
              {isId ? 'Verifikasi Email' : 'Verify Email'}
            </button>
            <span>·</span>
            <button
              type="button"
              className="inline-link"
              onClick={() => {
                setMode('reset');
                setError('');
                setNotice('');
              }}
            >
              {isId ? 'Punya Token Reset?' : 'Have Reset Token?'}
            </button>
          </div>
        </div>

        <div className="auth-foot">
          <button className="preview-link" type="button" onClick={onPreview}>
            {isId ? 'Masuk Mode Lokal (Offline)' : 'Continue in Local Offline Mode'}
          </button>
          <span className="inline-flex items-center gap-1.5">
            <button
              type="button"
              className="inline-link"
              onClick={() => setLegalModal('privacy')}
            >
              Privacy
            </button>
            <span>·</span>
            <button
              type="button"
              className="inline-link"
              onClick={() => setLegalModal('terms')}
            >
              Terms
            </button>
            <span>·</span>
            <button
              type="button"
              className="inline-link"
              onClick={() => setLegalModal('help')}
            >
              Help
            </button>
          </span>
        </div>
      </section>

      <aside className="auth-aside">
        <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
          <span className="inline-flex items-center gap-2 text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            {isId ? 'ARSITEKTUR PRIVAT' : 'ISOLATED RUNTIME'}
          </span>
          <span>PocketBase + SQLite</span>
        </div>

        <div className="space-y-6 my-auto py-8 max-w-lg">
          <div className="auth-quote">
            {isId
              ? 'Semua lamaran, riset lowongan, wawancara, dan hitung THP dalam satu alur rapi.'
              : 'Track every application, role fit score, interview, and compensation offer in one flow.'}
          </div>

          <div className="grid gap-3">
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center flex-shrink-0">
                <Briefcase size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {isId ? 'Hierarki Pipeline Monotonik' : 'Monotonic Funnel Integrity'}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {isId
                    ? 'Progres lamaran bergerak maju dari Wishlist ke Offer tanpa tertimpa notifikasi lama.'
                    : 'Progress advances cleanly from Wishlist to Offer without late notifications downgrading stages.'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.1] text-zinc-200 flex items-center justify-center flex-shrink-0">
                <Target size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {isId ? 'Evaluasi Kecocokan & Dealbreaker' : 'Deterministic Triage & Fit Engine'}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {isId
                    ? 'Uji syarat lowongan terhadap keahlian dan batas gaji sebelum mengirim lamaran.'
                    : 'Screen job descriptions against your skills and expectations before applying.'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.1] text-zinc-200 flex items-center justify-center flex-shrink-0">
                <Scale size={16} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {isId ? 'Simulasi Gaji Nett PPh 21 TER & BPJS' : 'Net Take Home Pay Calculator'}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {isId
                    ? 'Bandingkan kompensasi paket penawaran, potongan pajak, hingga biaya komuter.'
                    : 'Compare offer compensation packages side by side after tax, deductions, and commute cost.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-aside-foot">
          <span>owner = @request.auth.id · AES-256 Token Vault</span>
          <i />
        </div>
      </aside>

      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalModal(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {isId ? LEGAL_COPY[legalModal].titleId : LEGAL_COPY[legalModal].titleEn}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close modal"
                className="p-1 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {(isId ? LEGAL_COPY[legalModal].bodyId : LEGAL_COPY[legalModal].bodyEn).map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                className="primary compact-btn"
                onClick={() => setLegalModal(null)}
              >
                {isId ? 'Tutup' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function TelegramButton({
  busy,
  remember,
  onBusyChange,
  onError,
}: {
  busy: boolean;
  remember: boolean;
  onBusyChange: (next: boolean) => void;
  onError: (message: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current || !telegramBot) return;
    window.onTelegramAuth = async (user: TelegramUser) => {
      onBusyChange(true);
      try {
        setSessionPersistence(remember);
        const auth = await pb.send<{ token: string; record: Record<string, unknown> }>(
          '/api/junction/telegram',
          { method: 'POST', body: user }
        );
        pb.authStore.save(auth.token, auth.record);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : 'Login Telegram gagal.');
      } finally {
        onBusyChange(false);
      }
    };
    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.dataset.telegramLogin = telegramBot;
    script.dataset.size = 'large';
    script.dataset.userpic = 'false';
    script.dataset.onauth = 'onTelegramAuth(user)';
    script.onerror = () => {
      onError('Widget login Telegram gagal dimuat.');
    };
    root.current.appendChild(script);
    return () => {
      delete window.onTelegramAuth;
      root.current?.replaceChildren();
    };
  }, [remember, onBusyChange, onError]);

  return (
    <div className="telegram-button" ref={root} aria-label="Continue with Telegram">
      <Send size={16} />
      <span>{busy ? 'Connecting...' : 'Telegram'}</span>
    </div>
  );
}

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramUser) => void;
  }
}

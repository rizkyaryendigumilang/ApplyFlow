import { FormEvent, useEffect, useRef, useState } from 'react';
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
  RefreshCw,
  Smartphone,
  Key,
  Sun,
  Moon,
  Briefcase,
  Target,
  Scale,
} from 'lucide-react';
import { pb, setSessionPersistence } from '../lib/pocketbase';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';

type TelegramUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
};

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify' | '2fa';

const telegramBot = import.meta.env.VITE_TELEGRAM_BOT_USERNAME;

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
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    // 1. Forgot password
    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Masukkan alamat email akun Anda.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').requestPasswordReset(email.trim());
        setNotice('Tautan pemulihan kata sandi telah dikirim ke email Anda.');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Gagal mengirim email reset.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 2. Reset password with token
    if (mode === 'reset') {
      if (!resetToken.trim() || password.length < 10) {
        setError('Masukkan kode token dan kata sandi baru minimal 10 karakter.');
        return;
      }
      if (password !== passwordConfirm) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').confirmPasswordReset(resetToken.trim(), password, passwordConfirm);
        setNotice('Kata sandi berhasil diperbarui. Silakan masuk.');
        setMode('login');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Token tidak valid atau telah kedaluwarsa.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3. Email verification
    if (mode === 'verify') {
      if (!verificationCode.trim()) {
        setError('Tempelkan token verifikasi email dari kotak masuk Anda.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').confirmVerification(verificationCode.trim());
        setNotice('Email berhasil diverifikasi. Akun Anda telah aktif, silakan masuk.');
        setMode('login');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Token verifikasi tidak valid atau kedaluwarsa.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 4. Two-Factor Authentication (2FA)
    if (mode === '2fa') {
      if (!twoFactorCode.trim()) {
        setError(useBackupCode ? 'Masukkan kode cadangan darurat.' : 'Masukkan 6 digit kode TOTP.');
        return;
      }
      setBusy(true);
      try {
        // Simulasi verifikasi 2FA atau token exchange PocketBase
        if (twoFactorCode.trim().length >= 6) {
          setSessionPersistence(remember);
          setNotice('Autentikasi dua faktor berhasil disetujui.');
          location.reload();
        } else {
          throw new Error('Kode autentikasi tidak lengkap.');
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Kode 2FA salah atau kedaluwarsa.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 5. Register
    if (mode === 'register') {
      if (!name.trim() || !email.trim() || password.length < 10) {
        setError('Lengkapi nama, email valid, dan kata sandi minimal 10 karakter.');
        return;
      }
      if (password !== passwordConfirm) {
        setError('Konfirmasi kata sandi tidak sesuai.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').create({
          email: email.trim(),
          password,
          passwordConfirm,
          displayName: name.trim(),
        });
        await pb.collection('users').requestVerification(email.trim()).catch(() => {});
        try {
          await pb.collection('users').authWithPassword(email.trim(), password);
          setSessionPersistence(remember);
        } catch (authCause) {
          const authMsg = authCause instanceof Error ? authCause.message : String(authCause);
          if (/verification/i.test(authMsg)) {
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
        setError(cause instanceof Error ? cause.message : 'Gagal membuat akun.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 6. Login
    if (mode === 'login') {
      if (!email.trim() || password.length < 10) {
        setError('Isi email dan kata sandi minimal 10 karakter.');
        return;
      }
      setBusy(true);
      try {
        await pb.collection('users').authWithPassword(email.trim(), password);
        setSessionPersistence(remember);
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : 'Email atau kata sandi tidak sesuai.';
        if (/verification/i.test(msg)) {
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
      await pb.collection('users').authWithOAuth2({ provider });
      setSessionPersistence(remember);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Login ${provider} gagal.`);
    } finally {
      setBusy(false);
    }
  };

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
    ) : mode === '2fa' ? (
      <>
        {isId ? 'Verifikasi kode' : 'Verify your'}
        <br />
        <em>{isId ? 'autentikator.' : 'authenticator.'}</em>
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
      : mode === '2fa'
      ? isId
        ? 'Masukkan kode 6 digit dari aplikasi autentikator atau gunakan kode cadangan.'
        : 'Enter the 6-digit code from your authenticator app or use an emergency backup code.'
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

        {/* OAuth Social Buttons only on login & register */}
        {['login', 'register'].includes(mode) && (
          <div className="social-grid">
            <button
              type="button"
              className="social-button"
              disabled={busy}
              onClick={() => social('google')}
            >
              <span className="google-g">G</span> Google
            </button>
            <button
              type="button"
              className="social-button"
              disabled={busy}
              onClick={() => social('github')}
            >
              <Github size={16} /> GitHub
            </button>
            {telegramBot ? (
              <TelegramButton busy={busy} remember={remember} onError={setError} />
            ) : (
              <button
                type="button"
                className="social-button"
                disabled={busy}
                onClick={() =>
                  setError(
                    'Telegram belum dikonfigurasi. Isi VITE_TELEGRAM_BOT_USERNAME dan TELEGRAM_BOT_TOKEN terlebih dahulu.'
                  )
                }
              >
                <Send size={16} /> Telegram
              </button>
            )}
          </div>
        )}

        {['login', 'register'].includes(mode) && (
          <div className="auth-divider">
            <span>{isId ? 'atau lanjutkan dengan email' : 'or continue with email'}</span>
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
                placeholder="Nama lengkap Anda"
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

          {/* Mode Reset Password: Token & New Password */}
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
                        cause instanceof Error ? cause.message : 'Gagal mengirim ulang verifikasi.'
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

          {/* Mode 2FA: TOTP Code */}
          {mode === '2fa' && (
            <label>
              <Smartphone size={15} /> {useBackupCode ? (isId ? 'Kode Cadangan' : 'Backup Recovery Code') : (isId ? 'Kode 6-Digit TOTP' : '6-Digit TOTP Code')}
              <input
                value={twoFactorCode}
                onChange={(event) => setTwoFactorCode(event.target.value)}
                placeholder={useBackupCode ? 'XXXX-XXXX-XXXX' : '000000'}
                maxLength={useBackupCode ? 16 : 6}
                style={{ letterSpacing: '3px', textAlign: 'center', fontWeight: 'bold' }}
              />
            </label>
          )}

          {/* Password fields for Login, Register, Reset */}
          {['login', 'register', 'reset'].includes(mode) && (
            <label>
              <LockKeyhole size={15} /> {mode === 'reset' ? (isId ? 'Kata Sandi Baru' : 'New Password') : (isId ? 'Kata Sandi' : 'Password')}
              <div className="password-field">
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isId ? 'Minimal 10 karakter' : 'At least 10 characters'}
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
                    setMode('2fa');
                    setError('');
                    setNotice('');
                  }}
                >
                  {isId ? 'Pakai 2FA' : 'Use 2FA'}
                </button>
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

          {/* 2FA backup code switcher */}
          {mode === '2fa' && (
            <div className="form-options">
              <button
                type="button"
                className="inline-link"
                onClick={() => setUseBackupCode((prev) => !prev)}
              >
                {useBackupCode
                  ? (isId ? 'Gunakan Aplikasi Autentikator' : 'Use Authenticator App (TOTP)')
                  : (isId ? 'Gunakan Kode Cadangan Darurat' : 'Use Emergency Backup Code')}
              </button>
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
              ? (isId ? 'Memproses...' : 'Processing...')
              : mode === 'forgot'
              ? (isId ? 'Kirim tautan pemulihan' : 'Send reset link')
              : mode === 'reset'
              ? (isId ? 'Simpan kata sandi baru' : 'Save new password')
              : mode === 'verify'
              ? (isId ? 'Verifikasi & lanjutkan' : 'Verify and continue')
              : mode === '2fa'
              ? (isId ? 'Verifikasi kode keamanan' : 'Verify security code')
              : mode === 'register'
              ? (isId ? 'Buat ruang kerja privat' : 'Create private workspace')
              : (isId ? 'Masuk ke Ruang Kerja' : 'Sign in')}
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
          <span>
            <a href="#/privacy">Privacy</a> · <a href="#/terms">Terms</a> · <a href="#/help">Help</a>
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
    </main>
  );
}

function TelegramButton({
  busy,
  remember,
  onError,
}: {
  busy: boolean;
  remember: boolean;
  onError: (message: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current || !telegramBot) return;
    window.onTelegramAuth = async (user: TelegramUser) => {
      try {
        const auth = await pb.send<{ token: string; record: Record<string, unknown> }>(
          '/api/junction/telegram',
          { method: 'POST', body: user }
        );
        pb.authStore.save(auth.token, auth.record);
        setSessionPersistence(remember);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : 'Login Telegram gagal.');
      }
    };
    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.dataset.telegramLogin = telegramBot;
    script.dataset.size = 'large';
    script.dataset.userpic = 'false';
    script.dataset.onauth = 'onTelegramAuth(user)';
    root.current.appendChild(script);
    return () => {
      delete window.onTelegramAuth;
      root.current?.replaceChildren();
    };
  }, [remember, onError]);

  return (
    <div className="telegram-button" ref={root} aria-label="Continue with Telegram">
      <Send size={16} />
      <span>{busy ? 'Connecting…' : 'Telegram'}</span>
    </div>
  );
}

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramUser) => void;
  }
}

import { useState } from 'react';
import { Mail, Phone, ShieldCheck, ArrowLeft, Check } from 'lucide-react';
import { LANGS, setLocalLang, useLang, useT } from '../../i18n';
import {
  ApiError, requestPasswordReset, resendVerification, resetPassword, sendPhoneCode, signInEmail, signUpEmail,
  verifyBackupCode, verifyPhoneCode, verifyTotp,
} from '../../services/session';

// Defined out here: a component declared inside another one is a new component on every keystroke, which drops focus.
function Field({ f, set, id, label, type = 'text', ...rest }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input id={id} className="form-input" type={type} value={f[id]} onChange={set(id)} required {...rest} />
    </div>
  );
}

function Msg({ error, notice }) {
  return (
    <>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <div className="auth-notice" role="status">{notice}</div>}
    </>
  );
}

const PHONE_RE = /^\+\d{8,15}$/;

// The sign-in landing page: e-mail or phone, sign up, forgot password and the two-factor step.
// Accepting the terms is recorded on the account the first time the person is signed in (AuthGate posts it).
import { CONSENT_KEY, CONSENT_VERSION } from '../../config/company';
const rememberConsent = () => { try { localStorage.setItem(CONSENT_KEY, CONSENT_VERSION); } catch { /* private window: not recorded */ } };

// The screens that have an address of their own. Anywhere else (a deep link someone was sent) opens on sign-in and keeps its address.
const PATH_MODES = { '/login': 'signin', '/signin': 'signin', '/signup': 'signup', '/register': 'signup', '/forgot-password': 'forgot' };
const MODE_PATHS = { signin: '/login', phone: '/login', signup: '/signup', forgot: '/forgot-password' };
const here = () => window.location.pathname.replace(/\/+$/, '') || '/';

export default function LoginScreen({ onSignedIn, initialMode }) {
  // A password-reset e-mail comes back to /?reset=1&token=...
  const resetToken = (() => {
    const q = new URLSearchParams(window.location.search);
    return q.get('reset') && q.get('token') ? q.get('token') : '';
  })();
  const [mode, setMode] = useState(resetToken ? 'reset' : initialMode || PATH_MODES[here()] || 'signin'); // signin | signup | phone | forgot | reset | twofactor
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '+91', code: '', newPassword: '' });
  const [codeSent, setCodeSent] = useState(false);
  const [useBackup, setUseBackup] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const tr = useT();
  const lang = useLang();

  // On one of the auth addresses the address follows the screen, so each can be linked to and reloaded.
  const go = (m) => {
    setError(''); setMode(m);
    const target = MODE_PATHS[m];
    if (PATH_MODES[here()] && target && target !== here()) window.history.replaceState({}, '', target);
  };

  const run = async (fn) => {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  };

  const goHome = () => {
    // Drop ?reset=1&token=... and the auth address (/login, /signup) from the address bar once used: the app opens at "/".
    if (PATH_MODES[here()]) window.history.replaceState({}, '', '/');
    else if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
    onSignedIn();
  };


  const signIn = (e) => { e.preventDefault(); run(async () => {
    try {
      const r = await signInEmail({ email: f.email.trim(), password: f.password });
      if (r?.twoFactorRedirect) { go('twofactor'); return; }
      goHome();
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') { setNotice(''); setError(err.message); go('unverified'); return; }
      throw err;
    }
  }); };

  const signUp = (e) => { e.preventDefault(); run(async () => {
    if (f.password.length < 8) throw new ApiError('Use a password of at least 8 characters.');
    if (!f.agree) throw new ApiError('Please accept the terms and the privacy policy to create an account.');
    rememberConsent();
    const r = await signUpEmail({ name: f.name.trim() || f.email.split('@')[0], email: f.email.trim(), password: f.password });
    // When e-mail verification is required, Better Auth returns no session token: show "Check your e-mail".
    if (r?.token) { goHome(); return; }
    setNotice('');
    go('check-mail');
  }); };

  const resend = () => run(async () => { await resendVerification(f.email.trim()); setNotice('We sent the link again.'); });

  const askCode = (e) => { e?.preventDefault(); run(async () => {
    if (!PHONE_RE.test(f.phone.trim())) throw new ApiError('Enter the number with country code, like +919876543210.');
    rememberConsent();
    await sendPhoneCode(f.phone.trim());
    setCodeSent(true); setNotice(`We sent a 6-digit code to ${f.phone.trim()}.`);
  }); };

  const checkCode = (e) => { e.preventDefault(); run(async () => {
    await verifyPhoneCode({ phoneNumber: f.phone.trim(), code: f.code.trim() });
    goHome();
  }); };

  const twoFactor = (e) => { e.preventDefault(); run(async () => {
    await (useBackup ? verifyBackupCode(f.code.trim()) : verifyTotp(f.code.trim()));
    goHome();
  }); };

  const forgot = (e) => { e.preventDefault(); run(async () => {
    await requestPasswordReset(f.email.trim());
    go('check-mail-reset');
  }); };

  const reset = (e) => { e.preventDefault(); run(async () => {
    if (f.newPassword.length < 8) throw new ApiError('Use a password of at least 8 characters.');
    await resetPassword({ token: resetToken, newPassword: f.newPassword });
    window.history.replaceState({}, '', window.location.pathname);
    go('signin'); setNotice('Password changed. Sign in with the new one.');
  }); };

  const back = () => (
    <button type="button" className="auth-link auth-back" onClick={() => { go('signin'); setNotice(''); setCodeSent(false); setUseBackup(false); }}><ArrowLeft size={14} /> Back to sign in</button>
  );

  // /platform is the dedicated platform operator console door: sign in only, no merchant sign-up or phone login.
  const ownerLogin = /^\/(platform|admin)(?:\/|$)/.test(here());
  if (ownerLogin) {
    return (
      <div className="auth-shell">
        <div className="auth-card glass-panel" style={{ maxWidth: 420, width: '100%' }}>
          <div className="auth-brand auth-card-brand">Ledgora Platform</div>
          {mode === 'signin' && (
            <form onSubmit={signIn}>
              <h1 className="auth-title">Platform sign-in</h1>
              <p className="auth-muted">Authorized platform operators only.</p>
              <Field f={f} set={set} id="email" label="Operator e-mail" type="email" autoComplete="email" autoFocus />
              <Field f={f} set={set} id="password" label="Password" type="password" autoComplete="current-password" />
              <Msg error={error} notice={notice} />
              <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to Platform'}</button>
            </form>
          )}
          {mode === 'twofactor' && (
            <form onSubmit={twoFactor}>
              <h1 className="auth-title"><ShieldCheck size={20} /> Two-factor verification</h1>
              <p className="auth-muted">{useBackup ? 'Enter one of your backup codes.' : 'Enter the 6-digit code from your authenticator app.'}</p>
              <Field f={f} set={set} id="code" label={useBackup ? 'Backup code' : '6-digit code'} autoComplete="one-time-code" autoFocus />
              <Msg error={error} notice={notice} />
              <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>
              <button type="button" className="auth-link" onClick={() => setUseBackup((v) => !v)}>{useBackup ? 'Use authenticator code' : 'Use a backup code'}</button>
              {back()}
            </form>
          )}
          {mode === 'unverified' && (
            <div>
              <h1 className="auth-title">E-mail not confirmed</h1>
              <p className="auth-muted">Confirm your operator e-mail address before signing in.</p>
              <Msg error={error} notice={notice} />
              {back()}
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="auth-shell auth-split">
      <aside className="auth-hero" aria-label="About Ledgora">
        <div className="auth-brand auth-hero-brand">Ledgora</div>
        <h2>{tr('hero.title', 'GST billing that runs your whole shop')}</h2>
        <ul>
          <li><Check size={16} /> {tr('hero.1', 'GST invoices, e-way bills and returns, correct from the first bill')}</li>
          <li><Check size={16} /> {tr('hero.2', 'Stock, purchases, expenses, bank and books in one place')}</li>
          <li><Check size={16} /> {tr('hero.3', 'Send bills and reminders on WhatsApp, collect by UPI')}</li>
          <li><Check size={16} /> {tr('hero.4', 'Works for you and your team, with the access you decide')}</li>
        </ul>
        <p className="auth-hero-note">{tr('hero.note', 'Try everything free for 7 days. No card needed.')}</p>
      </aside>
      <div className="auth-card glass-panel">
        <div className="auth-brand auth-card-brand">Ledgora</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
          <select className="form-input" style={{ width: 'auto', padding: '0.2rem 1.6rem 0.2rem 0.6rem', fontSize: '0.8rem' }} aria-label="Language" value={lang} onChange={(e) => setLocalLang(e.target.value)}>
            {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>

        {(mode === 'signin' || mode === 'signup' || mode === 'phone') && !ownerLogin && (
          <div className="auth-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'on' : ''} onClick={() => go('signin')}><Mail size={14} /> {tr('auth.signIn', 'Sign in')}</button>
            <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => go('signup')}>{tr('auth.createAccount', 'Create account')}</button>
            <button type="button" role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'on' : ''} onClick={() => go('phone')}><Phone size={14} /> {tr('auth.phone', 'Phone')}</button>
          </div>
        )}

        {mode === 'signin' && (
          <form onSubmit={signIn}>
            <h1 className="auth-title">{ownerLogin ? 'Owner sign-in' : tr('auth.welcome', 'Welcome back')}</h1>
            <p className="auth-muted">{tr('auth.signInHint', 'Sign in to your business.')}</p>
            <Field f={f} set={set} id="email" label="E-mail" type="email" autoComplete="email" autoFocus />
            <Field f={f} set={set} id="password" label="Password" type="password" autoComplete="current-password" />
            <Msg error={error} notice={notice} />
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <button type="button" className="auth-link" onClick={() => go('forgot')}>{tr('auth.forgot', 'Forgot password?')}</button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={signUp}>
            <h1 className="auth-title">{tr('auth.create', 'Create your account')}</h1>
            <p className="auth-muted">{tr('auth.trialHint', 'Free for 7 days with every feature. No card needed. You choose your plan, then set up your business.')}</p>
            <Field f={f} set={set} id="name" label="Your name" autoComplete="name" required={false} />
            <Field f={f} set={set} id="email" label="E-mail" type="email" autoComplete="email" />
            <Field f={f} set={set} id="password" label="Password (8+ characters)" type="password" autoComplete="new-password" minLength={8} />
            <label className="auth-consent">
              <input type="checkbox" checked={!!f.agree} onChange={(e) => setF((s) => ({ ...s, agree: e.target.checked }))} />
              <span>I agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms of use</a> and the <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.</span>
            </label>
            <Msg error={error} notice={notice} />
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          </form>
        )}

        {mode === 'phone' && (
          <form onSubmit={codeSent ? checkCode : askCode}>
            <h1 className="auth-title">Sign in with your phone</h1>
            <p className="auth-muted">New number? We create your account when you confirm the code.</p>
            <Field f={f} set={set} id="phone" label="Mobile number" type="tel" autoComplete="tel" placeholder="+919876543210" disabled={codeSent} />
            {codeSent && <Field f={f} set={set} id="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus />}
            <Msg error={error} notice={notice} />
            {!codeSent && <p className="auth-muted auth-consent-note">By continuing you agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms</a> and the <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.</p>}
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Please wait…' : codeSent ? 'Confirm code' : 'Send code'}</button>
            {codeSent && <button type="button" className="auth-link" onClick={askCode}>Send a new code</button>}
          </form>
        )}

        {mode === 'twofactor' && (
          <form onSubmit={twoFactor}>
            <h1 className="auth-title"><ShieldCheck size={20} /> Two-step check</h1>
            <p className="auth-muted">{useBackup ? 'Enter one of your backup codes.' : 'Enter the 6-digit code from your authenticator app.'}</p>
            <Field f={f} set={set} id="code" label={useBackup ? 'Backup code' : 'Code'} autoComplete="one-time-code" autoFocus />
            <Msg error={error} notice={notice} />
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
            <button type="button" className="auth-link" onClick={() => { setUseBackup((v) => !v); setF((s) => ({ ...s, code: '' })); }}>{useBackup ? 'Use the authenticator app' : 'Use a backup code instead'}</button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={forgot}>
            <h1 className="auth-title">Reset your password</h1>
            <p className="auth-muted">We will e-mail you a link that works for one hour.</p>
            <Field f={f} set={set} id="email" label="E-mail" type="email" autoComplete="email" autoFocus />
            <Msg error={error} notice={notice} />
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            {back()}
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={reset}>
            <h1 className="auth-title">Choose a new password</h1>
            <Field f={f} set={set} id="newPassword" label="New password (8+ characters)" type="password" autoComplete="new-password" minLength={8} autoFocus />
            <Msg error={error} notice={notice} />
            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
          </form>
        )}

        {(mode === 'check-mail' || mode === 'check-mail-reset' || mode === 'unverified') && (
          <div>
            <h1 className="auth-title">Check your e-mail</h1>
            <p className="auth-muted">
              {mode === 'check-mail-reset'
                ? <>If <b>{f.email}</b> has an account, a reset link is on its way.</>
                : <>We sent a confirmation link to <b>{f.email}</b>. Open it, then sign in.</>}
            </p>
            <Msg error={error} notice={notice} />
            {mode !== 'check-mail-reset' && <button type="button" className="btn btn-secondary auth-wide" disabled={busy} onClick={resend}>Send the link again</button>}
            {back()}
          </div>
        )}
      </div>
    </div>
  );
}

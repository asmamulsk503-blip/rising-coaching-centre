import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  UserRound
} from 'lucide-react';
import { firebaseConfigMissingKeys, isFirebaseConfigured } from '../lib/firebase';
import {
  INITIAL_CEO_ID,
  INITIAL_CEO_NAME,
  INITIAL_CEO_PHONE,
  checkCeoInitialized,
  loginWithIdAndPin,
  setupInitialCeo
} from '../lib/dataService';
import type { AppUser } from '../types/models';

interface LoginViewProps {
  onSuccess: (user: AppUser) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function LoginView({ onSuccess, theme, onToggleTheme }: LoginViewProps) {
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [ceoPhone, setCeoPhone] = useState(INITIAL_CEO_PHONE);
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(isFirebaseConfigured);
  const [needsCeoSetup, setNeedsCeoSetup] = useState(false);
  const [configError, setConfigError] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCheckingSetup(false);
      return;
    }
    let mounted = true;
    void checkCeoInitialized().then(({ initialized, error: err }) => {
      if (!mounted) return;
      if (err) {
        setConfigError(err);
      } else {
        setNeedsCeoSetup(!initialized);
      }
      setCheckingSetup(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await loginWithIdAndPin(userId, pin);
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCeoSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (pin !== confirmPin) {
      setError('PINs do not match. Please enter the same 4 to 8 digit PIN twice.');
      return;
    }
    setLoading(true);
    try {
      const ceo = await setupInitialCeo(pin, ceoPhone);
      onSuccess(ceo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize CEO account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-top-actions">
        <button
          type="button"
          className="btn btn-glass btn-icon"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      <main className="glass-card-strong auth-card" aria-labelledby="login-heading">
        <div className="auth-brand">
          <img src="/logo.png" alt="Rising Coaching Centre logo" className="auth-logo" />
          <div>
            <h1 id="login-heading">Rising Coaching Centre</h1>
            <p>
              {!isFirebaseConfigured
                ? 'Connect your Firebase environment variables to start using your live coaching workspace.'
                : needsCeoSetup
                  ? 'First-time setup — create the private PIN for your CEO account to begin.'
                  : 'Sign in securely with your assigned ID and PIN. No email required.'}
            </p>
          </div>
        </div>

        {!isFirebaseConfigured ? (
          <div className="glass-subcard" role="alert">
            <div className="flex-row" style={{ marginBottom: '0.45rem', color: 'var(--danger)' }}>
              <AlertCircle size={17} aria-hidden="true" />
              <strong style={{ fontSize: '0.9rem' }}>Firebase Configuration Required</strong>
            </div>
            <p className="record-meta" style={{ lineHeight: 1.55, marginBottom: '0.65rem' }}>
              Add these environment variables in your <code>.env</code> file or Cloudflare Pages settings, then rebuild:
            </p>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.78rem', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
              {firebaseConfigMissingKeys.map((k) => (
                <li key={k} style={{ color: 'var(--text-primary)' }}>• {k}</li>
              ))}
            </ul>
          </div>
        ) : checkingSetup ? (
          <div className="empty-state" style={{ paddingBlock: '1.5rem' }}>
            <p className="record-meta">Connecting to Firebase…</p>
          </div>
        ) : needsCeoSetup ? (
          <form onSubmit={handleCeoSetup} noValidate>
            <div className="glass-subcard" style={{ marginBottom: '1rem' }}>
              <div className="flex-row" style={{ marginBottom: '0.35rem' }}>
                <ShieldCheck size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <strong style={{ fontSize: '0.86rem' }}>CEO / Founder Account</strong>
              </div>
              <div className="record-meta tabular">
                {INITIAL_CEO_NAME} · ID: <strong>{INITIAL_CEO_ID}</strong>
              </div>
            </div>

            <div className="field">
              <label htmlFor="setup-ceo-phone">Phone Number</label>
              <input
                id="setup-ceo-phone"
                type="tel"
                className="input tabular"
                value={ceoPhone}
                onChange={(e) => setCeoPhone(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="setup-pin">Create CEO Security PIN (4–8 digits)</label>
              <div className="input-group">
                <input
                  id="setup-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  maxLength={8}
                  className="input tabular"
                  placeholder="Enter 4–8 digit PIN"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (error) setError('');
                  }}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm input-group-action"
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  aria-pressed={showPin}
                  onClick={() => setShowPin((v) => !v)}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="setup-confirm-pin">Confirm Security PIN</label>
              <input
                id="setup-confirm-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{4,8}"
                maxLength={8}
                className="input tabular"
                placeholder="Re-enter PIN"
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                  if (error) setError('');
                }}
                autoComplete="new-password"
                required
              />
            </div>

            {error && (
              <div id="login-error" className="field-error" role="alert" style={{ marginBottom: '0.85rem' }}>
                <AlertCircle size={15} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 50, fontSize: '0.96rem' }}
              disabled={loading}
            >
              <ShieldCheck size={17} aria-hidden="true" />
              {loading ? 'Creating CEO Account…' : 'Activate CEO Account'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} noValidate>
            {configError && (
              <div className="glass-subcard" role="alert" style={{ marginBottom: '1rem', borderColor: 'var(--warning)' }}>
                <div className="field-error" style={{ color: 'var(--warning)' }}>
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>Firestore notice: {configError}</span>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="login-user-id">Coaching ID</label>
              <div className="input-icon-left">
                <UserRound size={18} aria-hidden="true" />
                <input
                  id="login-user-id"
                  name="userId"
                  type="text"
                  className="input"
                  placeholder="e.g., RCC-CEO-001"
                  value={userId}
                  onChange={(e) => {
                    setUserId(e.target.value.toUpperCase());
                    if (error) setError('');
                  }}
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="login-pin">Security PIN (4–8 digits)</label>
              <div className="input-group">
                <input
                  id="login-pin"
                  name="pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  maxLength={8}
                  className="input tabular"
                  placeholder="Enter numeric PIN"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (error) setError('');
                  }}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? 'login-error' : undefined}
                  required
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm input-group-action"
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  aria-pressed={showPin}
                  onClick={() => setShowPin((v) => !v)}
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div id="login-error" className="field-error" role="alert" style={{ marginBottom: '0.85rem' }}>
                <AlertCircle size={15} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 50, fontSize: '0.96rem' }}
              disabled={loading}
            >
              <KeyRound size={17} aria-hidden="true" />
              {loading ? 'Verifying ID & PIN…' : 'Sign In'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

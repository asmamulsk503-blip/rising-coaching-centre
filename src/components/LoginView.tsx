import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Moon, ShieldCheck, Sun, UserRound, AlertCircle } from 'lucide-react';
import { isFirebaseConfigured } from '../lib/firebase';
import { loginWithIdAndPin } from '../lib/dataService';
import type { AppUser } from '../types/models';

interface LoginViewProps {
  onSuccess: (user: AppUser) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const SANDBOX_QUICK_ACCOUNTS = [
  { role: 'CEO / Founder', id: 'RCC-CEO-001', pin: '1234', hint: 'All Branches' },
  { role: 'Head Teacher', id: 'RCC-HT-001', pin: '2345', hint: 'Staff & Dues' },
  { role: 'Teacher', id: 'RCC-TCH-001', pin: '3456', hint: 'Main Campus' },
  { role: 'Student', id: 'RCC-STU-1001', pin: '4567', hint: 'Own Fees' }
];

export function LoginView({ onSuccess, theme, onToggleTheme }: LoginViewProps) {
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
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

  const quickFill = (id: string, demoPin: string) => {
    setUserId(id);
    setPin(demoPin);
    setError('');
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
            <p>Sign in securely with your assigned ID and PIN. No email required.</p>
          </div>
          {!isFirebaseConfigured && (
            <span className="badge badge-info">
              <ShieldCheck size={13} aria-hidden="true" />
              Interactive Preview Mode
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-user-id">Coaching ID</label>
            <div className="input-icon-left">
              <UserRound size={18} aria-hidden="true" />
              <input
                id="login-user-id"
                name="userId"
                type="text"
                className="input"
                placeholder="e.g., RCC-STU-1001"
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

        {!isFirebaseConfigured && (
          <section className="sandbox-accounts" aria-label="Quick preview accounts">
            <div className="flex-between">
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Quick-fill Role Preview
              </span>
              <span className="record-meta">Local Sandbox</span>
            </div>
            <div className="sandbox-grid">
              {SANDBOX_QUICK_ACCOUNTS.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  className="demo-account-btn"
                  onClick={() => quickFill(acct.id, acct.pin)}
                >
                  <span className="demo-account-role">{acct.role}</span>
                  <span className="demo-account-id">{acct.id} · PIN {acct.pin}</span>
                  <span style={{ fontSize: '0.67rem', color: 'var(--accent)', fontWeight: 600 }}>{acct.hint}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

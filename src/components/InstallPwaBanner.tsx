import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'rcc_install_banner_dismissed';

export function InstallPwaBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!deferred || dismissed) return null;

  const handleInstall = async () => {
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === 'accepted') {
      setDeferred(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="glass-card" style={{ padding: '0.8rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
      <div className="record-identity">
        <img src="/logo.png" alt="" className="logo-badge" style={{ width: 42, height: 42, borderRadius: 12 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Install Rising Coaching App</div>
          <div className="record-meta">Add to your home screen for instant native-like access</div>
        </div>
      </div>
      <div className="flex-row">
        <button type="button" className="btn btn-primary btn-sm" onClick={handleInstall}>
          <Download size={15} />
          Install
        </button>
        <button type="button" className="btn btn-ghost btn-icon-sm" aria-label="Dismiss install banner" onClick={handleDismiss}>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import type { ToastMessage } from '../types/models';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'warning'
              ? AlertTriangle
              : t.tone === 'danger'
                ? XCircle
                : Info;
        const colorVar =
          t.tone === 'success'
            ? 'var(--success)'
            : t.tone === 'warning'
              ? 'var(--warning)'
              : t.tone === 'danger'
                ? 'var(--danger)'
                : 'var(--accent)';
        return (
          <div key={t.id} className="toast">
            <Icon size={18} style={{ color: colorVar, flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="toast-title">{t.title}</div>
              {t.detail && <div className="toast-detail">{t.detail}</div>}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              style={{ minWidth: 28, minHeight: 28 }}
              aria-label="Dismiss notification"
              onClick={() => onDismiss(t.id)}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

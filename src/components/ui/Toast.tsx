import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useRegain } from '../../context/RegainContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useRegain();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'warning'
              ? AlertTriangle
              : toast.type === 'error'
                ? XCircle
                : Info;

        const color =
          toast.type === 'success'
            ? 'var(--primary)'
            : toast.type === 'warning'
              ? 'var(--amber)'
              : toast.type === 'error'
                ? 'var(--coral)'
                : 'var(--indigo)';

        return (
          <div key={toast.id} className={`toast toast-${toast.type}`} role="status">
            <Icon size={18} style={{ color, flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

import { Bell, Flame, Sparkles, X, Zap } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ToastItem } from '../hooks/useDisciplineStore';

interface ToastCardProps {
  toast: ToastItem;
  index: number;
  onDismiss: (id: string) => void;
}

function ToastCard({ toast, index, onDismiss }: ToastCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof el.showPopover === 'function') {
      try {
        el.showPopover();
      } catch {
        // Already open or unsupported
      }
    }

    const timer = window.setInterval(() => {
      if (!pausedRef.current && Date.now() - toast.createdAt >= 8000) {
        onDismiss(toast.id);
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
      if (typeof el.hidePopover === 'function') {
        try {
          el.hidePopover();
        } catch {
          // Ignore if already hidden
        }
      }
    };
  }, [toast.id, toast.createdAt, onDismiss]);

  const icon =
    toast.severity === 'spike' ? (
      <Zap size={18} color="var(--gold)" aria-hidden="true" />
    ) : toast.severity === 'window' ? (
      <Flame size={18} color="var(--teal)" aria-hidden="true" />
    ) : toast.severity === 'reminder' ? (
      <Sparkles size={18} color="var(--purple)" aria-hidden="true" />
    ) : (
      <Bell size={18} color="var(--text-muted)" aria-hidden="true" />
    );

  const offsetPx = 20 + index * 104;

  return (
    <div
      ref={ref}
      id={`toast-${toast.id}`}
      className={`toast-item severity-${toast.severity}`}
      style={{ bottom: `${offsetPx}px` }}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocus={() => {
        pausedRef.current = true;
      }}
      onBlur={() => {
        pausedRef.current = false;
      }}
      {...({ popover: 'manual' } as Record<string, string>)}
    >
      <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
        <div style={{ marginTop: '2px', flexShrink: 0 }}>{icon}</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{toast.title}</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.18rem' }}>
            {toast.body}
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-label={`Dismiss notification: ${toast.title}`}
        onClick={() => onDismiss(toast.id)}
        {...({
          popoverTarget: `toast-${toast.id}`,
          popoverTargetAction: 'hide',
        } as Record<string, string>)}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <>
      <p className="visually-hidden">Screen reader notifications</p>
      <div id="dgg-live-announcer" aria-live="assertive" className="visually-hidden" />
      <div role="region" aria-label="Notifications" className="toast-region">
        {toasts.map((toast, idx) => (
          <ToastCard key={toast.id} toast={toast} index={idx} onDismiss={onDismiss} />
        ))}
      </div>
    </>
  );
}

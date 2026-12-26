import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { RegaAvatar } from './RegaAvatar';
import {
  ALL_PERMISSION_IDS,
  PERMISSION_META,
  checkAllPermissions,
  countGranted,
  getSavedPermissionsCache,
  isNativeAndroid,
  onPermissionsChanged,
  openOrGrantPermission,
  type PermissionId,
  type PermissionStateMap,
} from '../../utils/nativePermissions';

export interface PermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PERMISSION_ICONS: Record<PermissionId, typeof Smartphone> = {
  usage: Smartphone,
  overlay: Layers,
  accessibility: Shield,
  notifications: Bell,
  battery: BatteryCharging,
};

export function PermissionsModal({ isOpen, onClose }: PermissionsModalProps) {
  const [permissions, setPermissions] = useState<PermissionStateMap>(() =>
    getSavedPermissionsCache(),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<PermissionId | null>(null);
  const [expandedId, setExpandedId] = useState<PermissionId | null>(null);

  const native = useMemo(() => isNativeAndroid(), []);
  const grantedCount = countGranted(permissions);
  const totalCount = ALL_PERMISSION_IDS.length;
  const allGranted = grantedCount === totalCount;
  const progress = grantedCount / totalCount;

  const refreshStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await checkAllPermissions();
      setPermissions(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Auto-refresh on open and keep synced with permission change events
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void checkAllPermissions().then((next) => {
      if (!cancelled) setPermissions(next);
    });
    const unsubscribe = onPermissionsChanged((next) => setPermissions(next));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOpen]);

  // Auto-refresh when returning from Android Settings
  useEffect(() => {
    if (!isOpen) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isOpen, refreshStatus]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAction = async (id: PermissionId) => {
    setBusyId(id);
    try {
      const next = await openOrGrantPermission(id);
      setPermissions(next);
      if (next[id] && expandedId === id) {
        setExpandedId(null);
      }
    } finally {
      setBusyId(null);
    }
  };

  const nextNeeded = PERMISSION_META.find((meta) => !permissions[meta.id]);

  // Readiness ring SVG geometry
  const ringSize = 86;
  const ringStroke = 8;
  const ringRadius = (ringSize - ringStroke) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Protection Permissions"
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />

        {/* Header */}
        <div className="modal-header" style={{ alignItems: 'center' }}>
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <RegaAvatar mood={allGranted ? 'celebrate' : 'guard'} size={48} />
            <div style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                <h2 className="card-title" style={{ fontSize: '1.08rem' }}>
                  Protection Permissions
                </h2>
                <span
                  className={`badge ${native ? 'badge-primary' : 'badge-indigo'}`}
                  style={{ fontSize: '0.62rem', padding: '2px 7px' }}
                >
                  {native ? 'Native Android' : 'Interactive Preview'}
                </span>
              </div>
              <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                {allGranted
                  ? 'All shields armed and ready on your device'
                  : 'Required for app limits, shields & Reels blocking'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close permissions center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 12 }}>
          {/* Readiness Ring Card */}
          <div
            className="card-glass"
            style={{
              padding: 14,
              background: allGranted
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(20, 184, 166, 0.1) 60%, var(--surface-glass) 100%)'
                : 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(99, 102, 241, 0.12) 55%, var(--surface-glass) 100%)',
              borderColor: allGranted
                ? 'rgba(34, 197, 94, 0.4)'
                : 'rgba(245, 158, 11, 0.28)',
            }}
          >
            <div className="row" style={{ gap: 14 }}>
              <div
                style={{
                  position: 'relative',
                  width: ringSize,
                  height: ringSize,
                  flexShrink: 0,
                  filter: allGranted
                    ? 'drop-shadow(0 0 12px rgba(34, 197, 94, 0.32))'
                    : 'drop-shadow(0 0 10px rgba(245, 158, 11, 0.18))',
                }}
              >
                <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
                  <defs>
                    <linearGradient id="perm-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={allGranted ? '#22C55E' : '#F59E0B'} />
                      <stop offset="100%" stopColor={allGranted ? '#14B8A6' : '#10B981'} />
                    </linearGradient>
                  </defs>
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.09)"
                    strokeWidth={ringStroke}
                  />
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringRadius}
                    fill="none"
                    stroke="url(#perm-ring-grad)"
                    strokeWidth={ringStroke}
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                    style={{ transition: 'stroke-dashoffset 0.45s var(--ease-out)' }}
                  />
                </svg>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <span
                    className="tabular-nums font-bold"
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.15rem',
                      lineHeight: 1.05,
                    }}
                  >
                    {grantedCount}/{totalCount}
                  </span>
                  <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: 1 }}>
                    Granted
                  </span>
                </div>
              </div>

              <div className="col" style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <div className="row" style={{ gap: 6 }}>
                  {allGranted ? (
                    <Sparkles size={15} color="var(--primary)" />
                  ) : (
                    <ShieldCheck size={15} color="var(--amber)" />
                  )}
                  <span className="font-bold" style={{ fontSize: '0.96rem' }}>
                    {allGranted
                      ? 'Full Protection Active!'
                      : `${totalCount - grantedCount} permission${totalCount - grantedCount === 1 ? '' : 's'} remaining`}
                  </span>
                </div>
                <p className="text-xs text-muted" style={{ lineHeight: 1.45 }}>
                  {allGranted
                    ? 'Freegain can accurately monitor limits, block distracting feeds, and run Strict Mode without interruptions.'
                    : native
                      ? 'Grant each permission in Android Settings, then return here — status refreshes automatically.'
                      : 'Interactive browser preview: tap Grant or Enabled on any card to test the full setup flow.'}
                </p>
              </div>
            </div>
          </div>

          {/* Privacy Trust Badge */}
          <div
            className="row"
            style={{
              gap: 9,
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.22)',
            }}
          >
            <Lock size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
            <span className="text-xs" style={{ lineHeight: 1.4, color: 'var(--text)' }}>
              <strong>100% On-Device</strong> · Freegain never reads your messages, passwords, or
              personal content.
            </span>
          </div>

          {/* Permission Cards */}
          <div className="col" style={{ gap: 10 }}>
            {PERMISSION_META.map((meta) => {
              const Icon = PERMISSION_ICONS[meta.id];
              const granted = permissions[meta.id];
              const isExpanded = expandedId === meta.id;
              const isBusy = busyId === meta.id;

              return (
                <div
                  key={meta.id}
                  className="card col"
                  style={{
                    padding: 13,
                    gap: 10,
                    borderColor: granted
                      ? 'rgba(34, 197, 94, 0.28)'
                      : 'rgba(245, 158, 11, 0.22)',
                  }}
                >
                  <div className="row" style={{ alignItems: 'flex-start', gap: 11 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 11,
                        background: meta.softBg,
                        color: meta.accent,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 1,
                      }}
                    >
                      <Icon size={18} />
                    </div>

                    <div className="col" style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="font-bold text-sm">{meta.title}</span>
                        <span
                          className={`badge ${granted ? 'badge-primary' : 'badge-amber'}`}
                          style={{ padding: '2px 7px', fontSize: '0.66rem', flexShrink: 0 }}
                        >
                          {granted ? (
                            <>
                              <CheckCircle2 size={10} /> Granted
                            </>
                          ) : (
                            'Action needed'
                          )}
                        </span>
                      </div>

                      <p className="text-xs text-muted" style={{ lineHeight: 1.4 }}>
                        {meta.whyNeeded}
                      </p>

                      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 1 }}>
                        <span
                          style={{
                            fontSize: '0.62rem',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            color: 'var(--text-subtle)',
                            background: 'var(--surface-elevated)',
                            padding: '2px 6px',
                            borderRadius: 6,
                          }}
                        >
                          {meta.androidLabel}
                        </span>
                        <span className="text-xs text-muted" style={{ fontSize: '0.66rem' }}>
                          • {meta.privacyNote}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: How to enable toggle + Action button */}
                  <div
                    className="row-between"
                    style={{
                      paddingTop: 8,
                      borderTop: '1px solid var(--border)',
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setExpandedId(isExpanded ? null : meta.id)}
                      style={{
                        padding: '5px 8px',
                        fontSize: '0.73rem',
                        color: 'var(--text-muted)',
                        gap: 4,
                      }}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      How to enable
                    </button>

                    <button
                      type="button"
                      className={`btn btn-sm ${granted ? 'btn-secondary' : 'btn-primary'}`}
                      disabled={isBusy}
                      onClick={() => void handleAction(meta.id)}
                      style={{
                        gap: 5,
                        padding: '6px 12px',
                        fontSize: '0.76rem',
                        ...(granted
                          ? {
                              borderColor: 'rgba(34, 197, 94, 0.35)',
                              color: 'var(--primary)',
                            }
                          : undefined),
                      }}
                      title={
                        granted && !native
                          ? 'Tap to toggle off in interactive preview'
                          : undefined
                      }
                    >
                      {granted ? (
                        <>
                          <Check size={13} /> Enabled
                        </>
                      ) : meta.id === 'notifications' && native ? (
                        'Grant'
                      ) : native ? (
                        <>
                          Open Settings <ExternalLink size={12} />
                        </>
                      ) : (
                        'Grant'
                      )}
                    </button>
                  </div>

                  {/* Expandable mini-steps */}
                  {isExpanded && (
                    <div
                      className="col"
                      style={{
                        gap: 6,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {meta.steps.map((step, idx) => (
                        <div
                          key={step}
                          className="row"
                          style={{ alignItems: 'flex-start', gap: 8 }}
                        >
                          <span
                            className="tabular-nums font-bold"
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              background: 'var(--primary-soft)',
                              color: 'var(--primary)',
                              fontSize: '0.68rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              marginTop: 1,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-xs" style={{ lineHeight: 1.4, color: 'var(--text)' }}>
                            {step}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom CTA Row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              gap: 10,
              paddingTop: 4,
              position: 'sticky',
              bottom: 0,
              background: 'var(--surface)',
              paddingBottom: 6,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void refreshStatus()}
              disabled={refreshing}
              style={{ gap: 6, padding: '12px 14px', fontSize: '0.84rem' }}
            >
              <RefreshCw
                size={15}
                style={
                  refreshing
                    ? { animation: 'spin 0.8s linear infinite' }
                    : undefined
                }
              />
              Refresh Status
            </button>

            {nextNeeded ? (
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={busyId !== null}
                onClick={() => void handleAction(nextNeeded.id)}
                style={{ fontSize: '0.86rem', gap: 6 }}
              >
                <Shield size={15} />
                Grant Next Needed
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={onClose}
                style={{ fontSize: '0.86rem', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                Done — All Set!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PermissionsModal;

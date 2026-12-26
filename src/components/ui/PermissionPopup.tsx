import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Lock,
  Shield,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import {
  checkAllPermissions,
  getSavedPermissionsCache,
  onPermissionsChanged,
  type PermissionId,
  type PermissionStateMap,
} from '../../utils/nativePermissions';

export interface PermissionPopupProps {
  isOpen: boolean;
  onClose: () => void;
  onGrantClick: () => void;
}

const CORE_PERMISSIONS: Array<{
  id: PermissionId;
  title: string;
  desc: string;
  icon: typeof Shield;
  accent: string;
  softBg: string;
}> = [
  {
    id: 'accessibility',
    title: 'Accessibility Service',
    desc: 'Blocks Reels, Shorts & distracting apps live',
    icon: Shield,
    accent: 'var(--teal)',
    softBg: 'var(--teal-soft)',
  },
  {
    id: 'overlay',
    title: 'Display Over Other Apps',
    desc: 'Shows the Rega Focus Shield overlay instantly',
    icon: Layers,
    accent: 'var(--indigo)',
    softBg: 'var(--indigo-soft)',
  },
  {
    id: 'usage',
    title: 'Usage Access',
    desc: 'Tracks real daily screen time & app limits',
    icon: Smartphone,
    accent: 'var(--primary)',
    softBg: 'var(--primary-soft)',
  },
];

export function PermissionPopup({
  isOpen,
  onClose,
  onGrantClick,
}: PermissionPopupProps) {
  const [permissions, setPermissions] = useState<PermissionStateMap>(() =>
    getSavedPermissionsCache(),
  );
  const [checkedOnce, setCheckedOnce] = useState(false);

  // Fetch live permission status on open and listen for changes
  useEffect(() => {
    if (!isOpen) {
      setCheckedOnce(false);
      return;
    }

    let cancelled = false;
    void checkAllPermissions().then((next) => {
      if (cancelled) return;
      setPermissions(next);
      setCheckedOnce(true);
    });

    const unsubscribe = onPermissionsChanged((next) => {
      setPermissions(next);
      setCheckedOnce(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOpen]);

  const allCoreGranted = CORE_PERMISSIONS.every((item) => permissions[item.id]);
  const missingCount = CORE_PERMISSIONS.filter((item) => !permissions[item.id]).length;

  // Auto-close cleanly if all 3 core permissions are already granted
  useEffect(() => {
    if (isOpen && checkedOnce && allCoreGranted) {
      onClose();
    }
  }, [isOpen, checkedOnce, allCoreGranted, onClose]);

  // Escape key closes popup
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || (checkedOnce && allCoreGranted)) return null;

  return (
    <div
      className="modal-overlay"
      style={{ alignItems: 'center', padding: 18, zIndex: 95 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Enable Essential Blocking Permissions"
    >
      <div
        className="card-glass popup-spring"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 400,
          padding: 20,
          borderRadius: 'var(--radius-xl)',
          background:
            'linear-gradient(180deg, rgba(22, 31, 42, 0.96) 0%, rgba(13, 18, 25, 0.98) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65), 0 0 36px rgba(34, 197, 94, 0.14)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          position: 'relative',
        }}
      >
        {/* Close button */}
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close permission prompt"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            width: 34,
            height: 34,
          }}
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 10 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.22) 0%, rgba(20, 184, 166, 0.14) 100%)',
              border: '1px solid rgba(34, 197, 94, 0.36)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary)',
              boxShadow: '0 0 24px rgba(34, 197, 94, 0.24)',
              animation: 'floatSlow 3.8s ease-in-out infinite',
            }}
          >
            <ShieldAlert size={26} />
          </div>

          <div className="col" style={{ gap: 4 }}>
            <h2 style={{ fontSize: '1.18rem', fontWeight: 800 }}>
              Enable Real Blocking
            </h2>
            <p className="text-xs text-muted" style={{ maxWidth: 290, lineHeight: 1.45 }}>
              {missingCount === 1
                ? '1 essential permission is still needed to protect your focus sessions.'
                : `${missingCount} essential permissions are needed so Freegain can block apps & Reels live.`}
            </p>
          </div>
        </div>

        {/* 3 Core Permissions Live Status */}
        <div className="col" style={{ gap: 8 }}>
          {CORE_PERMISSIONS.map((item) => {
            const Icon = item.icon;
            const granted = permissions[item.id];
            return (
              <div
                key={item.id}
                className="row-between"
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: granted
                    ? 'rgba(34, 197, 94, 0.08)'
                    : 'rgba(255, 255, 255, 0.04)',
                  border: granted
                    ? '1px solid rgba(34, 197, 94, 0.28)'
                    : '1px solid var(--border)',
                  gap: 10,
                }}
              >
                <div className="row" style={{ gap: 10, minWidth: 0 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: item.softBg,
                      color: item.accent,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={16} />
                  </div>
                  <div className="col" style={{ gap: 1, minWidth: 0 }}>
                    <span className="font-semibold text-sm" style={{ lineHeight: 1.25 }}>
                      {item.title}
                    </span>
                    <span className="text-xs text-muted" style={{ lineHeight: 1.3 }}>
                      {item.desc}
                    </span>
                  </div>
                </div>

                {granted ? (
                  <span
                    className="badge badge-primary"
                    style={{ padding: '2px 7px', fontSize: '0.64rem', flexShrink: 0 }}
                  >
                    <CheckCircle2 size={10} /> On
                  </span>
                ) : (
                  <span
                    className="badge badge-amber"
                    style={{ padding: '2px 7px', fontSize: '0.64rem', flexShrink: 0 }}
                  >
                    Needed
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Privacy Note */}
        <div
          className="row"
          style={{
            gap: 8,
            padding: '9px 11px',
            borderRadius: 'var(--radius-sm)',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(34, 197, 94, 0.2)',
          }}
        >
          <Lock size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span className="text-xs" style={{ color: 'var(--text)', lineHeight: 1.35 }}>
            100% on-device — never reads messages or passwords
          </span>
        </div>

        {/* Action Buttons */}
        <div className="col" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={onGrantClick}
            style={{ padding: '13px 18px', fontSize: '0.92rem' }}
          >
            <Shield size={16} />
            Grant Permissions
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-block btn-sm"
            onClick={onClose}
            style={{ padding: '9px 12px', color: 'var(--text-muted)' }}
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}

export default PermissionPopup;

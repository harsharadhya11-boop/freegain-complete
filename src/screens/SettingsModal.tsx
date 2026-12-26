import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  HelpCircle,
  Layers,
  LayoutGrid,
  Moon,
  Palette,
  Play,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import {
  ALL_PERMISSION_IDS,
  checkAllPermissions,
  countGranted,
  getSavedPermissionsCache,
  isNativeAndroid,
  onPermissionsChanged,
  requestPinWidget,
  type PermissionId,
  type PermissionStateMap,
} from '../utils/nativePermissions';
import type { AmbientSound, TimerTheme } from '../types/regain';

const EXAM_GOALS = ['JEE', 'NEET', 'UPSC', 'CAT', 'GATE', 'Boards', 'College/Coding', 'Custom'];
const TARGET_YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

const FOCUS_THEMES: Array<{ id: TimerTheme; label: string; desc: string; swatch: string }> = [
  { id: 'aurora', label: 'Aurora', desc: 'Emerald calm glow', swatch: 'linear-gradient(135deg, #10B981, #14B8A6, #064E3B)' },
  { id: 'space', label: 'Space', desc: 'Deep indigo cosmos', swatch: 'linear-gradient(135deg, #6366F1, #8B5CF6, #1E1B4B)' },
  { id: 'rain', label: 'Rain', desc: 'Cool slate & mist', swatch: 'linear-gradient(135deg, #38BDF8, #0EA5E9, #1E293B)' },
  { id: 'minimal', label: 'Minimal', desc: 'Zero distraction', swatch: 'linear-gradient(135deg, #334155, #1E293B, #0B0F14)' },
];

const AMBIENT_SOUNDS: Array<{ id: AmbientSound; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'lofi', label: 'Lo-fi' },
  { id: 'rain', label: 'Rain' },
  { id: 'whitenoise', label: 'White Noise' },
  { id: 'space', label: 'Space' },
  { id: 'binaural', label: 'Binaural' },
];

const ANDROID_PERMISSIONS: Array<{
  id: PermissionId;
  title: string;
  subtitle: string;
  icon: typeof Smartphone;
  color: string;
  bg: string;
}> = [
  {
    id: 'usage',
    title: 'Usage Access',
    subtitle: 'Tracks daily app screen time & limits',
    icon: Smartphone,
    color: 'var(--primary)',
    bg: 'var(--primary-soft)',
  },
  {
    id: 'overlay',
    title: 'Display Over Other Apps',
    subtitle: 'Shows the Rega Focus Shield overlay',
    icon: Layers,
    color: 'var(--indigo)',
    bg: 'var(--indigo-soft)',
  },
  {
    id: 'accessibility',
    title: 'Accessibility Service',
    subtitle: 'Detects & blocks Reels, Shorts & Spotlight',
    icon: Shield,
    color: 'var(--teal)',
    bg: 'var(--teal-soft)',
  },
  {
    id: 'notifications',
    title: 'Notifications',
    subtitle: 'Break chimes, schedule alarms & streaks',
    icon: Bell,
    color: 'var(--amber)',
    bg: 'var(--amber-soft)',
  },
  {
    id: 'battery',
    title: 'Battery Unrestricted',
    subtitle: 'Keeps timers & blockers reliable in background',
    icon: BatteryCharging,
    color: 'var(--primary-strong)',
    bg: 'var(--primary-soft)',
  },
];

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    state,
    updateSettings,
    setTimerTheme,
    setAmbientSound,
    setSoundVolume,
    toggleColorMode,
    resetAllData,
    showToast,
  } = useRegain();

  const [confirmReset, setConfirmReset] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [permissions, setPermissions] = useState<PermissionStateMap>(() =>
    getSavedPermissionsCache(),
  );

  useEffect(() => {
    if (!settingsOpen) return;
    void checkAllPermissions().then(setPermissions);
    return onPermissionsChanged(setPermissions);
  }, [settingsOpen]);

  if (!settingsOpen) return null;

  const { settings } = state;
  const permissionsGranted = countGranted(permissions);
  const permissionsTotal = ALL_PERMISSION_IDS.length;
  const permissionsComplete = permissionsGranted === permissionsTotal;
  const native = isNativeAndroid();

  const handleOpenPermissions = () => {
    window.dispatchEvent(new CustomEvent('regain:open-permissions'));
  };

  const handleAddWidget = async () => {
    const res = await requestPinWidget();
    if (res.requested) {
      showToast('Check your home screen to place the Regain widget!', 'success');
    } else {
      showToast('Long-press your Android home screen → Widgets → Regain', 'info');
    }
  };

  const handleStartTutorial = () => {
    setSettingsOpen(false);
    window.dispatchEvent(new CustomEvent('regain:start-tutorial'));
  };

  const handleReplaySplash = () => {
    setSettingsOpen(false);
    window.dispatchEvent(new CustomEvent('regain:replay-splash'));
  };

  const handleResetData = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetAllData();
    setConfirmReset(false);
    setSettingsOpen(false);
  };

  return (
    <div className="modal-overlay" onClick={() => setSettingsOpen(false)} role="dialog" aria-modal="true" aria-label="Settings and Profile">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-header">
          <div>
            <h2 className="card-title">Settings &amp; Profile</h2>
            <div className="text-xs text-muted">Customize your focus sanctuary</div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Profile Header Card */}
          <div className="card col" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 12 }}>
              {!logoError ? (
                <img
                  src="/assets/regain_logo.jpg"
                  alt="Regain logo"
                  onError={() => setLogoError(true)}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    objectFit: 'cover',
                    border: '2px solid var(--primary)',
                    flexShrink: 0,
                  }}
                />
              ) : (
                <RegaAvatar mood="happy" size={56} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="font-bold" style={{ fontSize: '1.05rem' }}>
                    {settings.userName || 'Scholar'}
                  </span>
                </div>
                <div className="text-xs text-muted">
                  Target: {settings.examGoal} {settings.targetYear} · {state.streakDays}-day streak 🔥
                </div>
              </div>
            </div>

            <div className="col" style={{ gap: 6 }}>
              <label htmlFor="settings-name" className="text-xs font-semibold text-muted">
                Display Name
              </label>
              <input
                id="settings-name"
                type="text"
                className="input"
                value={settings.userName}
                placeholder="Your name"
                onChange={(e) => updateSettings({ userName: e.target.value })}
                maxLength={32}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 10 }}>
              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="settings-exam" className="text-xs font-semibold text-muted">
                  Exam / Goal
                </label>
                <select
                  id="settings-exam"
                  className="select"
                  value={settings.examGoal}
                  onChange={(e) => updateSettings({ examGoal: e.target.value })}
                >
                  {EXAM_GOALS.map((goal) => (
                    <option key={goal} value={goal}>
                      {goal}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="settings-year" className="text-xs font-semibold text-muted">
                  Target Year
                </label>
                <select
                  id="settings-year"
                  className="select tabular-nums"
                  value={settings.targetYear}
                  onChange={(e) => updateSettings({ targetYear: Number(e.target.value) })}
                >
                  {TARGET_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="col" style={{ gap: 8 }}>
              <div className="row-between">
                <span className="text-xs font-semibold text-muted">Daily Focus Goal</span>
                <span className="badge badge-primary tabular-nums">
                  {formatMinutes(settings.dailyGoalMinutes)} / day
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={600}
                step={15}
                value={settings.dailyGoalMinutes}
                onChange={(e) => updateSettings({ dailyGoalMinutes: Number(e.target.value) })}
                style={{ width: '100%', accentColor: 'var(--primary)' }}
                aria-label="Daily focus goal in minutes"
              />
              <div className="row-between text-xs text-muted tabular-nums">
                <span>30m</span>
                <span>5h</span>
                <span>10h (600m)</span>
              </div>
            </div>
          </div>

          {/* Appearance Section */}
          <div className="card col" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 8 }}>
              <Palette size={16} className="text-primary" />
              <span className="card-title">Appearance &amp; Focus Ambience</span>
            </div>

            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                {settings.colorMode === 'dark' ? <Moon size={16} className="text-indigo" /> : <Sun size={16} className="text-amber" />}
                <div>
                  <div className="text-sm font-semibold">App Color Mode</div>
                  <div className="text-xs text-muted">
                    {settings.colorMode === 'dark' ? 'Obsidian Dark' : 'Clean Light'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={toggleColorMode}
              >
                {settings.colorMode === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
              </button>
            </div>

            <div className="col" style={{ gap: 8 }}>
              <span className="text-xs font-semibold text-muted">Default Focus Theme</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {FOCUS_THEMES.map((theme) => {
                  const selected = settings.timerTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setTimerTheme(theme.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--surface-elevated)',
                        border: selected ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        textAlign: 'left',
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      <span
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 9,
                          background: theme.swatch,
                          flexShrink: 0,
                          border: '1px solid rgba(255,255,255,0.16)',
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="text-sm font-bold" style={{ lineHeight: 1.15 }}>
                          {theme.label}
                        </div>
                        <div className="text-xs text-muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {theme.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col" style={{ gap: 8 }}>
              <div className="row-between">
                <div className="row" style={{ gap: 6 }}>
                  {settings.ambientSound === 'none' ? (
                    <VolumeX size={15} className="text-muted" />
                  ) : (
                    <Volume2 size={15} className="text-teal" />
                  )}
                  <span className="text-xs font-semibold text-muted">Ambient Sound</span>
                </div>
                <button
                  type="button"
                  className="text-xs font-semibold text-primary"
                  onClick={() => setAmbientSound(settings.ambientSound === 'none' ? 'rain' : 'none')}
                >
                  {settings.ambientSound === 'none' ? 'Enable Rain' : 'Mute'}
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {AMBIENT_SOUNDS.map((sound) => {
                  const active = settings.ambientSound === sound.id;
                  return (
                    <button
                      key={sound.id}
                      type="button"
                      className={active ? 'badge badge-primary' : 'badge badge-muted'}
                      style={{
                        cursor: 'pointer',
                        padding: '6px 11px',
                        border: active ? '1px solid rgba(34, 197, 94, 0.4)' : undefined,
                      }}
                      onClick={() => setAmbientSound(sound.id)}
                    >
                      {sound.label}
                    </button>
                  );
                })}
              </div>
              {settings.ambientSound !== 'none' && (
                <div className="row" style={{ gap: 10 }}>
                  <span className="text-xs text-muted">Vol</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.soundVolume}
                    onChange={(e) => setSoundVolume(Number(e.target.value))}
                    style={{ flex: 1, accentColor: 'var(--teal)' }}
                    aria-label="Ambient sound volume"
                  />
                  <span className="text-xs font-semibold tabular-nums text-muted" style={{ minWidth: 32, textAlign: 'right' }}>
                    {Math.round(settings.soundVolume * 100)}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Block Protection & Android Permissions */}
          <div className="card col" style={{ gap: 12 }}>
            <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 8 }}>
                <Shield size={16} className="text-teal" />
                <span className="card-title">Block Protection &amp; Permissions</span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <span
                  className={`badge ${permissionsComplete ? 'badge-primary' : 'badge-amber'} tabular-nums`}
                >
                  {permissionsGranted}/{permissionsTotal} Granted
                </span>
                <span
                  className={`badge ${native ? 'badge-primary' : 'badge-indigo'}`}
                  style={{ fontSize: '0.62rem', padding: '2px 7px' }}
                >
                  {native ? 'Android' : 'Preview'}
                </span>
              </div>
            </div>

            <div className="col" style={{ gap: 8 }}>
              {ANDROID_PERMISSIONS.map((perm) => {
                const Icon = perm.icon;
                const granted = permissions[perm.id];
                return (
                  <div
                    key={perm.id}
                    className="row-between"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--surface-elevated)',
                      border: `1px solid ${granted ? 'rgba(34, 197, 94, 0.22)' : 'rgba(245, 158, 11, 0.24)'}`,
                    }}
                  >
                    <div className="row" style={{ gap: 10, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          background: perm.bg,
                          color: perm.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={16} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="text-sm font-semibold">{perm.title}</div>
                        <div className="text-xs text-muted">{perm.subtitle}</div>
                      </div>
                    </div>
                    <span
                      className={`badge ${granted ? 'badge-primary' : 'badge-amber'}`}
                      style={{ flexShrink: 0 }}
                    >
                      {granted ? (
                        <>
                          <CheckCircle2 size={11} /> Granted
                        </>
                      ) : (
                        'Needed'
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className={`btn btn-block ${permissionsComplete ? 'btn-secondary' : 'btn-primary'}`}
              onClick={handleOpenPermissions}
              style={{ gap: 7 }}
            >
              <Shield size={15} />
              Permission Pop-Up / Center
            </button>
          </div>

          {/* Utility & Quick Actions */}
          <div className="card col" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ justifyContent: 'flex-start', gap: 8 }}
              onClick={() => void handleAddWidget()}
            >
              <LayoutGrid size={15} className="text-primary" /> Add Home-Screen Widget
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ justifyContent: 'flex-start', gap: 8 }}
              onClick={handleStartTutorial}
            >
              <HelpCircle size={15} className="text-teal" /> Interactive Tutorial
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ justifyContent: 'flex-start', gap: 8 }}
              onClick={handleReplaySplash}
            >
              <Play size={15} /> Replay Launch Animation
            </button>

            <button
              type="button"
              className="btn btn-danger btn-block"
              style={{ justifyContent: 'flex-start', gap: 8 }}
              onClick={handleResetData}
            >
              <Trash2 size={15} />
              {confirmReset ? 'Tap again to confirm Reset Data' : 'Reset Data'}
            </button>
            {confirmReset && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'center' }}
                onClick={() => setConfirmReset(false)}
              >
                Cancel reset
              </button>
            )}
          </div>

          {/* Version Footer */}
          <div className="text-xs text-muted" style={{ textAlign: 'center', padding: '4px 0 8px' }}>
            v80.2.2248 · Regain
          </div>
        </div>
      </div>
    </div>
  );
}

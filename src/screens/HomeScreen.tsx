import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Clock,
  Flame,
  HelpCircle,
  LayoutGrid,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  SquarePlay as Youtube,
  Zap,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import {
  ALL_PERMISSION_IDS,
  checkAllPermissions,
  countGranted,
  getSavedPermissionsCache,
  onPermissionsChanged,
  requestPinWidget,
  type PermissionStateMap,
} from '../utils/nativePermissions';
import type { RegaMood } from '../types/regain';
import {
  countSavedApiKeys,
  getAiLabTheme,
  loadAiConfig,
  loadAiTheme,
  loadTokenUsage,
} from '../utils/regainAi';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const REGA_NUDGES = [
  'Small focused sprints beat marathon cramming every time. Ready for one?',
  'Your future self is cheering for the next 25 distraction-free minutes.',
  'Reels can wait. One deep session now protects your evening peace.',
  'Consistency builds rank. Keep that daily streak glowing today!',
  'Phone face down, mind locked in. Rega is guarding your focus.',
];

function formatDurationCompact(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatClock(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function HomeScreen() {
  const {
    state,
    setActiveTab,
    setScheduleOpen,
    setSettingsOpen,
    openShieldPreview,
    startTimer,
    setTimerMode,
    setCustomTimerMinutes,
    toggleScheduleBlock,
    updateSettings,
    showToast,
  } = useRegain();

  const [logoError, setLogoError] = useState(false);
  const [nudgeIndex, setNudgeIndex] = useState(0);
  const [permissions, setPermissions] = useState<PermissionStateMap>(() =>
    getSavedPermissionsCache(),
  );
  const [aiWidgetSnapshot, setAiWidgetSnapshot] = useState(() => {
    const cfg = loadAiConfig();
    const tokens = loadTokenUsage();
    return {
      keys: countSavedApiKeys(cfg),
      tokensToday: tokens.tokensToday,
      theme: getAiLabTheme(loadAiTheme()),
    };
  });

  useEffect(() => {
    void checkAllPermissions().then(setPermissions);
    return onPermissionsChanged(setPermissions);
  }, []);

  useEffect(() => {
    const refreshAiSnapshot = () => {
      const cfg = loadAiConfig();
      const tokens = loadTokenUsage();
      setAiWidgetSnapshot({
        keys: countSavedApiKeys(cfg),
        tokensToday: tokens.tokensToday,
        theme: getAiLabTheme(loadAiTheme()),
      });
    };
    window.addEventListener('regain:ai-updated', refreshAiSnapshot);
    return () => window.removeEventListener('regain:ai-updated', refreshAiSnapshot);
  }, []);

  const permissionsGranted = countGranted(permissions);
  const permissionsTotal = ALL_PERMISSION_IDS.length;

  // Rotate Rega motivational nudge every 10 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setNudgeIndex((prev) => (prev + 1) % REGA_NUDGES.length);
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  const goalMinutes = Math.max(15, state.settings.dailyGoalMinutes || 180);
  const focusedMinutes = state.todayFocusMinutes;
  const goalProgress = Math.min(1, focusedMinutes / goalMinutes);
  const goalPercent = Math.round(goalProgress * 100);
  const remainingMinutes = Math.max(0, goalMinutes - focusedMinutes);
  const goalAchieved = focusedMinutes >= goalMinutes;

  // SVG progress ring geometry (112x112)
  const ringSize = 112;
  const ringStroke = 9;
  const ringRadius = (ringSize - ringStroke) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - goalProgress);

  // Rega mood adapts to streak & timer state
  const regaMood: RegaMood = useMemo(() => {
    if (goalAchieved) return 'celebrate';
    if (state.timer.status === 'running' && state.timer.strictMode) return 'strict';
    if (state.timer.status === 'running') return 'focus';
    if (state.streakDays >= 3) return 'happy';
    return 'sleep';
  }, [goalAchieved, state.timer.status, state.timer.strictMode, state.streakDays]);

  const activeSubject = useMemo(
    () => state.subjects.find((s) => s.id === state.timer.subjectId),
    [state.subjects, state.timer.subjectId],
  );

  // Screen time today computed from real blockedApps usage and todayFocusMinutes
  const screenTimeStats = useMemo(() => {
    const usage = state.dailyUsage;
    const distracted = state.blockedApps.reduce(
      (sum, app) => sum + (app.usedMinutesToday || 0),
      0,
    );
    const productive = focusedMinutes;
    const totalMinutes = distracted + productive;
    const distractedPct = totalMinutes > 0 ? Math.round((distracted / totalMinutes) * 100) : 0;
    const productivePct = totalMinutes > 0 ? 100 - distractedPct : 0;

    // Only compare vs earlier days when genuine history exists
    const earlier = usage.slice(0, Math.max(0, usage.length - 1));
    const avgEarlierDistracted =
      earlier.length > 0
        ? earlier.reduce((sum, p) => sum + p.distractedMinutes, 0) / earlier.length
        : 0;

    const hasComparison = earlier.length > 0 && avgEarlierDistracted > 0;
    const deltaPct = hasComparison
      ? Math.round(((distracted - avgEarlierDistracted) / avgEarlierDistracted) * 100)
      : null;

    return {
      distracted,
      productive,
      distractedPct,
      productivePct,
      deltaPct,
      hasComparison,
      totalMinutes,
    };
  }, [state.dailyUsage, state.blockedApps, focusedMinutes]);

  // Today's schedule blocks
  const todayDow = new Date().getDay();
  const todaySchedules = useMemo(() => {
    const matching = state.scheduleBlocks.filter((b) => b.days.includes(todayDow));
    const source = matching.length > 0 ? matching : state.scheduleBlocks;
    return [...source].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [state.scheduleBlocks, todayDow]);
  const showingAllFallback =
    state.scheduleBlocks.length > 0 &&
    !state.scheduleBlocks.some((b) => b.days.includes(todayDow));

  const timerDisplaySeconds =
    state.timer.mode === 'stopwatch' ? state.timer.elapsedSeconds : state.timer.secondsLeft;
  const isTimerActive = state.timer.status === 'running' || state.timer.status === 'paused';

  const handlePrimaryStart = () => {
    if (state.timer.status === 'idle') {
      startTimer();
    }
    setActiveTab('focus');
  };

  const handleAddWidget = async () => {
    const res = await requestPinWidget();
    if (res.requested) {
      showToast('Check your home screen to place the Freegain widget!', 'success');
    } else {
      showToast('Long-press your Android home screen → Widgets → Freegain', 'info');
    }
  };

  const handleQuickPreset = (preset: 'deep' | 'pomodoro' | 'sprint' | 'youtube') => {
    if (preset === 'youtube') {
      setActiveTab('block');
      showToast('Opened YouTube Study Mode in Blocker', 'info');
      return;
    }

    if (state.timer.status === 'running' && state.timer.strictMode) {
      showToast('Strict Mode is active — finish your locked session first.', 'warning');
      setActiveTab('focus');
      return;
    }

    if (preset === 'deep') {
      setTimerMode('timer');
      setCustomTimerMinutes(50);
      showToast('Deep Focus 50m preset ready', 'success');
    } else if (preset === 'pomodoro') {
      setTimerMode('pomodoro');
      updateSettings({ pomodoroFocusMinutes: 25, pomodoroShortBreakMinutes: 5 });
      showToast('Pomodoro 25m preset ready', 'success');
    } else if (preset === 'sprint') {
      setTimerMode('timer');
      setCustomTimerMinutes(15);
      showToast('Quick Sprint 15m preset ready', 'success');
    }
    setActiveTab('focus');
  };

  const phaseLabel =
    state.timer.mode === 'stopwatch'
      ? 'Stopwatch'
      : state.timer.mode === 'timer'
        ? 'Deep Timer'
        : state.timer.phase === 'focus'
          ? 'Focus Phase'
          : state.timer.phase === 'shortBreak'
            ? 'Short Break'
            : 'Long Break';

  return (
    <div className="screen">
      {/* Top Header */}
      <header className="screen-header">
        <div className="row" style={{ gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              overflow: 'hidden',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--teal) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px var(--primary-glow)',
              flexShrink: 0,
            }}
          >
            {!logoError ? (
              <img
                src="/assets/regain_logo.jpg"
                alt="Freegain"
                onError={() => setLogoError(true)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <Target size={20} color="#052214" strokeWidth={2.5} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.15rem',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.1,
              }}
            >
              Freegain
            </div>
            <div className="text-xs text-muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {state.settings.examGoal} {state.settings.targetYear}
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="badge badge-amber"
            onClick={() => setActiveTab('stats')}
            title="View streak & stamps"
            style={{ padding: '7px 10px', fontSize: '0.78rem', cursor: 'pointer' }}
          >
            <Flame size={14} fill="currentColor" />
            <span className="tabular-nums">{state.streakDays}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => window.dispatchEvent(new CustomEvent('regain:start-tutorial'))}
            aria-label="Start interactive tutorial"
            title="Interactive Tutorial"
            style={{ width: 38, height: 38 }}
          >
            <HelpCircle size={18} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setScheduleOpen(true)}
            aria-label="Open schedule"
            title="Schedule"
            style={{ width: 38, height: 38 }}
          >
            <Calendar size={18} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings"
            style={{ width: 38, height: 38 }}
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* Active Timer Mini Status Banner */}
      {isTimerActive && (
        <button
          type="button"
          onClick={() => setActiveTab('focus')}
          className="card"
          style={{
            padding: '11px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            textAlign: 'left',
            borderColor: state.timer.strictMode
              ? 'rgba(239, 68, 68, 0.42)'
              : 'rgba(34, 197, 94, 0.4)',
            background: state.timer.strictMode
              ? 'linear-gradient(90deg, rgba(239, 68, 68, 0.14), rgba(19, 26, 34, 0.92))'
              : 'linear-gradient(90deg, rgba(34, 197, 94, 0.15), rgba(19, 26, 34, 0.92))',
          }}
        >
          <div className="row" style={{ gap: 10, minWidth: 0 }}>
            <span
              className={state.timer.status === 'running' ? 'animate-pulse-ring' : undefined}
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: state.timer.strictMode ? 'var(--coral)' : 'var(--primary)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 6 }}>
                <span className="font-bold text-sm">
                  {state.timer.status === 'running' ? 'Session Live' : 'Session Paused'}
                </span>
                {state.timer.strictMode && (
                  <span className="badge badge-coral" style={{ padding: '2px 6px', fontSize: '0.65rem' }}>
                    <Lock size={10} /> Strict
                  </span>
                )}
              </div>
              <div className="text-xs text-muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {phaseLabel} · {activeSubject?.name ?? 'General'}
              </div>
            </div>
          </div>

          <div className="row" style={{ gap: 8, flexShrink: 0 }}>
            <span
              className="tabular-nums font-bold"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                color: state.timer.strictMode ? 'var(--coral)' : 'var(--primary)',
              }}
            >
              {formatClock(timerDisplaySeconds)}
            </span>
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
        </button>
      )}

      {/* Subtle App Blocking Permissions Setup Nudge (only when < 5/5) */}
      {permissionsGranted < permissionsTotal && (
        <button
          type="button"
          className="card"
          onClick={() => window.dispatchEvent(new CustomEvent('regain:show-permission-popup'))}
          style={{
            padding: '10px 13px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            textAlign: 'left',
            borderColor: 'rgba(245, 158, 11, 0.34)',
            background:
              'linear-gradient(90deg, rgba(245, 158, 11, 0.12), rgba(19, 26, 34, 0.9))',
          }}
        >
          <div className="row" style={{ gap: 9, minWidth: 0 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: 'var(--amber-soft)',
                color: 'var(--amber)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={16} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="font-bold text-sm tabular-nums">
                Setup App Blocking ({permissionsGranted}/{permissionsTotal})
              </div>
              <div className="text-xs text-muted">
                Complete protection setup to block Reels &amp; distractions
              </div>
            </div>
          </div>
          <ArrowRight size={15} color="var(--amber)" style={{ flexShrink: 0 }} />
        </button>
      )}

      {/* Daily Focus Goal Hero Card */}
      <section
        className="card-glass"
        style={{
          position: 'relative',
          overflow: 'hidden',
          padding: 18,
          background:
            'radial-gradient(ellipse 90% 80% at 15% 10%, rgba(34, 197, 94, 0.14), transparent 62%), var(--surface-glass)',
        }}
      >
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          {/* Glowing SVG Progress Ring */}
          <div
            style={{
              position: 'relative',
              width: ringSize,
              height: ringSize,
              flexShrink: 0,
              filter: 'drop-shadow(0 0 14px rgba(34, 197, 94, 0.25))',
            }}
          >
            <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
              <defs>
                <linearGradient id="home-goal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#14B8A6" />
                </linearGradient>
              </defs>
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringRadius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth={ringStroke}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={ringRadius}
                fill="none"
                stroke="url(#home-goal-grad)"
                strokeWidth={ringStroke}
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                style={{ transition: 'stroke-dashoffset 0.65s var(--ease-out)' }}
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
                className="tabular-nums"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  lineHeight: 1.05,
                }}
              >
                {goalPercent}%
              </span>
              <span className="text-xs text-muted" style={{ marginTop: 2 }}>
                {formatDurationCompact(focusedMinutes)}
              </span>
            </div>
          </div>

          {/* Goal Details & CTA */}
          <div className="col" style={{ flex: 1, minWidth: 0, gap: 8 }}>
            <div>
              <div className="row-between" style={{ gap: 6 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Daily Focus Goal</h2>
                {goalAchieved && (
                  <span className="badge badge-primary" style={{ padding: '2px 7px' }}>
                    <Sparkles size={11} /> Done
                  </span>
                )}
              </div>
              <p className="text-xs text-muted" style={{ marginTop: 3 }}>
                <strong style={{ color: 'var(--text)' }}>{focusedMinutes}m</strong> / {goalMinutes}m focused
                {goalAchieved
                  ? ' · Goal crushed today!'
                  : ` · ${formatDurationCompact(remainingMinutes)} left`}
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handlePrimaryStart}
              style={{ padding: '11px 14px', fontSize: '0.9rem' }}
            >
              <Play size={16} fill="currentColor" />
              {state.timer.status === 'running'
                ? 'Open Live Timer'
                : state.timer.status === 'paused'
                  ? 'Resume Focus'
                  : 'Start Focus'}
            </button>
          </div>
        </div>
      </section>

      {/* Rega Buddy Card */}
      <section className="card" style={{ padding: 14 }}>
        <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
          <RegaAvatar mood={regaMood} size={56} />
          <div className="col" style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 6 }}>
                <span className="card-title" style={{ fontSize: '0.92rem' }}>Rega Buddy</span>
                <span className="badge badge-teal" style={{ padding: '2px 7px', fontSize: '0.68rem' }}>
                  {regaMood === 'strict'
                    ? 'Locked In'
                    : regaMood === 'celebrate'
                      ? 'Proud!'
                      : regaMood === 'focus'
                        ? 'Focusing'
                        : 'Ready'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNudgeIndex((prev) => (prev + 1) % REGA_NUDGES.length)}
                aria-label="Next motivation tip"
                style={{
                  color: 'var(--text-muted)',
                  padding: 4,
                  borderRadius: 8,
                  display: 'inline-flex',
                }}
              >
                <RefreshCw size={14} />
              </button>
            </div>
            <p className="text-sm text-muted" style={{ lineHeight: 1.4 }}>
              &ldquo;{REGA_NUDGES[nudgeIndex]}&rdquo;
            </p>
            <div className="row-between" style={{ marginTop: 2 }}>
              <span className="text-xs text-muted">
                Hey {state.settings.userName.split(' ')[0]} · {state.streakDays}-day streak
              </span>
              <button
                type="button"
                onClick={() =>
                  openShieldPreview('Instagram', 'Reels Feed Blocked — Stay in Focus Mode')
                }
                className="row"
                style={{
                  gap: 4,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--indigo)',
                }}
              >
                <ShieldCheck size={14} />
                Preview Shield
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Screen Time Today Card */}
      <button
        type="button"
        className="card"
        onClick={() => setActiveTab('stats')}
        style={{
          textAlign: 'left',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          transition: 'border-color 0.18s ease',
        }}
      >
        <div className="row-between" style={{ width: '100%' }}>
          <div>
            <div className="card-title">Screen Time Today</div>
            <div className="card-caption tabular-nums">
              {formatDurationCompact(screenTimeStats.totalMinutes)} total · Distracted vs Productive
            </div>
          </div>
          {screenTimeStats.hasComparison && screenTimeStats.deltaPct !== null ? (
            <span
              className={`badge ${screenTimeStats.deltaPct <= 0 ? 'badge-primary' : 'badge-coral'}`}
            >
              {screenTimeStats.deltaPct <= 0 ? (
                <TrendingDown size={12} />
              ) : (
                <TrendingUp size={12} />
              )}
              {screenTimeStats.deltaPct <= 0 ? '↓' : '↑'}{' '}
              {Math.abs(screenTimeStats.deltaPct)}% vs avg
            </span>
          ) : (
            <span className="badge badge-muted">Today</span>
          )}
        </div>

        {/* Stacked Distracted vs Productive Bar */}
        <div
          style={{
            width: '100%',
            height: 10,
            borderRadius: 'var(--radius-full)',
            background: 'var(--surface-elevated)',
            overflow: 'hidden',
            display: 'flex',
          }}
        >
          <div
            style={{
              width: `${screenTimeStats.productivePct}%`,
              background: 'linear-gradient(90deg, var(--primary) 0%, var(--teal) 100%)',
              transition: 'width 0.45s var(--ease-out)',
            }}
          />
          <div
            style={{
              width: `${screenTimeStats.distractedPct}%`,
              background: 'linear-gradient(90deg, #F97316 0%, #EF4444 100%)',
              transition: 'width 0.45s var(--ease-out)',
            }}
          />
        </div>

        <div className="row-between" style={{ width: '100%' }}>
          <div className="row" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 6 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'var(--primary)',
                }}
              />
              <span className="text-xs text-muted tabular-nums">
                Productive <strong style={{ color: 'var(--text)' }}>{formatDurationCompact(screenTimeStats.productive)}</strong>
              </span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'var(--coral)',
                }}
              />
              <span className="text-xs text-muted tabular-nums">
                Distracted <strong style={{ color: 'var(--text)' }}>{formatDurationCompact(screenTimeStats.distracted)}</strong>
              </span>
            </div>
          </div>
          <span className="text-xs font-semibold text-primary row" style={{ gap: 2 }}>
            Stats <ArrowRight size={12} />
          </span>
        </div>
      </button>

      {/* Home-Screen Widget Preview Card */}
      <section
        className="card col"
        style={{
          gap: 12,
          padding: 14,
          background:
            'linear-gradient(135deg, rgba(11, 15, 20, 0.96) 0%, rgba(16, 34, 27, 0.94) 100%)',
          borderColor: 'rgba(16, 185, 129, 0.28)',
        }}
      >
        <div className="row-between" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 8 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#10B981',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LayoutGrid size={15} />
            </div>
            <div>
              <div className="card-title" style={{ fontSize: '0.92rem' }}>
                Home-Screen Widget
              </div>
              <div className="text-xs text-muted">
                Live focus &amp; streak at a glance
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void handleAddWidget()}
            style={{ padding: '7px 12px', fontSize: '0.76rem', flexShrink: 0 }}
          >
            Add Widget
          </button>
        </div>

        {/* Miniature Obsidian Emerald Widget Preview */}
        <div
          style={{
            borderRadius: 16,
            padding: '12px 14px',
            background:
              'radial-gradient(circle at 0% 0%, rgba(16, 185, 129, 0.22), transparent 55%), #090D11',
            border: '1px solid rgba(16, 185, 129, 0.24)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div className="col" style={{ gap: 4, minWidth: 0, flex: 1 }}>
              <div className="row" style={{ gap: 6 }}>
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: state.timer.status === 'running' ? '#22C55E' : '#10B981',
                    boxShadow: state.timer.status === 'running' ? '0 0 8px #22C55E' : undefined,
                  }}
                />
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: '#6EE7B7',
                  }}
                >
                  {state.timer.status === 'running' ? 'Focus Live' : 'Freegain Today'}
                </span>
              </div>
              <div
                className="tabular-nums font-bold"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.18rem',
                  lineHeight: 1.1,
                  color: '#F8FAFC',
                }}
              >
                {formatDurationCompact(focusedMinutes)}{' '}
                <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#94A3B8' }}>
                  / {formatDurationCompact(goalMinutes)}
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: 5,
                  borderRadius: 99,
                  background: 'rgba(255,255,255,0.08)',
                  overflow: 'hidden',
                  marginTop: 2,
                }}
              >
                <div
                  style={{
                    width: `${goalPercent}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: 'linear-gradient(90deg, #10B981, #2DD4BF)',
                  }}
                />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '8px 11px',
                borderRadius: 12,
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                flexShrink: 0,
              }}
            >
              <div className="row" style={{ gap: 3, color: '#FBBF24' }}>
                <Flame size={13} fill="currentColor" />
                <span className="tabular-nums font-bold" style={{ fontSize: '0.92rem' }}>
                  {state.streakDays}
                </span>
              </div>
              <span style={{ fontSize: '0.62rem', color: '#94A3B8', marginTop: 1 }}>
                streak
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <div className="row" style={{ gap: 5, minWidth: 0 }}>
              <Sparkles size={12} color={aiWidgetSnapshot.theme.accent} style={{ flexShrink: 0 }} />
              <span
                className="tabular-nums"
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  color: '#CBD5E1',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                AI Lab · {aiWidgetSnapshot.keys} keys · {aiWidgetSnapshot.tokensToday} tok
              </span>
            </div>
            <div className="row" style={{ gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                onClick={handlePrimaryStart}
                style={{
                  border: 'none',
                  borderRadius: 99,
                  padding: '5px 10px',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  background: '#10B981',
                  color: '#041E14',
                  cursor: 'pointer',
                }}
              >
                Start Focus
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                style={{
                  border: `1px solid ${aiWidgetSnapshot.theme.border}`,
                  borderRadius: 99,
                  padding: '5px 10px',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  background: aiWidgetSnapshot.theme.accentSoft,
                  color: aiWidgetSnapshot.theme.accent,
                  cursor: 'pointer',
                }}
              >
                Ask AI
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Focus Modes Row */}
      <section className="col" style={{ gap: 10 }}>
        <div className="row-between">
          <h3 className="card-title">Quick Focus Modes</h3>
          <span className="text-xs text-muted">Tap to launch</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
          <button
            type="button"
            className="card"
            onClick={() => handleQuickPreset('deep')}
            style={{
              padding: '12px 13px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Clock size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="font-bold text-sm">Deep Focus</div>
              <div className="text-xs text-muted">50m Timer</div>
            </div>
          </button>

          <button
            type="button"
            className="card"
            onClick={() => handleQuickPreset('pomodoro')}
            style={{
              padding: '12px 13px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--teal-soft)',
                color: 'var(--teal)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Target size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="font-bold text-sm">Pomodoro</div>
              <div className="text-xs text-muted">25m / 5m</div>
            </div>
          </button>

          <button
            type="button"
            className="card"
            onClick={() => handleQuickPreset('sprint')}
            style={{
              padding: '12px 13px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--amber-soft)',
                color: 'var(--amber)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Zap size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="font-bold text-sm">Quick Sprint</div>
              <div className="text-xs text-muted">15m Burst</div>
            </div>
          </button>

          <button
            type="button"
            className="card"
            onClick={() => handleQuickPreset('youtube')}
            style={{
              padding: '12px 13px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--coral-soft)',
                color: 'var(--coral)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Youtube size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="font-bold text-sm">YT Study</div>
              <div className="text-xs text-muted">No Shorts</div>
            </div>
          </button>
        </div>
      </section>

      {/* Today's Schedule */}
      <section className="col" style={{ gap: 10 }}>
        <div className="row-between">
          <div>
            <h3 className="card-title">
              Today&apos;s Schedule
              {showingAllFallback && (
                <span className="text-xs text-muted" style={{ fontWeight: 500, marginLeft: 6 }}>
                  (Upcoming)
                </span>
              )}
            </h3>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setScheduleOpen(true)}
            aria-label="Add schedule block"
            style={{ width: 32, height: 32 }}
          >
            <Plus size={16} />
          </button>
        </div>

        {todaySchedules.length === 0 ? (
          <div className="empty-state" style={{ padding: '22px 16px' }}>
            <Calendar size={24} color="var(--text-subtle)" />
            <div className="empty-state-title" style={{ fontSize: '0.92rem' }}>No blocks scheduled</div>
            <div className="empty-state-desc">
              Plan your daily study routine and auto-block distracting apps.
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setScheduleOpen(true)}
            >
              <Plus size={14} /> Add Study Block
            </button>
          </div>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {todaySchedules.slice(0, 4).map((block) => {
              const subject = state.subjects.find((s) => s.id === block.subjectId);
              const color = subject?.color ?? '#22C55E';
              const daySummary = block.days.length === 7
                ? 'Daily'
                : block.days.map((d) => DAY_LABELS[d]).join(', ');

              return (
                <div
                  key={block.id}
                  className="card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    opacity: block.enabled ? 1 : 0.62,
                  }}
                >
                  <div className="row" style={{ gap: 11, minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        width: 4,
                        height: 36,
                        borderRadius: 99,
                        background: color,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="font-semibold text-sm"
                        style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {block.title}
                      </div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                        <span className="text-xs text-muted tabular-nums">
                          {block.startTime} – {block.endTime}
                        </span>
                        {showingAllFallback && (
                          <span className="text-xs text-muted">· {daySummary}</span>
                        )}
                        {block.strictMode && (
                          <span className="badge badge-coral" style={{ padding: '1px 6px', fontSize: '0.64rem' }}>
                            <Lock size={9} /> Strict
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={block.enabled}
                    aria-label={`Toggle ${block.title}`}
                    className={`toggle-switch ${block.enabled ? 'on' : ''}`}
                    onClick={() => toggleScheduleBlock(block.id)}
                  />
                </div>
              );
            })}
            {state.scheduleBlocks.length > 4 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setScheduleOpen(true)}
                style={{ alignSelf: 'center', color: 'var(--text-muted)' }}
              >
                Manage all {state.scheduleBlocks.length} blocks <ChevronDown size={14} />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

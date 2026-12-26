import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Flame,
  Headphones,
  Lock,
  Minus,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import type { AmbientSound, RegaMood, TimerMode, TimerTheme } from '../types/regain';

const SOUND_OPTIONS: { id: AmbientSound; label: string; emoji: string }[] = [
  { id: 'none', label: 'Off', emoji: '🔇' },
  { id: 'lofi', label: 'Lo-fi', emoji: '🎧' },
  { id: 'rain', label: 'Rain', emoji: '🌧️' },
  { id: 'whitenoise', label: 'White Noise', emoji: '🌫️' },
  { id: 'space', label: 'Space', emoji: '🌌' },
  { id: 'binaural', label: 'Binaural', emoji: '🧠' },
];

const THEME_OPTIONS: { id: TimerTheme; label: string; gradient: string }[] = [
  {
    id: 'aurora',
    label: 'Aurora',
    gradient: 'linear-gradient(135deg, #10B981 0%, #14B8A6 55%, #0B0F14 100%)',
  },
  {
    id: 'space',
    label: 'Space',
    gradient: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 55%, #0B0F14 100%)',
  },
  {
    id: 'rain',
    label: 'Rain',
    gradient: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 55%, #0F172A 100%)',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    gradient: 'linear-gradient(135deg, #334155 0%, #1E293B 60%, #0B0F14 100%)',
  },
];

const TIMER_PRESETS = [15, 25, 45, 50, 60, 90];
const POMO_PRESETS = [
  { focus: 25, short: 5, long: 15, label: '25 / 5' },
  { focus: 50, short: 10, long: 20, label: '50 / 10' },
  { focus: 45, short: 15, long: 30, label: '45 / 15' },
];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function FocusScreen() {
  const {
    state,
    setTimerMode,
    setTimerSubject,
    setCustomTimerMinutes,
    toggleTimerStrictMode,
    startTimer,
    pauseTimer,
    resetTimer,
    completeCurrentSession,
    skipPomodoroPhase,
    setTimerTheme,
    setAmbientSound,
    setSoundVolume,
    updateSettings,
    showToast,
  } = useRegain();

  const { timer, settings, subjects, stamps, sessions } = state;

  const [strictWarningAction, setStrictWarningAction] = useState<'pause' | 'reset' | null>(null);
  const [celebration, setCelebration] = useState<{ minutes: number; stampTitle: string | null } | null>(null);

  const prevSessionsLenRef = useRef(sessions.length);
  const prevUnlockedCountRef = useRef(stamps.filter((s) => s.unlocked).length);

  // Detect newly completed focus session (auto-complete or manual Complete button)
  useEffect(() => {
    const unlockedNow = stamps.filter((s) => s.unlocked);
    if (sessions.length > prevSessionsLenRef.current) {
      const latestSession = sessions[0];
      const newStamp =
        unlockedNow.length > prevUnlockedCountRef.current
          ? unlockedNow[unlockedNow.length - 1]?.title ?? null
          : null;
      setCelebration({
        minutes: latestSession?.durationMinutes ?? settings.pomodoroFocusMinutes,
        stampTitle: newStamp,
      });
    }
    prevSessionsLenRef.current = sessions.length;
    prevUnlockedCountRef.current = unlockedNow.length;
  }, [sessions, stamps, settings.pomodoroFocusMinutes]);

  // Clear strict warning if timer is no longer running or strict mode turned off
  useEffect(() => {
    if (timer.status !== 'running' || !timer.strictMode) {
      setStrictWarningAction(null);
    }
  }, [timer.status, timer.strictMode]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === timer.subjectId) ?? subjects[0],
    [subjects, timer.subjectId],
  );

  // Progress calculation
  const displaySeconds = timer.mode === 'stopwatch' ? timer.elapsedSeconds : timer.secondsLeft;
  const progress = useMemo(() => {
    if (timer.mode === 'stopwatch') {
      // Gentle cycling 60-minute dial sweep for stopwatch
      return (timer.elapsedSeconds % 3600) / 3600;
    }
    const total = Math.max(1, timer.totalPhaseSeconds);
    return Math.min(1, Math.max(0, 1 - timer.secondsLeft / total));
  }, [timer.mode, timer.elapsedSeconds, timer.secondsLeft, timer.totalPhaseSeconds]);

  // Ring geometry (268px)
  const ringSize = 268;
  const ringStroke = 11;
  const ringRadius = (ringSize - ringStroke) / 2 - 4;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  // Ring gradient colors driven by phase / strict mode / theme
  const ringPalette = useMemo(() => {
    if (timer.strictMode && timer.status === 'running') {
      return { start: '#EF4444', end: '#F59E0B', glow: 'rgba(239, 68, 68, 0.36)' };
    }
    if (timer.mode === 'pomodoro' && timer.phase !== 'focus') {
      return { start: '#38BDF8', end: '#6366F1', glow: 'rgba(99, 102, 241, 0.34)' };
    }
    if (settings.timerTheme === 'space') {
      return { start: '#6366F1', end: '#A855F7', glow: 'rgba(99, 102, 241, 0.36)' };
    }
    if (settings.timerTheme === 'rain') {
      return { start: '#38BDF8', end: '#14B8A6', glow: 'rgba(56, 189, 248, 0.34)' };
    }
    return { start: '#22C55E', end: '#14B8A6', glow: 'rgba(34, 197, 94, 0.38)' };
  }, [timer.strictMode, timer.status, timer.mode, timer.phase, settings.timerTheme]);

  // Rega mood reacting to state
  const regaMood: RegaMood = useMemo(() => {
    if (celebration) return 'celebrate';
    if (timer.strictMode && timer.status === 'running') return 'strict';
    if (timer.mode === 'pomodoro' && timer.phase !== 'focus') return 'sleep';
    if (timer.status === 'running') return 'focus';
    return 'happy';
  }, [celebration, timer.strictMode, timer.status, timer.mode, timer.phase]);

  const phaseLabel =
    timer.mode === 'stopwatch'
      ? 'Open Stopwatch'
      : timer.mode === 'timer'
        ? 'Deep Focus Timer'
        : timer.phase === 'focus'
          ? 'Focus Session'
          : timer.phase === 'shortBreak'
            ? 'Short Break'
            : 'Long Break';

  const cyclesTotal = Math.max(2, settings.pomodoroCyclesBeforeLongBreak || 4);
  const completedInCycle = timer.completedCycles % cyclesTotal;
  const latestUnlockedStamp = useMemo(
    () => stamps.find((s) => s.unlocked) ?? null,
    [stamps],
  );

  const handleStartPause = () => {
    setCelebration(null);
    if (timer.status === 'running') {
      if (timer.strictMode) {
        setStrictWarningAction('pause');
        pauseTimer(); // triggers warning toast inside context
        return;
      }
      pauseTimer();
    } else {
      startTimer();
    }
  };

  const handleReset = () => {
    if (timer.strictMode && timer.status === 'running') {
      setStrictWarningAction('reset');
      resetTimer(false); // triggers warning toast inside context
      return;
    }
    setStrictWarningAction(null);
    resetTimer(true);
  };

  const handleForceUnlockReset = () => {
    setStrictWarningAction(null);
    resetTimer(true);
    showToast('Strict session broken & reset.', 'info');
  };

  const handleModeSwitch = (mode: TimerMode) => {
    if (timer.strictMode && timer.status === 'running') {
      setStrictWarningAction('reset');
      setTimerMode(mode); // triggers warning toast
      return;
    }
    setCelebration(null);
    setTimerMode(mode);
  };

  const adjustDuration = (delta: number) => {
    if (timer.mode === 'timer') {
      setCustomTimerMinutes(timer.customTimerMinutes + delta);
    } else if (timer.mode === 'pomodoro' && timer.phase === 'focus') {
      const nextMins = Math.max(5, Math.min(120, settings.pomodoroFocusMinutes + delta));
      updateSettings({ pomodoroFocusMinutes: nextMins });
    }
  };

  const activeSound = SOUND_OPTIONS.find((s) => s.id === settings.ambientSound) ?? SOUND_OPTIONS[0];
  const isBreakPhase = timer.mode === 'pomodoro' && timer.phase !== 'focus';

  return (
    <div className={`screen theme-${settings.timerTheme}`}>
      {/* Top Header */}
      <header className="screen-header">
        <div>
          <h1 className="screen-title" style={{ fontSize: '1.25rem' }}>Focus Timer</h1>
          <p className="screen-subtitle">
            {activeSubject?.name ?? 'General'} · {phaseLabel}
          </p>
        </div>

        <div className="row" style={{ gap: 8 }}>
          {settings.ambientSound !== 'none' && (
            <button
              type="button"
              className="badge badge-teal"
              onClick={() => setAmbientSound('none')}
              title="Mute focus audio"
              style={{ padding: '6px 9px', cursor: 'pointer' }}
            >
              <Headphones size={12} />
              <span>{activeSound.label}</span>
            </button>
          )}
          <div className="badge badge-amber" style={{ padding: '6px 9px' }}>
            <Flame size={13} fill="currentColor" />
            <span className="tabular-nums">{state.streakDays}d</span>
          </div>
        </div>
      </header>

      {/* Celebratory Completion Banner */}
      {celebration && (
        <div
          className="card-glass"
          style={{
            padding: '12px 14px',
            borderColor: 'rgba(34, 197, 94, 0.45)',
            background:
              'linear-gradient(135deg, rgba(34, 197, 94, 0.2), rgba(20, 184, 166, 0.14))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div className="row" style={{ gap: 10 }}>
            <div
              className="animate-stamp"
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: 'rgba(245, 158, 11, 0.2)',
                color: 'var(--amber)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {celebration.stampTitle ? <Award size={19} /> : <Sparkles size={19} />}
            </div>
            <div>
              <div className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                Session Complete! +{celebration.minutes}m logged
              </div>
              <div className="text-xs text-muted">
                {celebration.stampTitle
                  ? `Study Stamp unlocked: ${celebration.stampTitle}`
                  : latestUnlockedStamp
                    ? `Keep going · Stamp: ${latestUnlockedStamp.title}`
                    : 'Great focus sprint! Streak updated.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            aria-label="Dismiss celebration banner"
            style={{ color: 'var(--text-muted)', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Segmented Pill Mode Switcher */}
      <div className="pill-tabs" role="tablist" aria-label="Timer mode">
        {(
          [
            { id: 'pomodoro', label: 'Pomodoro' },
            { id: 'timer', label: 'Timer' },
            { id: 'stopwatch', label: 'Stopwatch' },
          ] as { id: TimerMode; label: string }[]
        ).map((tab) => {
          const isActive = timer.mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`pill-tab ${isActive ? 'active-primary' : ''}`}
              onClick={() => handleModeSwitch(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Hero Circular Timer Dial */}
      <section
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px 0',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: ringSize,
            height: ringSize,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            filter: `drop-shadow(0 0 26px ${ringPalette.glow})`,
          }}
        >
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            style={{ position: 'absolute', inset: 0 }}
          >
            <defs>
              <linearGradient id="focus-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={ringPalette.start} />
                <stop offset="100%" stopColor={ringPalette.end} />
              </linearGradient>
            </defs>

            {/* Subtle outer dashed guide ring */}
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringRadius + 7}
              fill="none"
              stroke="rgba(255, 255, 255, 0.06)"
              strokeWidth="1.5"
              strokeDasharray="4 6"
            />

            {/* Main track */}
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringRadius}
              fill="rgba(11, 15, 20, 0.42)"
              stroke="rgba(255, 255, 255, 0.09)"
              strokeWidth={ringStroke}
            />

            {/* Active progress arc */}
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringRadius}
              fill="none"
              stroke="url(#focus-ring-grad)"
              strokeWidth={ringStroke}
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
              style={{
                transition:
                  timer.status === 'running'
                    ? 'stroke-dashoffset 0.9s linear'
                    : 'stroke-dashoffset 0.35s var(--ease-out)',
              }}
            />
          </svg>

          {/* Center Dial Content */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {/* Phase & Strict Mode Badge */}
            <div className="row" style={{ gap: 6 }}>
              <span
                className={`badge ${
                  isBreakPhase
                    ? 'badge-indigo'
                    : timer.strictMode && timer.status === 'running'
                      ? 'badge-coral'
                      : 'badge-primary'
                }`}
                style={{ padding: '3px 9px', fontSize: '0.7rem' }}
              >
                {phaseLabel}
              </span>
              {timer.strictMode && (
                <span className="badge badge-coral" style={{ padding: '3px 7px', fontSize: '0.68rem' }}>
                  <Lock size={10} /> Locked
                </span>
              )}
            </div>

            {/* Huge Tabular Countdown */}
            <div
              className="tabular-nums"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: displaySeconds >= 3600 ? '2.65rem' : '3.35rem',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                color: 'var(--text)',
                marginTop: 2,
              }}
            >
              {formatClock(displaySeconds)}
            </div>

            {/* Pomodoro Cycle Dots */}
            {timer.mode === 'pomodoro' && (
              <div className="row" style={{ gap: 7, marginTop: 2 }} aria-label="Pomodoro cycles">
                {Array.from({ length: cyclesTotal }).map((_, idx) => {
                  const filled = idx < completedInCycle;
                  const current = idx === completedInCycle && timer.phase === 'focus';
                  return (
                    <span
                      key={idx}
                      style={{
                        width: current ? 18 : 8,
                        height: 8,
                        borderRadius: 99,
                        background: filled
                          ? ringPalette.start
                          : current
                            ? 'rgba(255,255,255,0.55)'
                            : 'rgba(255,255,255,0.16)',
                        transition: 'all 0.25s var(--ease-out)',
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Reactive Rega Mini Avatar */}
            <div style={{ marginTop: 4 }}>
              <RegaAvatar mood={regaMood} size={42} />
            </div>
          </div>
        </div>
      </section>

      {/* Subject Tag Horizontal Pill Selector */}
      <section className="col" style={{ gap: 6 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 4,
            scrollbarWidth: 'none',
          }}
        >
          {subjects.map((subject) => {
            const selected = subject.id === timer.subjectId;
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => setTimerSubject(subject.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '7px 12px',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  background: selected ? `${subject.color}22` : 'var(--surface-glass)',
                  color: selected ? 'var(--text)' : 'var(--text-muted)',
                  border: `1px solid ${selected ? subject.color : 'var(--border)'}`,
                  transition: 'all 0.18s ease',
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: subject.color,
                    boxShadow: selected ? `0 0 8px ${subject.color}` : 'none',
                  }}
                />
                {subject.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Duration Adjuster (visible when idle & not stopwatch) */}
      {timer.status === 'idle' && timer.mode !== 'stopwatch' && (
        <section
          className="card-glass"
          style={{
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div className="row-between">
            <span className="text-xs font-semibold text-muted">
              {timer.mode === 'pomodoro' ? 'Pomodoro Duration' : 'Custom Timer Minutes'}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => adjustDuration(-5)}
                aria-label="Decrease duration by 5 minutes"
              >
                <Minus size={14} />
              </button>
              <span className="tabular-nums font-bold text-sm" style={{ minWidth: 42, textAlign: 'center' }}>
                {timer.mode === 'pomodoro'
                  ? `${settings.pomodoroFocusMinutes}m`
                  : `${timer.customTimerMinutes}m`}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => adjustDuration(5)}
                aria-label="Increase duration by 5 minutes"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 6,
              overflowX: 'auto',
              scrollbarWidth: 'none',
            }}
          >
            {timer.mode === 'pomodoro'
              ? POMO_PRESETS.map((preset) => {
                  const active = settings.pomodoroFocusMinutes === preset.focus;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        updateSettings({
                          pomodoroFocusMinutes: preset.focus,
                          pomodoroShortBreakMinutes: preset.short,
                          pomodoroLongBreakMinutes: preset.long,
                        })
                      }
                      style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        background: active ? 'var(--primary-soft)' : 'var(--surface-elevated)',
                        color: active ? 'var(--primary)' : 'var(--text-muted)',
                        border: `1px solid ${active ? 'rgba(34,197,94,0.35)' : 'var(--border)'}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })
              : TIMER_PRESETS.map((m) => {
                  const active = timer.customTimerMinutes === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCustomTimerMinutes(m)}
                      style={{
                        flex: 1,
                        padding: '6px 8px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        background: active ? 'var(--primary-soft)' : 'var(--surface-elevated)',
                        color: active ? 'var(--primary)' : 'var(--text-muted)',
                        border: `1px solid ${active ? 'rgba(34,197,94,0.35)' : 'var(--border)'}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {m}m
                    </button>
                  );
                })}
          </div>
        </section>
      )}

      {/* Clean Circular Controls Row */}
      <section
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 22,
          padding: '4px 0',
        }}
      >
        <button
          type="button"
          className="icon-btn"
          onClick={handleReset}
          aria-label="Reset timer"
          title="Reset"
          style={{
            width: 54,
            height: 54,
            background: 'var(--surface-glass)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <RotateCcw size={20} />
        </button>

        <button
          type="button"
          onClick={handleStartPause}
          aria-label={timer.status === 'running' ? 'Pause timer' : 'Start timer'}
          style={{
            width: 78,
            height: 78,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background:
              timer.status === 'running'
                ? 'var(--surface-elevated)'
                : `linear-gradient(135deg, ${ringPalette.start} 0%, ${ringPalette.end} 100%)`,
            color: timer.status === 'running' ? 'var(--text)' : '#052214',
            border:
              timer.status === 'running'
                ? `2px solid ${timer.strictMode ? 'var(--coral)' : 'var(--border-strong)'}`
                : 'none',
            boxShadow:
              timer.status === 'running'
                ? '0 8px 24px rgba(0, 0, 0, 0.35)'
                : `0 10px 30px ${ringPalette.glow}`,
            transition: 'transform 0.14s var(--ease-out), box-shadow 0.2s ease',
          }}
        >
          {timer.status === 'running' ? (
            <Pause size={30} fill="currentColor" />
          ) : (
            <Play size={30} fill="currentColor" style={{ marginLeft: 3 }} />
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={() => (isBreakPhase ? skipPomodoroPhase() : completeCurrentSession())}
          aria-label={isBreakPhase ? 'Skip break' : 'Complete and log session'}
          title={isBreakPhase ? 'Skip break' : 'Complete session'}
          style={{
            width: 54,
            height: 54,
            background: 'var(--surface-glass)',
            borderColor: 'var(--border-strong)',
            color: isBreakPhase ? 'var(--indigo)' : 'var(--primary)',
          }}
        >
          {isBreakPhase ? <SkipForward size={20} /> : <Check size={22} strokeWidth={2.5} />}
        </button>
      </section>

      {/* Strict Mode Warning Confirmation */}
      {strictWarningAction && (
        <div
          className="card"
          style={{
            borderColor: 'rgba(239, 68, 68, 0.5)',
            background: 'rgba(239, 68, 68, 0.12)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
            <AlertTriangle size={18} color="var(--coral)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div className="font-bold text-sm" style={{ color: 'var(--coral)' }}>
                Strict Mode Lock Active
              </div>
              <p className="text-xs text-muted" style={{ marginTop: 2 }}>
                Leaving or {strictWarningAction === 'pause' ? 'pausing' : 'resetting'} now breaks your locked sprint. Stay strong!
              </p>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              onClick={() => setStrictWarningAction(null)}
            >
              Stay Focused
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleForceUnlockReset}
            >
              Break Lock
            </button>
          </div>
        </div>
      )}

      {/* Strict Mode Toggle Card */}
      <section
        className="card-glass"
        style={{
          padding: '13px 15px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          borderColor: timer.strictMode ? 'rgba(239, 68, 68, 0.38)' : 'var(--border-strong)',
        }}
      >
        <div className="row" style={{ gap: 11, minWidth: 0 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 11,
              background: timer.strictMode ? 'var(--coral-soft)' : 'var(--surface-elevated)',
              color: timer.strictMode ? 'var(--coral)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Lock size={17} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="font-bold text-sm">Strict Mode</div>
            <div className="text-xs text-muted">
              {timer.strictMode
                ? 'Locked — blocks apps & discourages early exit'
                : 'Allow pausing or switching modes anytime'}
            </div>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={timer.strictMode}
          aria-label="Toggle strict mode"
          className={`toggle-switch strict ${timer.strictMode ? 'on' : ''}`}
          onClick={toggleTimerStrictMode}
        />
      </section>

      {/* Bottom Quick-Tool Card: Focus Music */}
      <section className="card-glass" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row-between">
          <div className="row" style={{ gap: 8 }}>
            <Music size={16} color="var(--teal)" />
            <span className="card-title" style={{ fontSize: '0.9rem' }}>Focus Music</span>
          </div>
          <span className="text-xs text-muted">
            {settings.ambientSound === 'none'
              ? 'Muted'
              : timer.status === 'running'
                ? `Playing ${activeSound.label}`
                : `${activeSound.label} selected`}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 7,
          }}
        >
          {SOUND_OPTIONS.map((opt) => {
            const active = settings.ambientSound === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAmbientSound(opt.id)}
                style={{
                  padding: '8px 6px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                  background: active ? 'var(--teal-soft)' : 'var(--surface-elevated)',
                  color: active ? 'var(--teal)' : 'var(--text-muted)',
                  border: `1px solid ${active ? 'rgba(20,184,166,0.4)' : 'var(--border)'}`,
                  transition: 'all 0.16s ease',
                }}
              >
                <span style={{ fontSize: '1rem', lineHeight: 1 }}>{opt.emoji}</span>
                <span style={{ whiteSpace: 'nowrap' }}>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Volume Slider */}
        {settings.ambientSound !== 'none' && (
          <div className="row" style={{ gap: 10 }}>
            <button
              type="button"
              onClick={() => setSoundVolume(settings.soundVolume > 0 ? 0 : 0.6)}
              aria-label="Toggle mute"
              style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
            >
              {settings.soundVolume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              onChange={(e) => setSoundVolume(parseFloat(e.target.value))}
              aria-label="Focus music volume"
              style={{
                flex: 1,
                accentColor: 'var(--teal)',
                cursor: 'pointer',
              }}
            />
            <span className="text-xs text-muted tabular-nums" style={{ minWidth: 32, textAlign: 'right' }}>
              {Math.round(settings.soundVolume * 100)}%
            </span>
          </div>
        )}
      </section>

      {/* Bottom Quick-Tool Card: Theme Picker */}
      <section className="card-glass" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row-between">
          <div className="row" style={{ gap: 8 }}>
            <Palette size={16} color="var(--primary)" />
            <span className="card-title" style={{ fontSize: '0.9rem' }}>Atmosphere Theme</span>
          </div>
          <span className="text-xs text-muted" style={{ textTransform: 'capitalize' }}>
            {settings.timerTheme}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          {THEME_OPTIONS.map((t) => {
            const active = settings.timerTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTimerTheme(t.id)}
                style={{
                  padding: '8px 6px',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  background: active ? 'var(--surface-elevated)' : 'transparent',
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                  transition: 'all 0.16s ease',
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: t.gradient,
                    border: active ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.18)',
                    boxShadow: active ? '0 0 12px rgba(255,255,255,0.22)' : 'none',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: active ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

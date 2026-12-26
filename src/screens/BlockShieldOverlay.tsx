import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Flame,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import {
  grantTemporaryUnlock,
  isNativeAndroid,
  resolveAppPackageName,
} from '../utils/nativePermissions';

const BREATH_TOTAL_SECONDS = 5;

export function BlockShieldOverlay() {
  const { state, shieldPreview, closeShieldPreview, setActiveTab, showToast } = useRegain();
  const [unlockStep, setUnlockStep] = useState<'shield' | 'breathe' | 'pledge'>('shield');
  const [secondsLeft, setSecondsLeft] = useState(BREATH_TOTAL_SECONDS);
  const [pledgeChecked, setPledgeChecked] = useState(false);

  // Reset friction flow whenever overlay opens or closes
  useEffect(() => {
    if (!shieldPreview.open) {
      setUnlockStep('shield');
      setSecondsLeft(BREATH_TOTAL_SECONDS);
      setPledgeChecked(false);
    }
  }, [shieldPreview.open]);

  // 5-second mindful breathing countdown
  useEffect(() => {
    if (!shieldPreview.open || unlockStep !== 'breathe') return;
    if (secondsLeft <= 0) {
      setUnlockStep('pledge');
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [shieldPreview.open, unlockStep, secondsLeft]);

  const matchedApp = useMemo(() => {
    const target = shieldPreview.appName.toLowerCase();
    return state.blockedApps.find(
      (app) => target.includes(app.name.toLowerCase()) || target.includes(app.id.toLowerCase()),
    );
  }, [shieldPreview.appName, state.blockedApps]);

  if (!shieldPreview.open) return null;

  const isStrict = state.timer.strictMode || state.settings.strictModeDefault;
  const examLabel = state.settings.examGoal ? `${state.settings.examGoal}` : 'study';
  const ringProgress = ((BREATH_TOTAL_SECONDS - secondsLeft) / BREATH_TOTAL_SECONDS) * 100;
  const circumference = 2 * Math.PI * 34;
  const strokeDashoffset = circumference - (ringProgress / 100) * circumference;

  const handleBackToFocus = () => {
    closeShieldPreview();
    setActiveTab('focus');
  };

  const handleStartFrictionUnlock = () => {
    setSecondsLeft(BREATH_TOTAL_SECONDS);
    setPledgeChecked(false);
    setUnlockStep('breathe');
  };

  const handleGrantFiveMin = () => {
    if (!pledgeChecked) return;
    if (isNativeAndroid()) {
      const packageName = matchedApp
        ? resolveAppPackageName(matchedApp)
        : resolveAppPackageName({
            id: shieldPreview.appName.toLowerCase().split(' ')[0],
            name: shieldPreview.appName,
          });
      void grantTemporaryUnlock(packageName, 5);
    }
    closeShieldPreview();
    showToast(`5-minute mindful pass granted for ${shieldPreview.appName}. Rega will guard again soon.`, 'warning');
  };

  const breathCue =
    secondsLeft >= 4 ? 'Inhale slowly...' : secondsLeft >= 2 ? 'Hold gently...' : 'Exhale & decide...';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${shieldPreview.appName} blocked shield`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(20px + var(--safe-top)) 20px calc(24px + var(--safe-bottom))',
        background:
          'radial-gradient(ellipse 85% 55% at 50% 18%, rgba(16, 185, 129, 0.24), transparent 62%),' +
          'radial-gradient(ellipse 65% 45% at 50% 82%, rgba(245, 158, 11, 0.16), transparent 60%),' +
          'rgba(6, 10, 15, 0.96)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        animation: 'fadeIn 0.22s ease-out',
        overflowY: 'auto',
      }}
    >
      {/* Top status bar */}
      <div
        className="row-between"
        style={{
          position: 'fixed',
          top: 'calc(16px + var(--safe-top))',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 36px)',
          maxWidth: 444,
          zIndex: 2,
        }}
      >
        <span
          className={`badge ${isStrict ? 'badge-amber' : 'badge-primary'}`}
          style={{ padding: '6px 12px' }}
        >
          {isStrict ? <Lock size={12} /> : <ShieldCheck size={12} />}
          {isStrict ? 'Strict Guard Active' : 'Rega Shield Active'}
        </span>

        <button
          type="button"
          className="icon-btn"
          style={{ width: 34, height: 34, background: 'rgba(255,255,255,0.06)' }}
          onClick={closeShieldPreview}
          aria-label="Close shield preview"
        >
          <X size={16} />
        </button>
      </div>

      {/* Main Shield Content */}
      <div
        style={{
          width: '100%',
          maxWidth: 380,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
          marginTop: 28,
        }}
      >
        {/* Glowing Aura Avatar */}
        <div
          style={{
            position: 'relative',
            width: 148,
            height: 148,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="animate-pulse-ring"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(16, 185, 129, 0.34) 0%, rgba(245, 158, 11, 0.14) 55%, transparent 74%)',
              border: '1px solid rgba(52, 211, 153, 0.32)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 14,
              borderRadius: '50%',
              border: '1px dashed rgba(251, 191, 36, 0.36)',
              pointerEvents: 'none',
            }}
          />
          <RegaAvatar mood="guard" size={96} />
          <span
            style={{
              position: 'absolute',
              bottom: 8,
              right: 12,
              width: 30,
              height: 30,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #F59E0B, #D97706)',
              color: '#0F172A',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.45)',
              border: '2px solid #0B0F14',
            }}
          >
            <ShieldAlert size={15} strokeWidth={2.5} />
          </span>
        </div>

        {/* Title & Willpower Nudge */}
        <div className="col" style={{ gap: 8, alignItems: 'center' }}>
          <h1
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              color: '#F8FAFC',
              letterSpacing: '-0.025em',
            }}
          >
            {shieldPreview.appName} is blocked
          </h1>
          <p
            style={{
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#6EE7B7',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              padding: '5px 12px',
              borderRadius: 'var(--radius-full)',
            }}
          >
            {shieldPreview.reason}
          </p>
          <p
            style={{
              fontSize: '0.92rem',
              color: '#CBD5E1',
              maxWidth: 320,
              lineHeight: 1.5,
              marginTop: 4,
            }}
          >
            Take a breath — your <strong style={{ color: '#FCD34D' }}>{examLabel}</strong> streak
            matters more than 30 seconds of scrolling.
          </p>
        </div>

        {/* Session / Limit Stats */}
        <div
          style={{
            width: '100%',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          <div
            className="card-glass"
            style={{ padding: '12px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
          >
            <Flame size={16} color="#F59E0B" />
            <span className="tabular-nums font-bold" style={{ fontSize: '1.05rem', color: '#F8FAFC' }}>
              {state.streakDays}d
            </span>
            <span className="text-xs" style={{ color: '#94A3B8' }}>
              Streak
            </span>
          </div>

          <div
            className="card-glass"
            style={{ padding: '12px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
          >
            <Clock size={16} color="#34D399" />
            <span className="tabular-nums font-bold" style={{ fontSize: '1.05rem', color: '#F8FAFC' }}>
              {matchedApp
                ? `${matchedApp.usedMinutesToday}/${matchedApp.limitMinutes || '∞'}m`
                : `${state.todayFocusMinutes}m`}
            </span>
            <span className="text-xs" style={{ color: '#94A3B8' }}>
              {matchedApp ? 'Used / Limit' : 'Focused'}
            </span>
          </div>

          <div
            className="card-glass"
            style={{ padding: '12px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
          >
            <Sparkles size={16} color="#818CF8" />
            <span className="tabular-nums font-bold" style={{ fontSize: '1.05rem', color: '#F8FAFC' }}>
              {Math.floor(state.todayFocusMinutes / 60)}h {state.todayFocusMinutes % 60}m
            </span>
            <span className="text-xs" style={{ color: '#94A3B8' }}>
              Focus Today
            </span>
          </div>
        </div>

        {/* Action Panel */}
        {unlockStep === 'shield' && (
          <div className="col" style={{ width: '100%', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              onClick={handleBackToFocus}
            >
              <ArrowLeft size={18} />
              Back to Focus
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{
                color: '#94A3B8',
                fontSize: '0.86rem',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
              onClick={handleStartFrictionUnlock}
            >
              <Wind size={15} />
              Need 5 min?
            </button>
          </div>
        )}

        {unlockStep === 'breathe' && (
          <div
            className="card-glass col"
            style={{
              width: '100%',
              alignItems: 'center',
              gap: 12,
              padding: 18,
              borderColor: 'rgba(245, 158, 11, 0.3)',
            }}
          >
            <div style={{ position: 'relative', width: 84, height: 84 }}>
              <svg width="84" height="84" viewBox="0 0 84 84" style={{ transform: 'rotate(-90deg)' }}>
                <circle
                  cx="42"
                  cy="42"
                  r="34"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="6"
                />
                <circle
                  cx="42"
                  cy="42"
                  r="34"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  style={{ transition: 'stroke-dashoffset 0.9s linear' }}
                />
              </svg>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: '#FCD34D',
                }}
                className="tabular-nums"
              >
                {secondsLeft}
              </div>
            </div>
            <div className="col" style={{ gap: 2, alignItems: 'center' }}>
              <span style={{ fontWeight: 700, color: '#F8FAFC', fontSize: '0.95rem' }}>{breathCue}</span>
              <span className="text-xs" style={{ color: '#94A3B8' }}>
                A 5-second pause stops autopilot scrolling.
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block btn-sm"
              onClick={handleBackToFocus}
            >
              Actually, Back to Focus
            </button>
          </div>
        )}

        {unlockStep === 'pledge' && (
          <div
            className="card-glass col"
            style={{
              width: '100%',
              gap: 12,
              padding: 18,
              textAlign: 'left',
              borderColor: 'rgba(245, 158, 11, 0.35)',
            }}
          >
            <div className="row" style={{ gap: 8 }}>
              <ShieldAlert size={16} color="#F59E0B" />
              <span className="font-bold" style={{ fontSize: '0.9rem', color: '#F8FAFC' }}>
                Quick Mindful Pledge
              </span>
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                fontSize: '0.84rem',
                color: '#CBD5E1',
                cursor: 'pointer',
                lineHeight: 1.4,
              }}
            >
              <input
                type="checkbox"
                checked={pledgeChecked}
                onChange={(e) => setPledgeChecked(e.target.checked)}
                style={{ marginTop: 2, width: 16, height: 16, accentColor: '#22C55E', cursor: 'pointer' }}
              />
              <span>
                I genuinely need {shieldPreview.appName} for a quick check and will return to my{' '}
                {examLabel} goal in 5 minutes.
              </span>
            </label>

            <div className="row" style={{ gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ flex: 1 }}
                onClick={handleBackToFocus}
              >
                Stay Focused
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                disabled={!pledgeChecked}
                onClick={handleGrantFiveMin}
              >
                Unlock 5 min
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Shield,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';
import { RegaAvatar } from '../components/ui/RegaAvatar';

const EXAM_TRACKS = ['JEE', 'NEET', 'UPSC', 'CAT', 'GATE', 'Boards', 'College/Coding', 'Custom'];
const TARGET_YEARS = [2025, 2026, 2027, 2028, 2029, 2030];
const DISTRACTION_APP_IDS = ['instagram', 'youtube', 'snapchat', 'tiktok', 'reddit', 'x-twitter'];

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function OnboardingModal() {
  const {
    onboardingOpen,
    state,
    completeOnboarding,
    toggleAppBlocked,
    toggleAppFeedBlock,
  } = useRegain();

  const [step, setStep] = useState(0);
  const [userName, setUserName] = useState(state.settings.userName || '');
  const [examGoal, setExamGoal] = useState(state.settings.examGoal || 'JEE');
  const [targetYear, setTargetYear] = useState(state.settings.targetYear || 2026);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(state.settings.dailyGoalMinutes || 240);
  const [logoError, setLogoError] = useState(false);
  const [mascotError, setMascotError] = useState(false);

  if (!onboardingOpen) return null;

  const distractionApps = state.blockedApps.filter((app) => DISTRACTION_APP_IDS.includes(app.id));
  const feedApps = state.blockedApps.filter((app) => app.supportsFeedBlock);
  const allFeedsBlocked = feedApps.length > 0 && feedApps.every((app) => app.blockReelsOrShorts);
  const blockedCount = distractionApps.filter((app) => app.isBlockedNow).length;

  const handleToggleAllFeeds = () => {
    const nextValue = !allFeedsBlocked;
    feedApps.forEach((app) => {
      if (app.blockReelsOrShorts !== nextValue) {
        toggleAppFeedBlock(app.id);
      }
    });
  };

  const handleFinish = () => {
    completeOnboarding({
      userName: userName.trim() || state.settings.userName || 'Scholar',
      examGoal,
      targetYear,
      dailyGoalMinutes,
    });
    setStep(0);
  };

  const totalSteps = 4;

  return (
    <div
      className="modal-overlay"
      style={{ alignItems: 'center', padding: 14, zIndex: 100 }}
      role="dialog"
      aria-modal="true"
      aria-label="Regain Onboarding"
    >
      <div
        className="modal-sheet"
        style={{
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-strong)',
          maxHeight: '92dvh',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Top Progress Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 18px 8px',
          }}
        >
          <button
            type="button"
            className="icon-btn"
            style={{ width: 34, height: 34, visibility: step === 0 ? 'hidden' : 'visible' }}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            aria-label="Previous step"
          >
            <ArrowLeft size={16} />
          </button>

          {/* Progress Dots */}
          <div className="row" style={{ gap: 6 }} aria-label={`Step ${step + 1} of ${totalSteps}`}>
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <span
                key={idx}
                style={{
                  width: idx === step ? 24 : 7,
                  height: 7,
                  borderRadius: 99,
                  background: idx <= step ? 'var(--primary)' : 'var(--border-strong)',
                  transition: 'all 0.25s var(--ease-out)',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            className="text-xs font-semibold text-muted"
            style={{ padding: '4px 6px', visibility: step === 3 ? 'hidden' : 'visible' }}
            onClick={handleFinish}
          >
            Skip
          </button>
        </div>

        <div className="modal-body" style={{ paddingTop: 10, gap: 16 }}>
          {/* STEP 1: Welcome */}
          {step === 0 && (
            <div className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 16, paddingTop: 8 }}>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                {!mascotError ? (
                  <img
                    src="/assets/rega_mascot.jpg"
                    alt="Rega mascot"
                    onError={() => setMascotError(true)}
                    style={{
                      width: 132,
                      height: 132,
                      borderRadius: 32,
                      objectFit: 'cover',
                      border: '2px solid rgba(34, 197, 94, 0.45)',
                      boxShadow: '0 12px 36px rgba(34, 197, 94, 0.28)',
                    }}
                  />
                ) : (
                  <RegaAvatar mood="happy" size={112} />
                )}
                {!logoError && (
                  <img
                    src="/assets/regain_logo.jpg"
                    alt="Regain brand logo"
                    onError={() => setLogoError(true)}
                    style={{
                      position: 'absolute',
                      bottom: -8,
                      right: -12,
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      objectFit: 'cover',
                      border: '2px solid var(--surface)',
                      boxShadow: 'var(--shadow-md)',
                    }}
                  />
                )}
              </div>

              <div className="col" style={{ gap: 6, alignItems: 'center' }}>
                <span className="badge badge-primary">
                  <Sparkles size={11} /> Meet Rega, your focus buddy
                </span>
                <h2 style={{ fontSize: '1.65rem', fontWeight: 800 }}>Regain Focus</h2>
                <p className="font-semibold text-primary" style={{ fontSize: '0.98rem' }}>
                  Study more. Scroll less.
                </p>
                <p className="text-sm text-muted" style={{ maxWidth: 300 }}>
                  Block Reels &amp; Shorts, lock into deep Pomodoro sprints, and keep your exam streak alive with friends.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%' }}>
                {[
                  { icon: Zap, label: 'Deep Timer', color: 'var(--primary)' },
                  { icon: Shield, label: 'Reel Shield', color: 'var(--teal)' },
                  { icon: Flame, label: 'Live Streaks', color: 'var(--amber)' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="card-elevated col"
                      style={{ alignItems: 'center', gap: 6, padding: '12px 8px' }}
                    >
                      <Icon size={18} style={{ color: item.color }} />
                      <span className="text-xs font-semibold">{item.label}</span>
                    </div>
                  );
                })}
              </div>

              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setStep(1)}>
                Let&apos;s set up your goal <ArrowRight size={17} />
              </button>
            </div>
          )}

          {/* STEP 2: Your Goal */}
          {step === 1 && (
            <div className="col" style={{ gap: 14 }}>
              <div className="row" style={{ gap: 12 }}>
                <RegaAvatar mood="focus" size={50} />
                <div>
                  <h2 style={{ fontSize: '1.25rem' }}>What are we crushing?</h2>
                  <p className="text-xs text-muted">
                    Rega personalizes your daily targets and study groups.
                  </p>
                </div>
              </div>

              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="ob-name" className="text-xs font-semibold text-muted">
                  Your Name
                </label>
                <input
                  id="ob-name"
                  type="text"
                  className="input"
                  placeholder="Enter your name"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  maxLength={32}
                />
              </div>

              <div className="col" style={{ gap: 6 }}>
                <span className="text-xs font-semibold text-muted">Exam / Focus Track</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {EXAM_TRACKS.map((track) => {
                    const active = examGoal === track;
                    return (
                      <button
                        key={track}
                        type="button"
                        onClick={() => setExamGoal(track)}
                        className={active ? 'badge badge-primary' : 'badge badge-muted'}
                        style={{
                          cursor: 'pointer',
                          padding: '8px 13px',
                          fontSize: '0.8rem',
                          border: active ? '1px solid rgba(34, 197, 94, 0.45)' : undefined,
                        }}
                      >
                        {track}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="col" style={{ gap: 6 }}>
                <span className="text-xs font-semibold text-muted">Target Year</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {TARGET_YEARS.map((y) => {
                    const active = targetYear === y;
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setTargetYear(y)}
                        className="tabular-nums"
                        style={{
                          padding: '9px 6px',
                          borderRadius: 'var(--radius-sm)',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          background: active ? 'var(--primary-soft)' : 'var(--surface-elevated)',
                          color: active ? 'var(--primary)' : 'var(--text-muted)',
                          border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
                        }}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card-elevated col" style={{ gap: 8 }}>
                <div className="row-between">
                  <div className="row" style={{ gap: 6 }}>
                    <Target size={15} className="text-primary" />
                    <span className="text-xs font-semibold">Daily Focus Goal</span>
                  </div>
                  <span className="badge badge-primary tabular-nums">
                    {formatMinutes(dailyGoalMinutes)} / day
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={600}
                  step={15}
                  value={dailyGoalMinutes}
                  onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--primary)' }}
                  aria-label="Onboarding daily focus goal"
                />
                <div className="row-between text-xs text-muted tabular-nums">
                  <span>30m</span>
                  <span>4h</span>
                  <span>10h</span>
                </div>
              </div>

              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setStep(2)}>
                Next: Tame Distractions <ArrowRight size={17} />
              </button>
            </div>
          )}

          {/* STEP 3: Tame Distractions */}
          {step === 2 && (
            <div className="col" style={{ gap: 14 }}>
              <div className="row" style={{ gap: 12 }}>
                <RegaAvatar mood="guard" size={50} />
                <div>
                  <h2 style={{ fontSize: '1.25rem' }}>Tame Distractions</h2>
                  <p className="text-xs text-muted">
                    Tap apps to shield during focus sessions.
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {distractionApps.map((app) => {
                  const isBlocked = app.isBlockedNow;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => toggleAppBlocked(app.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '12px',
                        borderRadius: 'var(--radius-md)',
                        background: isBlocked ? 'var(--coral-soft)' : 'var(--surface-elevated)',
                        border: isBlocked ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid var(--border)',
                        textAlign: 'left',
                        transition: 'all 0.16s ease',
                      }}
                    >
                      <div className="row" style={{ gap: 8, minWidth: 0 }}>
                        <span style={{ fontSize: '1.2rem' }}>{app.iconEmoji}</span>
                        <span className="text-sm font-semibold" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {app.name}
                        </span>
                      </div>
                      <span
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          background: isBlocked ? 'var(--coral)' : 'var(--surface)',
                          color: isBlocked ? '#FFFFFF' : 'var(--text-subtle)',
                          border: isBlocked ? 'none' : '1px solid var(--border-strong)',
                        }}
                      >
                        {isBlocked && <Check size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Reels / Shorts Feed Block Card */}
              <div
                className="card-elevated row-between"
                style={{
                  borderColor: allFeedsBlocked ? 'rgba(34, 197, 94, 0.4)' : 'var(--border)',
                  background: allFeedsBlocked ? 'rgba(34, 197, 94, 0.08)' : undefined,
                }}
              >
                <div className="row" style={{ gap: 10 }}>
                  <Shield size={18} className={allFeedsBlocked ? 'text-primary' : 'text-muted'} />
                  <div>
                    <div className="text-sm font-bold">Block Reels &amp; Shorts Feeds</div>
                    <div className="text-xs text-muted">
                      Keep DMs &amp; study videos, kill infinite scroll
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${allFeedsBlocked ? 'on' : ''}`}
                  onClick={handleToggleAllFeeds}
                  aria-label="Toggle Reels and Shorts feed blocking"
                  aria-pressed={allFeedsBlocked}
                />
              </div>

              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setStep(3)}>
                Almost Ready <ArrowRight size={17} />
              </button>
            </div>
          )}

          {/* STEP 4: Ready! */}
          {step === 3 && (
            <div className="col" style={{ alignItems: 'center', textAlign: 'center', gap: 16, paddingTop: 6 }}>
              {!mascotError ? (
                <img
                  src="/assets/rega_mascot.jpg"
                  alt="Celebratory Rega mascot"
                  onError={() => setMascotError(true)}
                  style={{
                    width: 112,
                    height: 112,
                    borderRadius: 28,
                    objectFit: 'cover',
                    border: '2px solid var(--amber)',
                    boxShadow: '0 10px 30px rgba(245, 158, 11, 0.3)',
                  }}
                />
              ) : (
                <RegaAvatar mood="celebrate" size={96} />
              )}

              <div className="col" style={{ gap: 6 }}>
                <span className="badge badge-amber" style={{ alignSelf: 'center' }}>
                  <Sparkles size={11} /> You&apos;re all set!
                </span>
                <h2 style={{ fontSize: '1.5rem' }}>
                  Let&apos;s crush {examGoal} {targetYear}, {userName.trim() || 'Champ'}!
                </h2>
                <p className="text-sm text-muted">
                  Rega is armed and ready to protect your attention span every single day.
                </p>
              </div>

              <div className="card-elevated col" style={{ width: '100%', gap: 10, textAlign: 'left' }}>
                <div className="row-between">
                  <span className="text-xs text-muted font-semibold">Daily Focus Goal</span>
                  <span className="badge badge-primary tabular-nums">{formatMinutes(dailyGoalMinutes)} / day</span>
                </div>
                <div className="row-between">
                  <span className="text-xs text-muted font-semibold">Streak Target</span>
                  <span className="badge badge-amber">
                    <Flame size={11} /> 7-Day Starter Streak
                  </span>
                </div>
                <div className="row-between">
                  <span className="text-xs text-muted font-semibold">Strict Shield</span>
                  <span className="badge badge-teal">
                    <Shield size={11} /> {blockedCount} apps · {allFeedsBlocked ? 'Feeds Blocked' : 'Custom'}
                  </span>
                </div>
              </div>

              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={handleFinish}>
                Start Focusing
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

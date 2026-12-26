import { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  PlaySquare,
  Shield,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { useRegain } from '../../context/RegainContext';
import type { RegaMood, TabId } from '../../types/regain';
import { RegaAvatar } from './RegaAvatar';

export interface TutorialOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onFinishOpenPermissions: () => void;
}

interface TutorialStep {
  id: string;
  tab: TabId;
  badge: string;
  title: string;
  description: string;
  highlight: string;
  mood: RegaMood;
  accent: string;
  accentSoft: string;
  useMascot?: boolean;
  icon: typeof Timer;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    tab: 'home',
    badge: 'Step 1 of 5 · Welcome',
    title: 'Welcome to Freegain',
    description:
      'Meet Rega, your real on-device focus companion. Freegain helps you study deeply, curb doomscrolling, and build calm digital habits — all privately on your phone.',
    highlight: 'Guided tour · We’ll show you each real screen',
    mood: 'happy',
    accent: 'var(--primary)',
    accentSoft: 'var(--primary-soft)',
    useMascot: true,
    icon: Sparkles,
  },
  {
    id: 'focus-timer',
    tab: 'focus',
    badge: 'Step 2 of 5 · Focus Timer',
    title: 'Focus Timer = Real Blocking',
    description:
      'When the Focus Timer is ON, distracting apps & Reels are blocked. When it’s OFF, everything opens normally.',
    highlight: 'Pick Pomodoro, Timer, or Stopwatch + ambient sounds',
    mood: 'focus',
    accent: 'var(--teal)',
    accentSoft: 'var(--teal-soft)',
    icon: Timer,
  },
  {
    id: 'blocker',
    tab: 'block',
    badge: 'Step 3 of 5 · Blocker',
    title: 'App & Reels Blocker',
    description:
      'Set daily screen-time limits, toggle Reels/Shorts feed-only protection so DMs stay open, and close blocked apps automatically the moment you open them.',
    highlight: 'Smart feed protection · Zero account spying',
    mood: 'guard',
    accent: 'var(--indigo)',
    accentSoft: 'var(--indigo-soft)',
    icon: Shield,
  },
  {
    id: 'youtube-study',
    tab: 'block',
    badge: 'Step 4 of 5 · Study Mode',
    title: 'YouTube Study Mode',
    description:
      'Watch real lectures distraction-free — no Shorts, comments, or rabbit-hole recommendations. Just paste any lecture URL and stay in flow.',
    highlight: 'Clean lecture player right inside Block tab',
    mood: 'focus',
    accent: 'var(--coral)',
    accentSoft: 'var(--coral-soft)',
    icon: PlaySquare,
  },
  {
    id: 'stats-permissions',
    tab: 'stats',
    badge: 'Step 5 of 5 · Finish Setup',
    title: 'Stats, Widget & Permissions',
    description:
      'Track your real focus time and app usage here, add the Freegain Home-Screen Widget for one-tap focus sessions, and enable Android permissions so blocking works live.',
    highlight: 'Next: Check the 3 core blocking permissions',
    mood: 'celebrate',
    accent: 'var(--amber)',
    accentSoft: 'var(--amber-soft)',
    icon: BarChart3,
  },
];

export function TutorialOverlay({
  isOpen,
  onClose,
  onFinishOpenPermissions,
}: TutorialOverlayProps) {
  const { setActiveTab } = useRegain();
  const [step, setStep] = useState(0);
  const [mascotFailed, setMascotFailed] = useState(false);

  const totalSteps = TUTORIAL_STEPS.length;
  const current = TUTORIAL_STEPS[step];
  const isFirst = step === 0;
  const isLast = step === totalSteps - 1;
  const Icon = current.icon;

  // Reset to step 0 when opened
  useEffect(() => {
    if (isOpen) {
      setStep(0);
    }
  }, [isOpen]);

  // Switch active screen so the user sees the real tab behind the card
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(TUTORIAL_STEPS[step].tab);
  }, [isOpen, step, setActiveTab]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && step < totalSteps - 1) {
        setStep((s) => s + 1);
      } else if (e.key === 'ArrowLeft' && step > 0) {
        setStep((s) => s - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, step, totalSteps, onClose]);

  if (!isOpen) return null;

  const progressPct = ((step + 1) / totalSteps) * 100;

  const handleNext = () => {
    if (isLast) {
      onFinishOpenPermissions();
    } else {
      setStep((s) => Math.min(totalSteps - 1, s + 1));
    }
  };

  const handleBack = () => {
    setStep((s) => Math.max(0, s - 1));
  };

  return (
    <div
      className="tutorial-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Freegain Tutorial"
    >
      {/* Top Skip Chip */}
      <button
        type="button"
        className="tutorial-skip-pill"
        onClick={onClose}
        aria-label="Skip tutorial"
      >
        Skip tour
        <X size={14} />
      </button>

      {/* Floating Glassmorphic Spotlight Card */}
      <div className="tutorial-card popup-spring">
        {/* Progress Bar */}
        <div className="tutorial-progress-track" aria-hidden="true">
          <div
            className="tutorial-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Animated Step Content */}
        <div key={step} className="tutorial-step-content">
          <div className="row-between" style={{ gap: 10 }}>
            <span
              className="badge"
              style={{
                background: current.accentSoft,
                color: current.accent,
                border: `1px solid color-mix(in srgb, ${current.accent} 32%, transparent)`,
                fontSize: '0.68rem',
                padding: '3px 9px',
              }}
            >
              {current.badge}
            </span>

            {/* Animated Progress Dots */}
            <div className="row" style={{ gap: 5 }} aria-label={`Step ${step + 1} of ${totalSteps}`}>
              {TUTORIAL_STEPS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-label={`Go to step ${idx + 1}: ${item.title}`}
                  style={{
                    width: idx === step ? 20 : 7,
                    height: 7,
                    borderRadius: 999,
                    background:
                      idx === step
                        ? 'var(--primary)'
                        : idx < step
                          ? 'rgba(34, 197, 94, 0.45)'
                          : 'rgba(148, 163, 184, 0.35)',
                    transition: 'all 0.28s var(--ease-spring)',
                    boxShadow: idx === step ? '0 0 10px var(--primary-glow)' : 'none',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="row" style={{ alignItems: 'flex-start', gap: 14, marginTop: 4 }}>
            {/* Mascot or Icon Badge */}
            {current.useMascot ? (
              <div
                className="tutorial-mascot-frame"
                style={{ animation: 'floatSlow 3.6s ease-in-out infinite' }}
              >
                {!mascotFailed ? (
                  <img
                    src="/assets/rega_mascot.jpg"
                    alt="Rega Mascot"
                    onError={() => setMascotFailed(true)}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                ) : (
                  <RegaAvatar mood={current.mood} size={54} />
                )}
              </div>
            ) : (
              <div
                className="tutorial-icon-badge"
                style={{
                  background: current.accentSoft,
                  color: current.accent,
                  boxShadow: `0 8px 24px color-mix(in srgb, ${current.accent} 28%, transparent)`,
                }}
              >
                <Icon size={24} />
              </div>
            )}

            <div className="col" style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <h3 className="tutorial-title">{current.title}</h3>
              <p className="tutorial-desc">{current.description}</p>
            </div>
          </div>

          <div
            className="tutorial-highlight-pill"
            style={{
              background: current.accentSoft,
              borderColor: `color-mix(in srgb, ${current.accent} 26%, transparent)`,
            }}
          >
            <Sparkles size={13} color={current.accent} style={{ flexShrink: 0 }} />
            <span>{current.highlight}</span>
          </div>
        </div>

        {/* Navigation Footer */}
        <div className="tutorial-actions">
          <div className="row" style={{ gap: 6 }}>
            {!isFirst ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleBack}
                style={{ gap: 4, padding: '10px 12px' }}
              >
                <ChevronLeft size={16} />
                Back
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                style={{ padding: '10px 12px' }}
              >
                Skip
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleNext}
            style={{
              gap: 6,
              padding: '11px 18px',
              fontSize: '0.88rem',
              flex: isLast ? 1 : undefined,
              maxWidth: isLast ? 220 : undefined,
            }}
          >
            {isLast ? (
              <>
                <ShieldCheck size={17} />
                Enable Permissions
              </>
            ) : (
              <>
                Next
                <ChevronRight size={17} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TutorialOverlay;

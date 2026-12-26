import { useCallback, useEffect, useRef, useState } from 'react';
import { RegaAvatar } from './RegaAvatar';

interface LaunchSplashProps {
  onFinish: () => void;
}

const SPARKLES = [
  { left: '16%', bottom: '18%', size: 4, delay: '0s', duration: '2.6s' },
  { left: '28%', bottom: '12%', size: 3, delay: '0.35s', duration: '2.4s' },
  { left: '42%', bottom: '20%', size: 5, delay: '0.15s', duration: '2.9s' },
  { left: '58%', bottom: '14%', size: 3, delay: '0.5s', duration: '2.5s' },
  { left: '72%', bottom: '22%', size: 4, delay: '0.25s', duration: '2.7s' },
  { left: '84%', bottom: '15%', size: 3, delay: '0.6s', duration: '2.3s' },
  { left: '22%', bottom: '32%', size: 2.5, delay: '0.45s', duration: '2.2s' },
  { left: '78%', bottom: '30%', size: 3, delay: '0.1s', duration: '2.8s' },
  { left: '50%', bottom: '10%', size: 3.5, delay: '0.7s', duration: '2.6s' },
];

export function LaunchSplash({ onFinish }: LaunchSplashProps) {
  const [exiting, setExiting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  const triggerExit = useCallback(
    (fast = false) => {
      if (finishedRef.current) return;
      setExiting(true);

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }

      if (finishTimerRef.current === null) {
        finishTimerRef.current = window.setTimeout(() => {
          if (finishedRef.current) return;
          finishedRef.current = true;
          onFinish();
        }, fast ? 260 : 380);
      }
    },
    [onFinish]
  );

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReduced ? 450 : 1520;
    exitTimerRef.current = window.setTimeout(() => {
      triggerExit(false);
    }, holdMs);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, [triggerExit]);

  return (
    <div
      className={`splash-overlay ${exiting ? 'splash-exit' : ''}`}
      role="dialog"
      aria-label="Launching Freegain"
      onClick={() => triggerExit(true)}
    >
      {/* Layered animated aurora orbs */}
      <div className="splash-aurora splash-aurora-emerald" aria-hidden="true" />
      <div className="splash-aurora splash-aurora-teal" aria-hidden="true" />
      <div className="splash-aurora splash-aurora-indigo" aria-hidden="true" />

      {/* Subtle radial vignette */}
      <div className="splash-vignette" aria-hidden="true" />

      {/* Floating ambient sparkle particles */}
      <div className="splash-particles" aria-hidden="true">
        {SPARKLES.map((p, idx) => (
          <span
            key={idx}
            className="splash-particle"
            style={{
              left: p.left,
              bottom: p.bottom,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>

      {/* Center hero lockup */}
      <div className="splash-content">
        <div className="splash-ring-stage">
          <div className="splash-halo-pulse" aria-hidden="true" />

          <svg
            className="splash-ring-svg"
            viewBox="0 0 144 144"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4ADE80" />
                <stop offset="50%" stopColor="#22C55E" />
                <stop offset="100%" stopColor="#14B8A6" />
              </linearGradient>
              <filter id="splashRingGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle background track */}
            <circle
              cx="72"
              cy="72"
              r="62"
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="3.5"
            />

            {/* Sweeping progress arc */}
            <circle
              className="splash-ring-progress"
              cx="72"
              cy="72"
              r="62"
              fill="none"
              stroke="url(#splashRingGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              filter="url(#splashRingGlow)"
              transform="rotate(-90 72 72)"
            />
          </svg>

          <div className="splash-logo-frame">
            {!imgFailed ? (
              <img
                src="/assets/regain_logo.jpg"
                alt="Freegain logo"
                className="splash-logo-img"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <RegaAvatar mood="focus" size={86} />
            )}
          </div>
        </div>

        <div className="splash-brand">
          <h1 className="splash-wordmark">Freegain</h1>
          <p className="splash-tagline">Study more. Scroll less.</p>

          <div className="splash-shimmer-track" aria-hidden="true">
            <div className="splash-shimmer-bar" />
          </div>
        </div>
      </div>

      <span className="splash-skip-hint">Tap to skip</span>
    </div>
  );
}

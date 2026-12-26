import type { RegaMood } from '../../types/regain';

interface RegaAvatarProps {
  mood?: RegaMood;
  size?: number;
  className?: string;
}

const MOOD_COLORS: Record<RegaMood, { glow: string; body: string; accent: string }> = {
  happy: { glow: 'rgba(34, 197, 94, 0.35)', body: '#10B981', accent: '#6EE7B7' },
  focus: { glow: 'rgba(20, 184, 166, 0.38)', body: '#0D9488', accent: '#5EEAD4' },
  strict: { glow: 'rgba(239, 68, 68, 0.36)', body: '#DC2626', accent: '#FCA5A5' },
  celebrate: { glow: 'rgba(245, 158, 11, 0.42)', body: '#10B981', accent: '#FCD34D' },
  guard: { glow: 'rgba(99, 102, 241, 0.36)', body: '#4F46E5', accent: '#A5B4FC' },
  sleep: { glow: 'rgba(100, 116, 139, 0.25)', body: '#334155', accent: '#94A3B8' },
};

export function RegaAvatar({ mood = 'happy', size = 56, className = '' }: RegaAvatarProps) {
  const palette = MOOD_COLORS[mood];

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        filter: `drop-shadow(0 4px 12px ${palette.glow})`,
      }}
      aria-label={`Rega mascot (${mood})`}
    >
      <svg width={size} height={size} viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id={`rega-bg-${mood}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor={palette.accent} stopOpacity="0.32" />
            <stop offset="100%" stopColor={palette.body} stopOpacity="0.95" />
          </radialGradient>
          <linearGradient id={`rega-ring-${mood}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.accent} />
            <stop offset="100%" stopColor={palette.body} />
          </linearGradient>
        </defs>

        {/* Outer halo ring */}
        <circle cx="40" cy="40" r="37" fill="#0F172A" stroke={`url(#rega-ring-${mood})`} strokeWidth="2.5" />

        {/* Cute owl/buddy ear tufts */}
        <path d="M21 25L18 14L29 20Z" fill={palette.body} stroke={palette.accent} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M59 25L62 14L51 20Z" fill={palette.body} stroke={palette.accent} strokeWidth="1.4" strokeLinejoin="round" />

        {/* Main head/body */}
        <ellipse cx="40" cy="43" rx="23" ry="22" fill={`url(#rega-bg-${mood})`} />

        {/* Belly / chest patch */}
        <ellipse cx="40" cy="54" rx="13" ry="9" fill="#F8FAFC" fillOpacity="0.16" />

        {/* Inner face visor */}
        <rect x="23" y="31" width="34" height="19" rx="9.5" fill="#0B0F14" fillOpacity="0.88" />

        {/* Eyes based on mood */}
        {mood === 'sleep' && (
          <>
            <path d="M29 41Q33 44 37 41" stroke={palette.accent} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M43 41Q47 44 51 41" stroke={palette.accent} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        )}
        {mood === 'happy' && (
          <>
            <circle cx="33" cy="40" r="3.4" fill={palette.accent} />
            <circle cx="47" cy="40" r="3.4" fill={palette.accent} />
            <circle cx="34" cy="39" r="1.2" fill="#FFFFFF" />
            <circle cx="48" cy="39" r="1.2" fill="#FFFFFF" />
          </>
        )}
        {mood === 'celebrate' && (
          <>
            <path d="M29 42L33 37L37 42" stroke={palette.accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M43 42L47 37L51 42" stroke={palette.accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        )}
        {mood === 'focus' && (
          <>
            <rect x="29" y="38.5" width="8" height="3.2" rx="1.6" fill={palette.accent} />
            <rect x="43" y="38.5" width="8" height="3.2" rx="1.6" fill={palette.accent} />
          </>
        )}
        {mood === 'strict' && (
          <>
            <path d="M29 37L37 41" stroke="#FCA5A5" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M51 37L43 41" stroke="#FCA5A5" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="33.5" cy="42" r="2.2" fill="#EF4444" />
            <circle cx="46.5" cy="42" r="2.2" fill="#EF4444" />
          </>
        )}
        {mood === 'guard' && (
          <>
            <circle cx="33" cy="40" r="3" fill={palette.accent} />
            <circle cx="47" cy="40" r="3" fill={palette.accent} />
            <path d="M40 52L46 55V60C46 63.5 40 66 40 66C40 66 34 63.5 34 60V55L40 52Z" fill="#6366F1" stroke="#E0E7FF" strokeWidth="1.4" />
          </>
        )}

        {/* Small beak/smile */}
        {mood !== 'guard' && (
          <path d="M37 46Q40 49.5 43 46" stroke={palette.accent} strokeWidth="2" strokeLinecap="round" fill="none" />
        )}

        {/* Sparkle for celebrate mood */}
        {mood === 'celebrate' && (
          <>
            <circle cx="17" cy="24" r="2.2" fill="#FCD34D" />
            <circle cx="64" cy="22" r="2.5" fill="#FCD34D" />
            <circle cx="66" cy="48" r="1.8" fill="#6EE7B7" />
          </>
        )}
      </svg>
    </div>
  );
}

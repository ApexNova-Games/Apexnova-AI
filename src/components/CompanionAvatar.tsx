import React from 'react';
import type { AIAvatarId } from '../types/apex';

interface CompanionAvatarProps {
  avatarId?: AIAvatarId;
  size?: number;
  state?: 'idle' | 'thinking' | 'speaking' | 'listening' | 'happy';
  reducedMotion?: boolean;
  className?: string;
}

const AVATAR_PALETTES: Record<
  AIAvatarId,
  { from: string; to: string; core: string; ring: string }
> = {
  'apex-core': {
    from: '#1D64E8',
    to: '#38BDF8',
    core: '#E0F2FE',
    ring: 'rgba(46, 123, 255, 0.35)',
  },
  'nova-architect': {
    from: '#0284C7',
    to: '#22D3EE',
    core: '#ECFEFF',
    ring: 'rgba(14, 165, 233, 0.38)',
  },
  'orion-mentor': {
    from: '#059669',
    to: '#34D399',
    core: '#ECFDF5',
    ring: 'rgba(16, 185, 129, 0.38)',
  },
  'lyra-muse': {
    from: '#6D28D9',
    to: '#A78BFA',
    core: '#F5F3FF',
    ring: 'rgba(139, 92, 246, 0.38)',
  },
};

/**
 * Stylized expressive AI companion avatar with subtle reactive visual cues
 * (thinking orbit, speaking resonance, warm expression) while respecting reduced motion.
 */
export const CompanionAvatar: React.FC<CompanionAvatarProps> = ({
  avatarId = 'apex-core',
  size = 32,
  state = 'idle',
  reducedMotion = false,
  className = '',
}) => {
  const palette = AVATAR_PALETTES[avatarId] ?? AVATAR_PALETTES['apex-core'];
  const uid = `av-${avatarId}-${size}`;
  const isActive = state === 'thinking' || state === 'speaking' || state === 'listening';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          <linearGradient id={uid} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
        </defs>

        {/* Outer soft aura when active */}
        {isActive && (
          <circle
            cx="24"
            cy="24"
            r="22"
            stroke={palette.ring}
            strokeWidth="2"
            strokeDasharray={state === 'thinking' ? '8 5' : undefined}
            className={!reducedMotion && state === 'thinking' ? 'origin-center animate-spin' : ''}
            style={
              !reducedMotion && state === 'thinking'
                ? { animationDuration: '5s' }
                : undefined
            }
          />
        )}

        {/* Base emblem container */}
        <rect x="4" y="4" width="40" height="40" rx="14" fill={`url(#${uid})`} />
        <rect
          x="5"
          y="5"
          width="38"
          height="38"
          rx="13"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
        />

        {/* Subtle geometric visor & attentive expressive eyes */}
        <rect
          x="11"
          y="15"
          width="26"
          height="18"
          rx="9"
          fill="rgba(6, 10, 24, 0.34)"
        />

        {/* Left & right luminous eyes — gently curved on happy, rhythmic on speaking/thinking */}
        {state === 'happy' ? (
          <>
            <path
              d="M16.5 24.5C17.5 22.4 19.8 22.4 20.8 24.5"
              stroke={palette.core}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M27.2 24.5C28.2 22.4 30.5 22.4 31.5 24.5"
              stroke={palette.core}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </>
        ) : state === 'thinking' ? (
          <>
            <circle cx="19" cy="23.5" r="2.2" fill={palette.core} />
            <circle cx="29" cy="22" r="2.5" fill={palette.core} />
          </>
        ) : (
          <>
            <ellipse
              cx="19"
              cy="24"
              rx="2.3"
              ry={state === 'speaking' ? 3.1 : 2.6}
              fill={palette.core}
            />
            <ellipse
              cx="29"
              cy="24"
              rx="2.3"
              ry={state === 'speaking' ? 3.1 : 2.6}
              fill={palette.core}
            />
          </>
        )}

        {/* Warm micro-smile arc */}
        <path
          d={
            state === 'speaking'
              ? 'M20.5 28.4C22.2 30.3 25.8 30.3 27.5 28.4'
              : 'M21 28.6C22.5 29.8 25.5 29.8 27 28.6'
          }
          stroke={palette.core}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeOpacity="0.88"
        />
      </svg>
    </div>
  );
};

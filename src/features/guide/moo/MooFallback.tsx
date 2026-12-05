import type { MooMood } from '../tour'

/**
 * Vector MOO. Used without WebGL, while the 3D scene loads, and as the
 * launcher's head portrait. Mood changes ear angle, head tilt and eye direction.
 */
const EAR: Partial<Record<MooMood, number>> = { concerned: 22, listening: -8, celebrating: -10, greeting: -6 }
const TILT: Partial<Record<MooMood, number>> = { listening: 7, thinking: -5, concerned: -4 }
const LOOK: Partial<Record<MooMood, [number, number]>> = { thinking: [2, -3], listening: [-2, 0], concerned: [0, 2] }

export function MooHeadSvg({ mood = 'idle', className }: { mood?: MooMood; className?: string }) {
  const ear = EAR[mood] ?? 0
  const tilt = TILT[mood] ?? 0
  const [lx, ly] = LOOK[mood] ?? [0, 0]
  return (
    <svg className={className} viewBox="0 0 120 112" aria-hidden="true">
      <g transform={`rotate(${tilt} 60 58)`} style={{ transition: 'transform .4s' }}>
        {/* ears */}
        <g transform={`rotate(${-ear} 26 40)`} style={{ transition: 'transform .4s' }}>
          <ellipse cx="14" cy="42" rx="16" ry="8" fill="#F6F3EC" stroke="#101C36" strokeOpacity=".12" />
          <ellipse cx="14" cy="43" rx="10" ry="4.5" fill="#EDB7B0" />
        </g>
        <g transform={`rotate(${ear} 94 40)`} style={{ transition: 'transform .4s' }}>
          <ellipse cx="106" cy="42" rx="16" ry="8" fill="#F6F3EC" stroke="#101C36" strokeOpacity=".12" />
          <ellipse cx="106" cy="43" rx="10" ry="4.5" fill="#EDB7B0" />
        </g>
        {/* horns */}
        <path d="M40 22 q-6 -12 -2 -18 q6 8 8 16z" fill="#E8DAB9" />
        <path d="M80 22 q6 -12 2 -18 q-6 8 -8 16z" fill="#E8DAB9" />
        {/* head */}
        <ellipse cx="60" cy="50" rx="34" ry="32" fill="#F6F3EC" />
        <path d="M64 22 q22 -2 28 18 q-14 4 -24 -2 q-8 -6 -4 -16z" fill="#1D2029" />
        {/* eyes */}
        <ellipse cx="46" cy="50" rx="6.5" ry="7" fill="#fff" />
        <ellipse cx="74" cy="50" rx="6.5" ry="7" fill="#fff" />
        <circle cx={46 + lx} cy={51 + ly} r="4.2" fill="#2A1E1A" />
        <circle cx={74 + lx} cy={51 + ly} r="4.2" fill="#2A1E1A" />
        <circle cx={47.5 + lx} cy={49 + ly} r="1.3" fill="#fff" />
        <circle cx={75.5 + lx} cy={49 + ly} r="1.3" fill="#fff" />
        {/* muzzle */}
        <ellipse cx="60" cy="74" rx="26" ry="17" fill="#E9A7A0" />
        <ellipse cx="51" cy="74" rx="3.6" ry="2.6" fill="#8B4F4A" />
        <ellipse cx="69" cy="74" rx="3.6" ry="2.6" fill="#8B4F4A" />
        {mood === 'celebrating' || mood === 'greeting' ? <path d="M52 83 q8 6 16 0" stroke="#8B4F4A" strokeWidth="2" fill="none" strokeLinecap="round" /> : null}
      </g>
      {/* collar + badge */}
      <path d="M30 96 q30 14 60 0" stroke="#1546D9" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="60" cy="103" r="8" fill="#F9B318" />
      <circle cx="60" cy="103" r="6.2" fill="#1546D9" />
      <path d="M56.5 103 l2.4 2.4 4.6 -4.8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function MooFallback({ mood, label }: { mood: MooMood; label: string }) {
  return (
    <div className="moo-fallback" role="img" aria-label={label}>
      <svg viewBox="0 0 220 200" aria-hidden="true" className="moo-fallback__body">
        <ellipse cx="110" cy="190" rx="70" ry="8" fill="#101C36" opacity=".12" />
        {/* legs */}
        {[78, 98, 128, 148].map((x) => (
          <g key={x}>
            <rect x={x - 7} y="132" width="14" height="50" rx="7" fill="#F6F3EC" stroke="#101C36" strokeOpacity=".1" />
            <rect x={x - 8} y="176" width="16" height="9" rx="3" fill="#3B3431" />
          </g>
        ))}
        {/* body */}
        <ellipse cx="116" cy="120" rx="62" ry="38" fill="#F6F3EC" stroke="#101C36" strokeOpacity=".08" />
        <path d="M128 86 q30 -2 40 24 q-20 8 -34 -2 q-10 -10 -6 -22z" fill="#1D2029" />
        <path d="M84 126 q-4 18 14 24 q12 -8 6 -22 q-10 -6 -20 -2z" fill="#1D2029" />
        {/* tail */}
        <path d="M176 112 q14 14 6 36" stroke="#F6F3EC" strokeWidth="5" fill="none" strokeLinecap="round" className="moo-fallback__tail" />
        <ellipse cx="182" cy="150" rx="5" ry="8" fill="#1D2029" className="moo-fallback__tail" />
      </svg>
      <MooHeadSvg mood={mood} className="moo-fallback__head" />
    </div>
  )
}

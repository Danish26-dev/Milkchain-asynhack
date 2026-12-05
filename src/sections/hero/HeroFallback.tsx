import { DecorativeQr } from '../../components/DecorativeQr'
import './HeroFallback.css'

/**
 * Static illustration of the hero product. Used while the 3D scene loads
 * and on devices without WebGL.
 */
export function HeroFallback({ note }: { note?: string }) {
  return (
    <div className="hero-fallback" role="img" aria-label="Illustration of a milk pouch with a serialized identity panel inside a blue verification ring, connected to supply-chain checkpoints">
      <svg className="hero-fallback__scene" viewBox="0 0 480 520" aria-hidden="true">
        <defs>
          <linearGradient id="hf-pouch" x1="0" x2="1">
            <stop offset="0" stopColor="#f6f5f1" />
            <stop offset="0.45" stopColor="#ffffff" />
            <stop offset="1" stopColor="#dcdad1" />
          </linearGradient>
        </defs>
        {/* supply-chain links */}
        <g stroke="#1546D9" strokeOpacity="0.35" strokeWidth="1.5" fill="none" strokeDasharray="4 6">
          <path d="M70 120 C 140 140, 160 200, 200 230" />
          <path d="M420 150 C 360 170, 330 210, 290 230" />
          <path d="M60 400 C 130 380, 160 340, 200 320" />
          <path d="M420 410 C 360 390, 330 350, 290 320" />
        </g>
        {[
          [70, 120],
          [420, 150],
          [60, 400],
          [420, 410],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="11" fill="#EDECE6" stroke="#1546D9" strokeWidth="1.5" />
            <circle cx={x} cy={y} r="4" fill="#1546D9" />
          </g>
        ))}
        {/* verification ring */}
        <ellipse cx="240" cy="290" rx="190" ry="62" fill="none" stroke="#1546D9" strokeWidth="3" />
        <ellipse cx="240" cy="290" rx="206" ry="70" fill="none" stroke="#1546D9" strokeOpacity="0.25" strokeWidth="1" />
        {/* pouch */}
        <path
          d="M160 92 L320 92 L324 120 C 348 170, 352 330, 336 418 C 330 446, 300 456, 240 456 C 180 456, 150 446, 144 418 C 128 330, 132 170, 156 120 Z"
          fill="url(#hf-pouch)"
          stroke="#cfccc0"
        />
        <rect x="160" y="84" width="160" height="16" rx="3" fill="#e6e4dc" stroke="#cfccc0" />
        <rect x="150" y="138" width="180" height="58" fill="#1546D9" />
        <text x="240" y="166" textAnchor="middle" fill="#fff" fontFamily="Bricolage Grotesque, sans-serif" fontWeight="700" fontSize="20" letterSpacing="1">
          TONED MILK
        </text>
        <text x="240" y="185" textAnchor="middle" fill="#F9B318" fontFamily="JetBrains Mono, monospace" fontSize="11">
          500 ml
        </text>
        <rect x="190" y="230" width="100" height="120" rx="6" fill="#fff" stroke="#101C36" strokeOpacity="0.15" />
        <DecorativeQr x={200} y={238} width={80} height={80} color="#101C36" />
        <text x="240" y="338" textAnchor="middle" fill="#101C36" fontFamily="JetBrains Mono, monospace" fontSize="8.5" letterSpacing="0.5">
          DEMO · NOT A REAL CODE
        </text>
        {/* scan line */}
        <rect className="hero-fallback__scan" x="140" y="230" width="200" height="2" fill="#F9B318" />
      </svg>
      {note && <p className="hero-fallback__note mono">{note}</p>}
    </div>
  )
}

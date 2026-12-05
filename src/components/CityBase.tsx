/**
 * Stylised, not-to-scale base layer inspired by Bengaluru's radial layout:
 * an outer ring road, inner ring, arterial roads and a few lakes.
 * Coordinates live in a 600 × 520 viewBox shared by every map on the page.
 */
export const CITY_VIEWBOX = '0 0 600 520'

/** Approximate positions of demo localities within the stylised map. */
export const PLACES = {
  majestic: { x: 292, y: 262, name: 'Majestic' },
  malleshwaram: { x: 262, y: 206, name: 'Malleshwaram' },
  yeshwanthpur: { x: 222, y: 168, name: 'Yeshwanthpur' },
  hebbal: { x: 318, y: 118, name: 'Hebbal' },
  indiranagar: { x: 386, y: 250, name: 'Indiranagar' },
  whitefield: { x: 520, y: 236, name: 'Whitefield' },
  jayanagar: { x: 282, y: 340, name: 'Jayanagar' },
  electronicCity: { x: 372, y: 452, name: 'Electronic City' },
  peenya: { x: 168, y: 140, name: 'Peenya' },
  kengeri: { x: 120, y: 344, name: 'Kengeri' },
  hoskote: { x: 572, y: 156, name: 'Hoskote' },
  devanahalli: { x: 360, y: 28, name: 'Devanahalli' },
} as const

export function CityBase({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const road = tone === 'dark' ? 'rgba(243,242,236,0.16)' : 'rgba(16,28,54,0.14)'
  const roadMinor = tone === 'dark' ? 'rgba(243,242,236,0.08)' : 'rgba(16,28,54,0.07)'
  const water = tone === 'dark' ? 'rgba(21,70,217,0.28)' : 'rgba(21,70,217,0.1)'
  return (
    <g aria-hidden="true">
      {/* minor grid of blocks */}
      <g stroke={roadMinor} strokeWidth="1">
        {Array.from({ length: 12 }, (_, i) => (
          <line key={`v${i}`} x1={60 + i * 44} y1="40" x2={60 + i * 44} y2="490" />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <line key={`h${i}`} x1="40" y1={50 + i * 44} x2="570" y2={50 + i * 44} />
        ))}
      </g>
      {/* lakes */}
      <g fill={water}>
        <ellipse cx="332" cy="136" rx="20" ry="11" transform="rotate(-20 332 136)" />
        <ellipse cx="420" cy="300" rx="26" ry="13" transform="rotate(25 420 300)" />
        <ellipse cx="356" cy="356" rx="16" ry="10" />
        <ellipse cx="210" cy="300" rx="14" ry="9" />
        <ellipse cx="470" cy="190" rx="13" ry="8" />
      </g>
      {/* ring roads */}
      <g fill="none" stroke={road}>
        <ellipse cx="300" cy="262" rx="190" ry="160" strokeWidth="3" />
        <ellipse cx="296" cy="262" rx="92" ry="78" strokeWidth="2" />
      </g>
      {/* arterial roads radiating from the centre */}
      <g stroke={road} strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M292 262 L222 168 L130 92" />
        <path d="M292 262 L318 118 L360 28" />
        <path d="M292 262 L386 250 L520 236 L580 230" />
        <path d="M292 262 L340 360 L372 452 L392 505" />
        <path d="M292 262 L200 330 L120 344 L48 360" />
        <path d="M292 262 L430 170 L572 156" />
        <path d="M292 262 L260 390 L240 500" />
      </g>
    </g>
  )
}

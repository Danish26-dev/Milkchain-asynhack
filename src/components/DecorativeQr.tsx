import { useMemo } from 'react'
import { decorativeQrMatrix } from '../lib/qr'

type Props = {
  size?: number
  seed?: number
  color?: string
  className?: string
  /** Position props for nesting inside another SVG */
  x?: number
  y?: number
  width?: number
  height?: number
}

/** Decorative, non-functional QR-style graphic. Hidden from assistive tech. */
export function DecorativeQr({ size = 25, seed, color = 'currentColor', className, ...pos }: Props) {
  const m = useMemo(() => decorativeQrMatrix(size, seed), [size, seed])
  const path = useMemo(() => {
    let d = ''
    m.forEach((row, r) =>
      row.forEach((on, c) => {
        if (on) d += `M${c} ${r}h1v1h-1z`
      }),
    )
    return d
  }, [m])
  return (
    <svg className={className} {...pos} viewBox={`-1 -1 ${size + 2} ${size + 2}`} aria-hidden="true" shapeRendering="crispEdges">
      <path d={path} fill={color} />
    </svg>
  )
}

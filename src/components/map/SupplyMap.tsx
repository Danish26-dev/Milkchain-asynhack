import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { env } from '../../config/env'
import './SupplyMap.css'

export type MapMarker = { id: string; lat: number; lng: number; color: string; stroke?: string; radius?: number; label: string; selected?: boolean; dim?: boolean }
export type MapLine = { id: string; from: [number, number]; to: [number, number]; color: string; dashed?: boolean; weight?: number; dim?: boolean }
export type MapZone = { id: string; lat: number; lng: number; radiusM: number; color: string; label?: string }

const BENGALURU: [number, number] = [12.97, 77.62]

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join('|')
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 13 })
    // refit only when the set of points changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

/** Animates a "milk batch" marker along a route, looping. Static with reduced motion. */
function Trail({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join('|')
  useEffect(() => {
    if (points.length < 2) return
    const line = L.polyline(points, { color: '#F9B318', weight: 4, opacity: 0.9, dashArray: '2 8', lineCap: 'round' }).addTo(map)
    const dot = L.circleMarker(points[0], { radius: 9, color: '#101C36', weight: 2.5, fillColor: '#F9B318', fillOpacity: 1, interactive: false }).addTo(map)
    dot.bindTooltip('Milk batch', { direction: 'top', offset: [0, -8] })
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dot.setLatLng(points[points.length - 1])
      return () => {
        line.remove()
        dot.remove()
      }
    }
    const legMs = 1400
    const pauseMs = 1200
    const total = (points.length - 1) * legMs + pauseMs
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      // rAF timestamps can precede the performance.now() captured at start
      const t = Math.max(0, now - start) % total
      const leg = Math.min(points.length - 2, Math.floor(t / legMs))
      const f = t >= (points.length - 1) * legMs ? 1 : (t - leg * legMs) / legMs
      const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2
      const [a, b] = [points[leg], points[leg + 1]]
      dot.setLatLng([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e])
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      line.remove()
      dot.remove()
    }
    // re-run only when the route changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

type Props = {
  markers: MapMarker[]
  lines?: MapLine[]
  zones?: MapZone[]
  onSelect?: (id: string) => void
  height?: number | string
  label: string
  fit?: boolean
  trail?: [number, number][]
}

export function SupplyMap({ markers, lines = [], zones = [], onSelect, height = 520, label, fit = true, trail }: Props) {
  return (
    <div className="smap" style={{ height }} role="region" aria-label={label}>
      <MapContainer center={BENGALURU} zoom={10} scrollWheelZoom={false} className="smap__map" attributionControl>
        <TileLayer url={env.mapTileUrl} attribution={env.mapTileAttribution} />
        {zones.map((z) => (
          <Circle key={z.id} center={[z.lat, z.lng]} radius={z.radiusM} pathOptions={{ color: z.color, weight: 1.5, dashArray: '4 6', fillOpacity: 0.12 }}>
            {z.label && <Tooltip sticky>{z.label}</Tooltip>}
          </Circle>
        ))}
        {lines.map((l) => (
          <Polyline key={l.id} positions={[l.from, l.to]} pathOptions={{ color: l.color, weight: l.weight ?? 2, opacity: l.dim ? 0.15 : 0.75, dashArray: l.dashed ? '6 6' : undefined }} />
        ))}
        {markers.map((m) => (
          <CircleMarker
            key={m.id}
            center={[m.lat, m.lng]}
            radius={(m.radius ?? 7) + (m.selected ? 3 : 0)}
            pathOptions={{ color: m.selected ? '#101C36' : (m.stroke ?? '#FFFFFF'), weight: m.selected ? 3 : 1.5, fillColor: m.color, fillOpacity: m.dim ? 0.2 : 0.95, opacity: m.dim ? 0.3 : 1 }}
            eventHandlers={onSelect ? { click: () => onSelect(m.id) } : undefined}
            bubblingMouseEvents={false}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {m.label}
            </Tooltip>
          </CircleMarker>
        ))}
        {trail && <Trail points={trail} />}
        {fit && <FitBounds points={markers.filter((m) => !m.dim).map((m) => [m.lat, m.lng])} />}
      </MapContainer>
      <span className="smap__sim">Simulated locations</span>
    </div>
  )
}

export const ROLE_COLOR: Record<string, string> = {
  farmer: '#6B8F3A',
  collection_centre: '#FFFFFF',
  processor: '#1546D9',
  distributor: '#101C36',
  retailer: '#F9B318',
  consumer: '#8A94AB',
  food_safety_officer: '#C2341B',
  administrator: '#C2341B',
}

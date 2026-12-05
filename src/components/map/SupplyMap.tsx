import 'leaflet/dist/leaflet.css'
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

type Props = {
  markers: MapMarker[]
  lines?: MapLine[]
  zones?: MapZone[]
  onSelect?: (id: string) => void
  height?: number | string
  label: string
  fit?: boolean
}

export function SupplyMap({ markers, lines = [], zones = [], onSelect, height = 520, label, fit = true }: Props) {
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

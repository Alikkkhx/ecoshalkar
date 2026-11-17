import { ArrowDownRight, Focus, MapPin, Minus, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { depot, fmt, type Base, type Trip } from './model'

export default function RouteMap({ bases, trip, compact = false, selectedBaseIds = [] }: {
  bases: Base[]
  trip?: Trip
  compact?: boolean
  selectedBaseIds?: string[]
}) {
  const id = useId()
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState('')
  const points = [depot, ...(trip?.stops ?? []), depot]
  const line = points.map((p) => `${p.x},${p.y}`).join(' ')
  const selectedBase = bases.find((b) => b.id === selected)
  const selection = selected === depot.id ? depot : selectedBase
  const width = 720 / zoom
  const height = 410 / zoom
  return <div className={`map ${compact ? 'map-compact' : ''}`}>
    <svg viewBox={`${(720-width)/2} ${(410-height)/2} ${width} ${height}`} preserveAspectRatio="xMidYMid slice"
      role={compact ? 'img' : undefined} aria-label="Условная схема точек сбора и маршрута">
      <defs>
        <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="currentColor" strokeOpacity=".08"/>
        </pattern>
      </defs>
      <rect width="720" height="410" className="map-land"/>
      <path className="map-forest" d="M0 0h720v72l-113 40-79-29-143 29-78-46-133 53L0 75ZM0 283l122 20 76 80 151-10 98-46 130 34 143-78v127H0Z"/>
      <rect width="720" height="410" fill={`url(#${id})`}/>
      <g className="map-contours">
        {[0, 1, 2, 3, 4].map((n) => <path key={n} transform={`translate(0 ${n*12})`} d="M-80 100C6 20 65 44 127 53s106-53 187-31 77 81 174 60 151-37 197-18 92 17 121-4"/>)}
        {[0, 1, 2, 3].map((n) => <path key={n} transform={`translate(0 ${n*13})`} d="M-30 316c112-9 165 57 240 63s160-35 219-23 110 20 161-11 103-43 154-28"/>)}
      </g>
      <path className="lake-outline" d="M132 172c28-17 54 6 64 31s-2 43 17 62c-21 21-39 5-52-6-24-18-53 0-57-29s8-44 28-58Z"/>
      <path className="lake" d="M132 172c28-17 54 6 64 31s-2 43 17 62c-21 21-39 5-52-6-24-18-53 0-57-29s8-44 28-58Z"/>
      <path className="lake" d="M359 269c17-16 42-7 60 8s-3 44-30 45-50-24-30-53Z"/>
      <path className="map-road" d="M-10 260 98 244 140 151 238 193 236 285 315 237 317 154 440 166 532 140 617 154 751 108M179 327 236 285 306 344 447 356 553 289 617 154"/>
      <text x="125" y="220" className="map-label">Имантау</text>
      <text x="362" y="296" className="map-label">Шалкар</text>
      <text x="462" y="120" className="map-label map-region">Айыртауский район</text>
      {trip && <g>
        <polyline className="route-shadow" points={line}/>
        <polyline className="route-line" points={line}/>
      </g>}
      {(compact && trip ? bases.filter((b) => trip.stops.some((s) => s.id === b.id)) : bases).map((base) => {
        const index = trip?.stops.findIndex((s) => s.id === base.id) ?? -1
        const marked = index >= 0 || selectedBaseIds.includes(base.id)
        return <g key={base.id} transform={`translate(${base.x} ${base.y})`}
          className={compact ? undefined : 'map-point'} role={compact ? undefined : 'button'} tabIndex={compact ? undefined : 0}
          aria-label={index >= 0 ? `${index + 1}. ${base.name}` : base.name} onClick={compact ? undefined : () => setSelected(base.id)}
          onKeyDown={(e) => { if (!compact && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelected(base.id) } }}>
          <title>{base.name}</title>
          {!compact && <circle className="map-hit" r="19"/>}
          <circle className={marked ? 'map-marker picked' : 'map-marker'} r={marked ? 11 : 6}/>
          {index >= 0 && <text textAnchor="middle" y="4" className="pin-label">{index + 1}</text>}
        </g>
      })}
      <g transform={`translate(${depot.x} ${depot.y})`}
        className={compact ? undefined : 'map-point'} role={compact ? undefined : 'button'}
        tabIndex={compact ? undefined : 0} aria-label={depot.name}
        onClick={compact ? undefined : () => setSelected(depot.id)}
        onKeyDown={(e) => { if (!compact && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelected(depot.id) } }}>
        <title>{depot.name}</title>
        {!compact && <circle className="map-hit" r="22"/>}
        <rect x="-12" y="-12" width="24" height="24" rx="5" className="depot-marker"/>
        <path d="M-5 1h10v5H-5zM-7 0l7-6 7 6" fill="none" stroke="white" strokeWidth="1.4" strokeLinejoin="round"/>
      </g>
    </svg>
    {!compact && <>
      <div className="map-tools">
        <button type="button" aria-label="Приблизить" onClick={() => setZoom(Math.min(1.8, zoom + .2))}><Plus/></button>
        <button type="button" aria-label="Отдалить" onClick={() => setZoom(Math.max(1, zoom - .2))}><Minus/></button>
        <button type="button" aria-label="Сбросить масштаб" onClick={() => setZoom(1)}><Focus/></button>
      </div>
      {selection && <button className="map-popup" onClick={() => setSelected('')} aria-label={`Закрыть сведения о точке ${selection.name}`}>
        <MapPin size={16}/> <span><strong>{selection.name}</strong>{selectedBase && <small>{selectedBase.area} · демо</small>}</span>
      </button>}
    </>}
    <span className="map-credit">Условная схема · без навигации</span>
  </div>
}

export function RouteEffect({ percent, km }: { percent: number; km: number }) {
  return <div className="route-effect">
    <div className="effect-icon"><ArrowDownRight size={20}/></div>
    <p>Потенциал сокращения пробега</p>
    <strong>{percent > 0 ? '−' : ''}{fmt(percent)}<span>%</span></strong>
    <small>Расчёт по {km} км отдельных рейсов</small>
  </div>
}

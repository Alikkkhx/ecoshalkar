import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { lakeLandmarks } from './diagram'
import 'leaflet/dist/leaflet.css'

export default function RegionMap({ onUnavailable }: { onUnavailable: () => void }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const map = L.map(container.current!, { scrollWheelZoom: false })
    const points = lakeLandmarks.map(({ latitude, longitude }) => L.latLng(latitude, longitude))
    map.fitBounds(L.latLngBounds(points), { padding: [48, 46], maxZoom: 12 })
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    })
    const timer = window.setTimeout(onUnavailable, 8000)
    tiles.on('tileerror', onUnavailable)
    tiles.once('tileload', () => window.clearTimeout(timer))
    tiles.addTo(map)
    for (const [i, point] of points.entries()) {
      L.circleMarker(point, { radius: 5, color: '#1d634d', fillColor: '#fff', fillOpacity: 1, weight: 2 })
        .bindTooltip(lakeLandmarks[i].name, { direction: 'right', permanent: true, offset: [8, 0] })
        .addTo(map)
    }
    return () => {
      window.clearTimeout(timer)
      tiles.off('tileerror', onUnavailable)
      map.remove()
    }
  }, [onUnavailable])

  return <div className="region-wrap">
    <div className="map region-map" ref={container} aria-label="Карта Имантау-Шалкарской курортной зоны"/>
    <span className="map-credit">Карта района · участки деморейса показаны на схеме</span>
  </div>
}

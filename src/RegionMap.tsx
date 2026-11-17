import L from 'leaflet'
import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'

export default function RegionMap({ onUnavailable }: { onUnavailable: () => void }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const map = L.map(container.current!, { scrollWheelZoom: false }).setView([53.046, 68.325], 11)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    })
    const timer = window.setTimeout(onUnavailable, 8000)
    tiles.on('tileerror', onUnavailable)
    tiles.once('tileload', () => window.clearTimeout(timer))
    tiles.addTo(map)
    return () => {
      window.clearTimeout(timer)
      tiles.off('tileerror', onUnavailable)
      map.remove()
    }
  }, [onUnavailable])

  return <div className="region-wrap">
    <div className="map region-map" ref={container} aria-label="Карта Имантау-Шалкарской курортной зоны"/>
    <span className="map-credit">Карта района · условный маршрут показан на схеме</span>
  </div>
}

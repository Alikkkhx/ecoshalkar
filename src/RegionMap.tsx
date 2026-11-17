import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'

export default function RegionMap() {
  const container = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const map = L.map(container.current!, { scrollWheelZoom: false }).setView([53.046, 68.325], 11)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    })
    tiles.on('tileerror', () => setUnavailable(true))
    tiles.on('tileload', () => setUnavailable(false))
    tiles.addTo(map)
    return () => { map.remove() }
  }, [])

  return <div className="region-wrap">
    <div className="map region-map" ref={container} aria-label="Карта Имантау-Шалкарской курортной зоны"/>
    <span className="map-credit">{unavailable ? 'Подложка недоступна · откройте схему' : 'Карта района · условный маршрут показан на схеме'}</span>
  </div>
}

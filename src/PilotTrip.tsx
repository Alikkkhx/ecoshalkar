import { ArrowDown, CalendarCheck } from 'lucide-react'
import { depot, fmt, money, prettyDate, type Trip, type Vehicle } from './model'
import { tripShares } from './pilot'
import type { PilotTimingDraft } from './pilot-timing'
import PilotTimingEditor from './PilotTiming'
import RouteMap from './RouteMap'

export function PilotResultJump({ target, visible }: { target: string; visible: boolean }) {
  return <span className="pilot-result-hint" aria-live="polite">{visible && <button className="button pilot-result-jump" type="button"
    aria-controls={target} onClick={() => {
      const result = document.getElementById(target)
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      result?.focus({ preventScroll: true })
      result?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' })
    }}>
    <ArrowDown size={16} aria-hidden="true"/> Пролистай вниз к рейсу
  </button>}</span>
}

export function PilotTripDetails({ trip, vehicle }: { trip: Trip; vehicle: Vehicle }) {
  const shares = tripShares(trip, vehicle.rate)
  return <div className="pilot-route-grid">
    <RouteMap bases={[]} trip={trip} compact/>
    <div>
      <h3>{fmt(trip.km)} км · {money(shares.reduce((sum, share) => sum + share.amount, 0))}</h3>
      <p className="muted">Порядок остановок и доли затрат</p>
      <ol className="stop-list">
        <li className="endpoint">{depot.name} · старт</li>
        {shares.map(({ stop, amount }, i) => <li key={stop.id}>
          <i>{i + 1}</i><strong>{stop.name}</strong><small>{fmt(stop.volume)} м³ · {money(amount)}</small>
        </li>)}
        <li className="endpoint">{depot.name} · возврат</li>
      </ol>
    </div>
  </div>
}

export const pilotTripSummary = (trip: Trip, vehicle: Vehicle) =>
  `${prettyDate(trip.date)} · ${trip.window} · ${vehicle.name} · ${fmt(trip.volume)} из ${fmt(vehicle.capacity)} м³`

export default function PilotTrip({ trip, vehicle, count, index, completed, available, busy, timing, onTimingChange, onSelect, onApprove }: {
  trip: Trip; vehicle: Vehicle; count: number; index: number
  completed: boolean; available: boolean; busy: boolean
  timing: PilotTimingDraft; onTimingChange: (draft: PilotTimingDraft) => void
  onSelect: (index: number) => void; onApprove: () => void
}) {
  return <section id="pilot-calculated-trip" className="panel pilot-planner pilot-result" tabIndex={-1} aria-labelledby="pilot-trip-heading">
    <div className="panel-heading">
      <div><h2 id="pilot-trip-heading">Предложенный рейс</h2>
        <p>{pilotTripSummary(trip, vehicle)}</p>
      </div>
    </div>
    <div className="pilot-route-content">
      {count > 1 && <>
        <div className="segmented" aria-label="Предложенные рейсы">
          {Array.from({ length: count }, (_, i) => <button key={i} disabled={busy} aria-pressed={index === i} onClick={() => onSelect(i)}>Рейс {i + 1}</button>)}
        </div>
        <p className="muted">Проверьте, можно ли выполнить все рейсы в запрошенных интервалах.</p>
      </>}
      <PilotTripDetails trip={trip} vehicle={vehicle}/>
      <PilotTimingEditor trip={trip} draft={timing} onChange={onTimingChange} disabled={busy || completed || !available}/>
      <p className="muted">Пробег и тариф условные. Перед выездом перевозчик проверяет маршрут и время на дорогу и погрузку.</p>
      {completed ? <p className="pilot-notice">Рейс передан перевозчику</p> : available ?
        <button className="button primary" disabled={busy} onClick={onApprove}><CalendarCheck size={16}/> Согласовать рейс</button> :
        <p className="warning">Состав изменился. Пересчитайте маршрут по доступным заявкам.</p>}
    </div>
  </section>
}

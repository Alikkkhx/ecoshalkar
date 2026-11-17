import { CalendarCheck } from 'lucide-react'
import { depot, fmt, money, prettyDate, type Base, type Trip, type Vehicle } from './model'
import { tripShares } from './pilot'
import RouteMap from './RouteMap'

export default function PilotTrip({ trip, vehicle, bases, count, index, completed, available, busy, onSelect, onApprove }: {
  trip: Trip; vehicle: Vehicle; bases: Base[]; count: number; index: number
  completed: boolean; available: boolean; busy: boolean
  onSelect: (index: number) => void; onApprove: () => void
}) {
  const shares = tripShares(trip, vehicle.rate)
  return <section className="panel pilot-planner" aria-labelledby="pilot-trip-heading">
    <div className="panel-heading">
      <div><h2 id="pilot-trip-heading">Предложенный рейс</h2>
        <p>{prettyDate(trip.date)} · {trip.window} · {vehicle.name} · {fmt(trip.volume)} из {fmt(vehicle.capacity)} м³</p>
      </div>
    </div>
    <div className="pilot-route-content">
      {count > 1 && <>
        <div className="segmented" aria-label="Предложенные рейсы">
          {Array.from({ length: count }, (_, i) => <button key={i} disabled={busy} aria-pressed={index === i} onClick={() => onSelect(i)}>Рейс {i + 1}</button>)}
        </div>
        <p className="muted">Проверьте, можно ли выполнить все рейсы в запрошенных интервалах.</p>
      </>}
      <div className="pilot-route-grid">
        <RouteMap bases={bases} trip={trip} compact/>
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
      <p className="muted">Пробег и тариф условные. Перед выездом перевозчик проверяет маршрут и время на дорогу и погрузку.</p>
      {completed ? <p className="pilot-notice">Рейс согласован</p> : available ?
        <button className="button primary" disabled={busy} onClick={onApprove}><CalendarCheck size={16}/> Согласовать рейс</button> :
        <p className="warning">Состав изменился. Пересчитайте маршрут по доступным заявкам.</p>}
    </div>
  </section>
}

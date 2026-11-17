import type { Trip } from './model'
import { estimatePilotTiming, pilotClock, pilotMaxDuration, pilotTimingFromDraft, type PilotTiming, type PilotTimingDraft } from './pilot-timing'

type Arrival = ReturnType<typeof estimatePilotTiming>[number]

function TimingStatus({ forecast }: { forecast?: Arrival[] }) {
  if (!forecast) return <div className="pilot-timing-summary">
    <p><strong>Выполнимость по времени не рассчитана</strong></p>
    <p className="muted">Время прибытия не рассчитано. Заполните время выезда, дорогу и погрузку на каждой остановке.</p>
  </div>
  const late = forecast.some((stop) => stop.lateBy > 0)
  return <p className={late ? 'warning' : 'pilot-notice'} aria-live="polite">
    {late ? 'Есть остановки, где погрузка заканчивается после согласованного окна.' : 'По введённым данным все погрузки укладываются в согласованное окно.'}
  </p>
}

function ArrivalDetails({ stop }: { stop: Arrival }) {
  return <>
    <span>Прибытие {pilotClock(stop.arrival)} · погрузка до {pilotClock(stop.finish)}</span>
    {stop.loadingStarts > stop.arrival && <small>Начало погрузки в {pilotClock(stop.loadingStarts)} после ожидания окна.</small>}
    {stop.lateBy > 0 && <small>Позже конца окна на {stop.lateBy} мин.</small>}
  </>
}

export function PilotTimingForecast({ trip, timing }: { trip: Trip; timing: PilotTiming }) {
  const forecast = estimatePilotTiming(trip, timing)
  return <div className="pilot-timing-summary">
    <TimingStatus forecast={forecast}/>
    <ol className="pilot-arrivals">
      {forecast.map((stop, i) => <li key={stop.id} className={stop.lateBy > 0 ? 'pilot-arrival-late' : undefined}>
        <b>{i + 1}. {trip.stops[i].name}</b>
        <ArrivalDetails stop={stop}/>
      </li>)}
    </ol>
  </div>
}

export default function PilotTimingEditor({ trip, draft, disabled, onChange }: {
  trip: Trip; draft: PilotTimingDraft; disabled: boolean; onChange: (value: PilotTimingDraft) => void
}) {
  const timing = pilotTimingFromDraft(trip, draft)
  const forecast = timing ? estimatePilotTiming(trip, timing) : undefined
  return <section className="pilot-timing" aria-labelledby="pilot-timing-heading">
    <h3 id="pilot-timing-heading">Проверка временного окна</h3>
    <p className="muted">Окно вывоза {trip.window}, время Казахстана. Для каждой базы укажите дорогу от предыдущей точки, для первой — от пункта выезда.</p>
    <div className="form-grid pilot-timing-departure">
      <label>Время выезда<input type="time" value={draft.departure} disabled={disabled}
        onChange={(event) => onChange({ ...draft, departure: event.target.value })}/></label>
    </div>
    <TimingStatus forecast={forecast}/>
    {trip.stops.map((stop, i) => {
      const value = draft.stops[stop.id] ?? { travel: '', load: '' }
      const arrival = forecast?.[i]
      return <fieldset key={stop.id} className="form-grid pilot-timing-leg">
        <legend>{i + 1}. {stop.name}</legend>
        <label>Дорога, мин<input type="number" step="1" min="0" max={pilotMaxDuration} inputMode="numeric"
          aria-label={`Дорога до ${stop.name}, мин`} value={value.travel} disabled={disabled}
          onChange={(event) => onChange({ ...draft, stops: { ...draft.stops, [stop.id]: { ...value, travel: event.target.value } } })}/></label>
        <label>Погрузка, мин<input type="number" step="1" min="0" max={pilotMaxDuration} inputMode="numeric"
          aria-label={`Погрузка в ${stop.name}, мин`} value={value.load} disabled={disabled}
          onChange={(event) => onChange({ ...draft, stops: { ...draft.stops, [stop.id]: { ...value, load: event.target.value } } })}/></label>
        {arrival && <div className={`pilot-arrival-details span-2${arrival.lateBy > 0 ? ' pilot-arrival-late' : ''}`}>
          <ArrivalDetails stop={arrival}/>
        </div>}
      </fieldset>
    })}
  </section>
}

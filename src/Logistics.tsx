import { ArrowLeft, ArrowRight, Check, ChevronRight, Focus, MapPinned, Play, Route, Save } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { depot, fmt, juryIds, money, prettyDate, type DemoData, type Run, type Vehicle } from './model'
import { optimize } from './optimizer'
import { tripShares } from './pilot'
import RouteMap from './RouteMap'
import { Comparison, Empty, PageHeading, ResourceBoundary } from './ui'

const RegionMap = lazy(() => import('./RegionMap'))
type Result = ReturnType<typeof optimize>

export default function Logistics({ data, jury, leaveJury, saveRuns }: {
  data: DemoData; jury: boolean; leaveJury: () => void
  saveRuns: (runs: Run[]) => void
}) {
  const requests = data.requests.filter((r) => r.status === 'Новая')
  const [selected, setSelected] = useState<string[]>(jury ? juryIds : [])
  const [vehicleId, setVehicleId] = useState(data.vehicles[0]?.id ?? '')
  const vehicle = data.vehicles.find((v) => v.id === vehicleId) ?? data.vehicles[0]
  const [capacity, setCapacity] = useState(String(vehicle?.capacity ?? 0))
  const [result, setResult] = useState<Result>()
  const [tripIndex, setTripIndex] = useState(0)
  const [error, setError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [showRegion, setShowRegion] = useState(false)
  const [mapNotice, setMapNotice] = useState('')
  const [presentation, setPresentation] = useState(false)
  const baseNames = useMemo(() => new Map(data.bases.map((b) => [b.id, b.name])), [data.bases])
  const picks = requests.filter((r) => selected.includes(r.id))
  const total = picks.reduce((sum, r) => sum + r.volume, 0)
  const trip = result?.trips[tripIndex]
  const mapUnavailable = useCallback(() => {
    setShowRegion(false)
    setMapNotice('Карта района недоступна. Показана схема маршрута.')
  }, [])

  useEffect(() => {
    if (!showRegion) return
    window.addEventListener('offline', mapUnavailable)
    return () => window.removeEventListener('offline', mapUnavailable)
  }, [showRegion, mapUnavailable])

  useEffect(() => {
    if (!jury || !result) return
    const onPhone = window.matchMedia('(max-width: 620px)').matches
    document.getElementById(onPhone ? 'route-result' : 'scenario-result')
      ?.scrollIntoView({ block: onPhone ? 'start' : 'nearest' })
  }, [jury, result])

  function clearResult() {
    setResult(undefined); setError(''); setTripIndex(0)
  }

  function toggleMap() {
    if (!showRegion && !navigator.onLine) {
      mapUnavailable()
      return
    }
    setMapNotice('')
    setShowRegion(!showRegion)
  }

  function selectVehicle(v: Vehicle) {
    setVehicleId(v.id); setCapacity(String(v.capacity)); clearResult()
  }

  function calculate() {
    const room = Number(capacity)
    if (!picks.length || !vehicle) return
    if (!Number.isFinite(room) || room < .1 || room > vehicle.capacity || Math.abs(room * 10 - Math.round(room * 10)) > 1e-8) {
      setError(`Укажите вместимость от 0,1 до ${fmt(vehicle.capacity)} м³ с точностью до десятых.`)
      return
    }
    setError('')
    setMapNotice('')
    setProcessing(true)
    window.setTimeout(() => {
      try {
        setResult(optimize(picks, data.bases, room, vehicle.rate))
        setTripIndex(0)
        setShowRegion(false)
      } catch (cause) {
        setResult(undefined)
        setError(cause instanceof Error ? cause.message : 'Не удалось рассчитать маршрут.')
      } finally {
        setProcessing(false)
      }
    }, 0)
  }

  function persist() {
    if (!result || !vehicle) return
    saveRuns(result.trips.map((trip): Run => ({
      ...trip, id: crypto.randomUUID(), vehicleId: vehicle.id, vehicleName: vehicle.name,
      capacity: Number(capacity), rate: vehicle.rate, status: 'Запланирована',
    })))
    setSelected([])
    clearResult()
  }

  const juryDescription = vehicle
    ? `${vehicle.name} · вместимость ${fmt(vehicle.capacity)} м³`
    : 'Выберите автомобиль для расчёта'

  return <div className={[jury ? 'jury-layout' : '', presentation ? 'presentation' : ''].join(' ')}>
    <PageHeading title={jury ? 'Демо для жюри' : 'Логистика'} description={jury ? juryDescription : 'Соберите рейсы из заявок с одинаковой датой и интервалом'}>
      {jury && <>
        <button className="button secondary" onClick={() => setPresentation(!presentation)}><Focus size={17}/> {presentation ? 'Обычный вид' : 'Режим показа'}</button>
        <button className="button secondary" onClick={leaveJury}><ArrowLeft size={17}/> К обзору</button>
      </>}
    </PageHeading>
    {jury && <div className="jury-steps" aria-label="Этапы демонстрации">
      <span className="step-done"><i>{result ? <Check size={14}/> : '1'}</i> Пять заявок</span><ChevronRight size={14}/>
      <span className={result ? 'step-done' : ''}><i>{result ? <Check size={14}/> : '2'}</i> Маршрут</span><ChevronRight size={14}/>
      <span className={result ? 'step-done' : ''}><i>3</i> Сравнение</span>
    </div>}
    <div className="logistics-grid">
      <div className="route-column" id="route-result">
      <section className="panel logistics-map">
        <div className="panel-heading"><div><h2>{showRegion ? 'Карта района' : 'Схема маршрута'}</h2><p>{showRegion ? 'Расположение озёр Имантау и Шалкар' : 'Условная дорожная сеть и порядок остановок'}</p></div>
          <button className="button secondary compact-button" onClick={toggleMap}><MapPinned size={16}/>{showRegion ? 'К схеме рейса' : 'Карта района'}</button>
        </div>
        {showRegion ? <ResourceBoundary onFailure={mapUnavailable} fallback={null}>
          <Suspense fallback={<div className="map map-loading" role="status">Загружаем карту района…</div>}>
            <RegionMap onUnavailable={mapUnavailable}/>
          </Suspense>
        </ResourceBoundary> : <RouteMap bases={data.bases} trip={trip} selectedBaseIds={picks.map((r) => r.baseId)}/>}
        {mapNotice && <p className="warning map-notice" role="status">{mapNotice}</p>}
        {result && <div className="map-trip-info">
          {result.trips.length > 1 && <div className="segmented" aria-label="Рейс на схеме">
            {result.trips.map((_, i) => <button key={i} aria-pressed={tripIndex === i} onClick={() => setTripIndex(i)}>Рейс {i + 1}</button>)}
          </div>}
          {trip && <>
            <span className="route-summary"><Route size={17}/> {prettyDate(trip.date)} · {trip.window} · {fmt(trip.volume)} из {fmt(Number(capacity))} м³</span>
            <details className="stop-details" open={!jury}>
            <summary>Порядок остановок · {trip.km} км</summary>
            <ol className="stop-list">
              <li className="endpoint">{depot.name} <small>Старт</small></li>
              {trip.stops.map((s, i) => <li key={s.id}><i>{i + 1}</i><strong>{s.name}</strong><small>{s.fromPrevious} км · {fmt(s.volume)} м³</small></li>)}
              <li className="endpoint">{depot.name} <small>{trip.returnKm} км · возврат</small></li>
            </ol>
            </details>
          </>}
        </div>}
      </section>
      {result && <div className="results"><div id="scenario-result" role="status"><Comparison result={result} volume={total}/></div>
        {trip && vehicle && <details className="panel cost-details">
          <summary>Загрузка и доли затрат · рейс {tripIndex + 1}</summary>
          <p className="muted">Загрузка {fmt(trip.volume / Number(capacity) * 100)}%. Расчётная стоимость делится пропорционально объёму. Итоговую цену стороны согласуют до выезда.</p>
          <dl className="detail-list">
            {tripShares(trip, vehicle.rate).map(({ stop, amount }) =>
              <div key={stop.id}><dt>{stop.name} · {fmt(stop.volume)} м³</dt><dd>{money(amount)}</dd></div>,
            )}
          </dl>
          <p className="muted">Интервал группирует заявки. Дорожное время, погрузку и занятость машины проверяет перевозчик.</p>
        </details>}
        {jury && <button className="button secondary" onClick={leaveJury}>Завершить демонстрацию <ArrowRight size={17}/></button>}
      </div>}
      </div>
      <section className="panel logistics-controls">
        <div className="panel-heading"><div><h2>Оптимизировать рейсы</h2><p>Демонстрационные данные · отметьте заявки</p></div></div>
        {!vehicle ? <Empty>Добавьте автомобиль в кабинете перевозчика</Empty> : requests.length ? <>
          <div className="selection-head"><span>Выбрано {picks.length} · {fmt(total)} м³</span>
            <button className="text-link" disabled={processing} onClick={() => { setSelected(picks.length === requests.length ? [] : requests.map((r) => r.id)); clearResult() }}>{picks.length === requests.length ? 'Снять все' : 'Выбрать все'}</button>
          </div>
          <div className="pick-list">
            {requests.map((r) => <label className="pick" key={r.id}>
              <input type="checkbox" disabled={processing} checked={selected.includes(r.id)} onChange={(e) => { setSelected(e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id)); clearResult() }}/>
              <span><strong>{baseNames.get(r.baseId)}</strong><small>ЭШ-{r.code} · {prettyDate(r.date)} · {r.window}</small></span><b>{fmt(r.volume)} м³</b>
            </label>)}
          </div>
          <div className="vehicle-fields">
            <label>Автомобиль<select aria-label="Автомобиль" disabled={processing} value={vehicle?.id ?? ''} onChange={(e) => { const next = data.vehicles.find((v) => v.id === e.target.value); if (next) selectVehicle(next) }}>
              {data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} · {fmt(v.capacity)} м³</option>)}
            </select></label>
            <label>Доступная вместимость, м³<input disabled={processing} type="number" min=".1" step=".1" max={vehicle?.capacity} value={capacity} onChange={(e) => { setCapacity(e.target.value); clearResult() }}/></label>
            <small className="muted">Условный тариф · {vehicle?.rate ?? 0} ₸/км</small>
          </div>
          {error && <p className="warning" role="alert">{error}</p>}
          <button className="button primary full" onClick={calculate} disabled={!picks.length || processing}><Play size={16}/> {processing ? 'Рассчитываем…' : 'Рассчитать маршрут'}</button>
          {result && !jury && <>
            <button className="button secondary full" onClick={persist}><Save size={16}/> Сохранить рейсы</button>
            <p className="schedule-note">Дата и интервал определяют совместимость заявок. Возможность выполнить все рейсы в интервале нужно проверить отдельно.</p>
          </>}
        </> : <Empty>Новых заявок для планирования нет</Empty>}
      </section>
    </div>
  </div>
}

import { ArrowLeft, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { fmt, prettyDate } from './model'
import PilotAccess from './PilotAccess'
import { PilotTimingForecast } from './PilotTiming'
import { PilotResultJump, PilotTripDetails, pilotTripSummary } from './PilotTrip'
import { pilotApi, pilotProblem } from './pilot-api'
import { pilotPickupDate, pilotPickupWindow, type PilotRequest, type PilotRun, type PilotRunFact } from './pilot-request'
import { Link } from './routes'
import { Dialog, Empty, PageHeading, Status } from './ui'

function PlanFact({ run }: { run: PilotRun }) {
  const actualKm = run.actualKm ?? null
  const actualVolume = run.actualVolume ?? null
  const ratio = actualKm !== null && actualVolume !== null && actualVolume > 0 ? actualKm / actualVolume : null
  return <section className="pilot-fact" aria-labelledby="pilot-fact-heading">
    <h3 id="pilot-fact-heading">План / факт</h3>
    <table>
      <thead><tr><th scope="col">Показатель</th><th scope="col">План</th><th scope="col">Факт</th></tr></thead>
      <tbody>
        <tr><th scope="row">Пробег, км</th><td>{fmt(run.trip.km)}</td><td>{actualKm === null ? 'Нет данных' : fmt(actualKm)}</td></tr>
        <tr><th scope="row">Объём, м³</th><td>{fmt(run.trip.volume)}</td><td>{actualVolume === null ? 'Нет данных' : fmt(actualVolume)}</td></tr>
        <tr><th scope="row">Пробег, км на 1 м³</th><td>{fmt(run.trip.km / run.trip.volume)}</td>
          <td>{ratio !== null && Number.isFinite(ratio) ? fmt(ratio) : 'Нет данных'}</td></tr>
      </tbody>
    </table>
  </section>
}

export default function PilotCarrier({ pilotKey: key, setPilotKey: setKey }: {
  pilotKey: string; setPilotKey: (key: string) => void
}) {
  const loadedKey = useRef('')
  const journalHeading = useRef<HTMLHeadingElement>(null)
  const [runs, setRuns] = useState<PilotRun[]>([])
  const [unassigned, setUnassigned] = useState<PilotRequest[]>([])
  const [selected, setSelected] = useState('')
  const [opened, setOpened] = useState('')
  const [deleting, setDeleting] = useState<PilotRun>()
  const [completing, setCompleting] = useState<PilotRun>()
  const [busy, setBusy] = useState(Boolean(key))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const current = runs.find((run) => run.id === selected)

  const load = useCallback(async (credential: string, signal?: AbortSignal) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await pilotApi<{ runs: PilotRun[]; unassigned: PilotRequest[] }>(credential, undefined, signal, 'runs')
      if (signal?.aborted) return
      loadedKey.current = credential
      if (!key) setKey(credential)
      setRuns(data.runs)
      setUnassigned(data.unassigned)
      setSelected((id) => data.runs.some((run) => run.id === id) ? id : data.runs[0]?.id ?? '')
    } catch (cause) {
      if (!signal?.aborted) setError(pilotProblem(cause))
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }, [key, setKey])

  useEffect(() => {
    if (!key || loadedKey.current === key) return
    const request = new AbortController()
    void load(key, request.signal)
    return () => request.abort()
  }, [key, load])

  async function progress(run: PilotRun, status: 'В процессе' | 'Выполнена', fact?: PilotRunFact) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await pilotApi<{ run: PilotRun }>(key, { action: 'progressRun', runId: run.id, status, ...fact })
      setRuns((rows) => rows.map((row) => row.id === run.id ? result.run : row))
      setCompleting(undefined)
      setNotice(status === 'В процессе' ? 'Рейс отмечен как начатый' : 'Рейс отмечен как выполненный')
    } catch (cause) {
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!completing) return
    const form = new FormData(event.currentTarget)
    const optionalNumber = (name: string) => {
      const value = form.get(name)
      return typeof value === 'string' && value !== '' ? Number(value) : null
    }
    void progress(completing, 'Выполнена', { actualKm: optionalNumber('actualKm'), actualVolume: optionalNumber('actualVolume') })
  }

  async function remove(run: PilotRun) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { status } = await pilotApi<{ status: 'Запланирована' | 'Выполнена' }>(key, { action: 'deleteRun', runId: run.id })
      setDeleting(undefined)
      setRuns((rows) => rows.filter((row) => row.id !== run.id))
      await load(key)
      journalHeading.current?.focus({ preventScroll: true })
      setNotice(status === 'Запланирована'
        ? 'Рейс удалён из журнала. Заявки доступны для нового планирования.'
        : 'Выполненный рейс удалён из журнала.')
    } catch (cause) {
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <PageHeading title="Рейсы пилота" description="Согласованные вывозы, остановки и выполнение рейсов">
      <Link className="button secondary" page="pilot"><ArrowLeft size={16}/> Кабинет пилота</Link>
      {key && <>
        <button className="button secondary" disabled={busy} onClick={() => load(key)}><RefreshCw size={16}/> Обновить</button>
        <button className="button secondary" disabled={busy} onClick={() => {
          setKey(''); setRuns([]); setUnassigned([]); setSelected(''); setOpened(''); setError(''); setNotice('')
        }}><LogOut size={16}/> Выйти</button>
      </>}
    </PageHeading>
    {error && !deleting && !completing && <p className="warning" role="alert">{error}</p>}
    {notice && <p className="pilot-notice" role="status">{notice}</p>}
    {!key ? <PilotAccess busy={busy} onSignIn={load}/> : <section className="panel">
      <div className="panel-heading"><div><h2 ref={journalHeading} tabIndex={-1}>Журнал рейсов</h2><p>Время Казахстана</p></div></div>
      {runs.length === 0 ? <Empty>{busy ? 'Загружаем рейсы…' : unassigned.length ? 'Сохранённых рейсов пока нет. Согласованные заявки перечислены ниже.' : <>
        Сохранённых рейсов пока нет. Отметьте заявки в <Link className="text-link" page="pilot">кабинете пилота</Link>, рассчитайте и согласуйте рейс.
      </>}</Empty> :
        <div className="table-wrap pilot-requests"><table>
          <thead><tr><th>Дата и интервал</th><th>Автомобиль</th><th>Загрузка</th><th>Статус</th><th>Маршрут</th></tr></thead>
          <tbody>{runs.map((run) => <tr key={run.id}>
            <td>{prettyDate(run.trip.date)} · {run.trip.window}</td><td>{run.vehicle.name}</td>
            <td>{fmt(run.trip.volume)} м³</td><td><Status status={run.status}/></td>
            <td><div className="pilot-route-links">
              <button className="text-link" disabled={busy} aria-pressed={selected === run.id} onClick={() => {
                setSelected(run.id); setOpened(run.id)
              }}>Открыть рейс</button>
              <PilotResultJump target="pilot-saved-trip" visible={selected === run.id && opened === run.id}/>
            </div></td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
    {key && unassigned.length > 0 && <section className="panel pilot-planner">
      <div className="panel-heading">
        <div><h2>Согласованные заявки без рейса</h2>
          <p>Для будущих вывозов можно собрать маршрут на уже согласованное время.</p>
        </div>
        <Link className="button secondary" page="pilot">К заявкам</Link>
      </div>
      <div className="table-wrap pilot-requests pilot-unassigned"><table>
        <thead><tr><th>Заявка</th><th>База</th><th>Согласованное время</th><th>Объём</th></tr></thead>
        <tbody>{unassigned.map((row) => <tr key={row.id}>
          <td>№{row.id}</td><td>{row.baseName}</td>
          <td><span>{prettyDate(pilotPickupDate(row))}</span><span> {pilotPickupWindow(row)}</span></td>
          <td>{fmt(row.volume)} м³</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
    {current && <section id="pilot-saved-trip" className="panel pilot-planner pilot-result" tabIndex={-1} aria-labelledby="pilot-saved-route">
      <div className="panel-heading"><div><h2 id="pilot-saved-route">План вывоза</h2>
        <p>{pilotTripSummary(current.trip, current.vehicle)}</p>
      </div></div>
      <div className="pilot-route-content">
        <PilotTripDetails trip={current.trip} vehicle={current.vehicle}/>
        {current.timing && <section className="pilot-timing" aria-label="Ожидаемое время остановок">
          <h3>Ожидаемое время остановок</h3>
          <p className="muted">Выезд в {current.timing.departure} · окно вывоза {current.trip.window}</p>
          <PilotTimingForecast trip={current.trip} timing={current.timing}/>
        </section>}
        <PlanFact run={current}/>
        <p className="muted">Расчёт по условной схеме. Перед выездом проверьте подъезды, время в дороге и погрузку.</p>
        <div className="form-actions">
          {current.status === 'Запланирована' &&
            <button className="button primary" disabled={busy} onClick={() => progress(current, 'В процессе')}>Начать рейс</button>}
          {current.status === 'В процессе' ?
            <button className="button primary" disabled={busy} onClick={() => {
              setError(''); setNotice(''); setCompleting(current)
            }}>Отметить выполненным</button> :
            <button className="button secondary" disabled={busy} onClick={() => {
              setError(''); setNotice(''); setDeleting(current)
            }}><Trash2 size={16}/> Удалить рейс</button>}
        </div>
      </div>
    </section>}
    {completing && <Dialog title="Завершить рейс" close={() => { if (!busy) setCompleting(undefined) }}>
      <p className="muted">Можно указать оба показателя, один из них или завершить рейс без фактических данных.</p>
      <form className="form-grid pilot-schedule" onSubmit={complete}>
        <label>Фактический пробег, км<input name="actualKm" type="number" min="0" step="any" inputMode="decimal" disabled={busy}/></label>
        <label>Фактический объём, м³<input name="actualVolume" type="number" min="0" step="any" inputMode="decimal" disabled={busy}/></label>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2">
          <button className="button secondary" type="button" disabled={busy} onClick={() => setCompleting(undefined)}>Отмена</button>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Завершить рейс'}</button>
        </div>
      </form>
    </Dialog>}
    {deleting && <Dialog title="Удалить рейс?" close={() => { if (!busy) setDeleting(undefined) }}>
      <p>{pilotTripSummary(deleting.trip, deleting.vehicle)}</p>
      <p className="muted">{deleting.status === 'Запланирована'
        ? 'Рейс исчезнет из журнала. Заявки снова можно будет включить в маршрут на уже согласованное время.'
        : 'Рейс исчезнет из журнала. Связанные заявки останутся в истории выполненного вывоза.'}</p>
      {error && <p className="warning" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="button secondary" disabled={busy} onClick={() => setDeleting(undefined)}>Отмена</button>
        <button className="button danger-button" disabled={busy} onClick={() => remove(deleting)}>
          {busy ? 'Удаляем…' : 'Удалить рейс'}
        </button>
      </div>
    </Dialog>}
  </>
}

import { ArrowLeft, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fmt, prettyDate } from './model'
import PilotAccess from './PilotAccess'
import { PilotResultJump, PilotTripDetails, pilotTripSummary } from './PilotTrip'
import { pilotApi, pilotProblem } from './pilot-api'
import { pilotPickupDate, pilotPickupWindow, type PilotRequest, type PilotRun } from './pilot-request'
import { Link } from './routes'
import { Dialog, Empty, PageHeading, Status } from './ui'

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

  async function progress(run: PilotRun, status: 'В процессе' | 'Выполнена') {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await pilotApi<{ run: PilotRun }>(key, { action: 'progressRun', runId: run.id, status })
      setRuns((rows) => rows.map((row) => row.id === run.id ? result.run : row))
      setNotice(status === 'В процессе' ? 'Рейс отмечен как начатый' : 'Рейс отмечен как выполненный')
    } catch (cause) {
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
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
    {error && !deleting && <p className="warning" role="alert">{error}</p>}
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
        <p className="muted">Расчёт по условной схеме. Перед выездом проверьте подъезды, время в дороге и погрузку.</p>
        <div className="form-actions">
          {current.status === 'Запланирована' &&
            <button className="button primary" disabled={busy} onClick={() => progress(current, 'В процессе')}>Начать рейс</button>}
          {current.status === 'В процессе' ?
            <button className="button primary" disabled={busy} onClick={() => progress(current, 'Выполнена')}>Отметить выполненным</button> :
            <button className="button secondary" disabled={busy} onClick={() => {
              setError(''); setNotice(''); setDeleting(current)
            }}><Trash2 size={16}/> Удалить рейс</button>}
        </div>
      </div>
    </section>}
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

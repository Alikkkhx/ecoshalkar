import { ArrowLeft, LogOut, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fmt, prettyDate } from './model'
import PilotAccess from './PilotAccess'
import { PilotTripDetails, pilotTripSummary } from './PilotTrip'
import { pilotApi, pilotProblem } from './pilot-api'
import type { PilotRun } from './pilot-request'
import { Link } from './routes'
import { Empty, PageHeading, Status } from './ui'

export default function PilotCarrier({ pilotKey: key, setPilotKey: setKey }: {
  pilotKey: string; setPilotKey: (key: string) => void
}) {
  const loadedKey = useRef('')
  const [runs, setRuns] = useState<PilotRun[]>([])
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(Boolean(key))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const current = runs.find((run) => run.id === selected)

  const load = useCallback(async (credential: string, signal?: AbortSignal) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await pilotApi<{ runs: PilotRun[] }>(credential, undefined, signal, 'runs')
      if (signal?.aborted) return
      loadedKey.current = credential
      if (!key) setKey(credential)
      setRuns(data.runs)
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

  return <>
    <PageHeading title="Рейсы пилота" description="Согласованные вывозы, остановки и выполнение рейсов">
      <Link className="button secondary" page="pilot"><ArrowLeft size={16}/> Кабинет пилота</Link>
      {key && <>
        <button className="button secondary" disabled={busy} onClick={() => load(key)}><RefreshCw size={16}/> Обновить</button>
        <button className="button secondary" disabled={busy} onClick={() => {
          setKey(''); setRuns([]); setSelected(''); setError(''); setNotice('')
        }}><LogOut size={16}/> Выйти</button>
      </>}
    </PageHeading>
    {error && <p className="warning" role="alert">{error}</p>}
    {notice && <p className="pilot-notice" role="status">{notice}</p>}
    {!key ? <PilotAccess busy={busy} onSignIn={load}/> : <section className="panel">
      <div className="panel-heading"><div><h2>Журнал рейсов</h2><p>Время Казахстана</p></div></div>
      {runs.length === 0 ? <Empty>{busy ? 'Загружаем рейсы…' : 'Здесь появятся рейсы, согласованные в кабинете пилота.'}</Empty> :
        <div className="table-wrap pilot-requests"><table>
          <thead><tr><th>Дата и интервал</th><th>Автомобиль</th><th>Загрузка</th><th>Статус</th><th>Маршрут</th></tr></thead>
          <tbody>{runs.map((run) => <tr key={run.id}>
            <td>{prettyDate(run.trip.date)} · {run.trip.window}</td><td>{run.vehicle.name}</td>
            <td>{fmt(run.trip.volume)} м³</td><td><Status status={run.status}/></td>
            <td><button className="text-link" disabled={busy} aria-pressed={selected === run.id}
              onClick={() => setSelected(run.id)}>Открыть рейс</button></td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
    {current && <section className="panel pilot-planner" aria-labelledby="pilot-saved-route">
      <div className="panel-heading"><div><h2 id="pilot-saved-route">План вывоза</h2>
        <p>{pilotTripSummary(current.trip, current.vehicle)}</p>
      </div></div>
      <div className="pilot-route-content">
        <PilotTripDetails trip={current.trip} vehicle={current.vehicle}/>
        <p className="muted">Расчёт по условной схеме. Перед выездом проверьте подъезды, время в дороге и погрузку.</p>
        {current.status === 'Запланирована' &&
          <button className="button primary" disabled={busy} onClick={() => progress(current, 'В процессе')}>Начать рейс</button>}
        {current.status === 'В процессе' &&
          <button className="button primary" disabled={busy} onClick={() => progress(current, 'Выполнена')}>Отметить выполненным</button>}
      </div>
    </section>}
  </>
}

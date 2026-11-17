import { CalendarCheck, LogOut, RefreshCw, RotateCw, Route } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { fmt, prettyDate, type Base, type Request, type Trip, type Vehicle } from './model'
import { optimize } from './optimizer'
import PilotTrip from './PilotTrip'
import { pilotToday, pilotWindows, type PilotRequest } from './pilot-request'
import { Dialog, Empty, PageHeading } from './ui'

type Approval = { date: string; window: string } & ({ id: number } | { ids: number[] })
type Plan = { trips: Trip[]; vehicle: Vehicle }

async function pilotApi<T>(key: string, payload?: Approval, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/pilot', {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(payload && { 'Content-Type': 'application/json' }) },
    body: payload ? JSON.stringify(payload) : undefined,
    signal,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || 'Не удалось связаться с кабинетом пилота.')
  return body
}

const problem = (error: unknown) => error instanceof Error ? error.message : 'Не удалось обработать заявку.'

export default function PilotDesk({ bases, vehicles }: { bases: Base[]; vehicles: Vehicle[] }) {
  const [key, setKey] = useState('')
  const [requests, setRequests] = useState<PilotRequest[]>([])
  const [selected, setSelected] = useState<PilotRequest | null>(null)
  const [points, setPoints] = useState<Record<number, string>>({})
  const [vehicleId, setVehicleId] = useState('')
  const [plan, setPlan] = useState<Plan>()
  const [tripIndex, setTripIndex] = useState(0)
  const [confirmTrip, setConfirmTrip] = useState<Trip>()
  const [completed, setCompleted] = useState<number[]>([])
  const [planError, setPlanError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const today = pilotToday()
  const picks = requests.filter((row) => Object.hasOwn(points, row.id) && !row.scheduledDate && row.requestedDate >= today)
  const vehicle = vehicles.find((row) => row.id === vehicleId) ?? vehicles[0]
  const activeBases = bases.filter((base) => base.active)
  const trip = plan?.trips[tripIndex]
  const tripIds = trip?.stops.flatMap((stop) => stop.requestIds.map(Number)) ?? []
  const tripCompleted = completed.includes(tripIndex)
  const tripAvailable = tripIds.every((id) => picks.some((row) => row.id === id))

  useEffect(() => {
    if (!key || busy || selected || confirmTrip) return
    const request = new AbortController()
    const timer = window.setInterval(async () => {
      if (document.hidden) return
      try {
        const data = await pilotApi<{ requests: PilotRequest[] }>(key, undefined, request.signal)
        if (!request.signal.aborted) setRequests(data.requests)
      } catch {
        // Manual refresh shows connection or authorization errors without interrupting the operator.
      }
    }, 12000)
    return () => { window.clearInterval(timer); request.abort() }
  }, [key, busy, selected, confirmTrip])

  function clearPlan() {
    setPlan(undefined)
    setTripIndex(0)
    setCompleted([])
    setPlanError('')
  }

  function toggleRequest(row: PilotRequest, checked: boolean) {
    setPoints((old) => {
      const next = { ...old }
      if (checked) {
        const matches = activeBases.filter((base) => base.name.toLocaleLowerCase('ru') === row.baseName.toLocaleLowerCase('ru'))
        next[row.id] = matches.length === 1 ? matches[0].id : ''
      } else {
        delete next[row.id]
      }
      return next
    })
    clearPlan()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!vehicle || !picks.length) return
    clearPlan()
    if (!picks.every((row) => activeBases.some((base) => base.id === points[row.id]))) {
      setPlanError('Укажите точку на схеме для каждой выбранной заявки.')
      return
    }
    const input = picks.map((row): Request => ({
      id: String(row.id), code: row.id, baseId: points[row.id], volume: row.volume, date: row.requestedDate,
      window: row.requestedWindow, created: '', note: '', status: 'Новая',
    }))
    try {
      setPlan({ trips: optimize(input, activeBases, vehicle.capacity, vehicle.rate).trips, vehicle })
    } catch (cause) {
      setPlanError(problem(cause).replace('Заявка ЭШ-', 'Заявка №'))
    }
  }

  async function load(credential: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const body = await pilotApi<{ requests: PilotRequest[] }>(credential)
      setRequests(body.requests)
      setKey(credential)
    } catch (cause) {
      setError(problem(cause))
    } finally {
      setBusy(false)
    }
  }

  async function schedule(id: number, date: string, window: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { request } = await pilotApi<{ request: PilotRequest }>(key, { id, date, window })
      setRequests((old) => old.map((row) => row.id === id ? request : row))
      setSelected(null)
      setNotice(request.notified
        ? `Дата согласована. Уведомление по заявке №${id} отправлено.`
        : `Дата согласована. Уведомление по заявке №${id} пока не отправлено. Можно повторить отправку.`)
    } catch (cause) {
      setError(problem(cause))
    } finally {
      setBusy(false)
    }
  }

  async function approveTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!confirmTrip) return
    const ids = confirmTrip.stops.flatMap((stop) => stop.requestIds.map(Number))
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { requests: updated } = await pilotApi<{ requests: PilotRequest[] }>(key, {
        ids, date: confirmTrip.date, window: confirmTrip.window,
      })
      const byId = new Map(updated.map((row) => [row.id, row]))
      setRequests((old) => old.map((row) => byId.get(row.id) ?? row))
      setCompleted((old) => [...old, tripIndex])
      setConfirmTrip(undefined)
      const sent = updated.filter((row) => row.notified).length
      setNotice(sent === updated.length
        ? `Рейс согласован. Уведомления отправлены по всем заявкам (${sent}).`
        : `Рейс согласован. Отправлено уведомлений: ${sent} из ${updated.length}. Остальные можно отправить повторно в списке заявок.`)
    } catch (cause) {
      setError(problem(cause))
    } finally {
      setBusy(false)
    }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void load(String(new FormData(event.currentTarget).get('key') ?? '').trim())
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const form = new FormData(event.currentTarget)
    void schedule(selected.id, String(form.get('date')), String(form.get('window')))
  }

  return <>
    <PageHeading title="Кабинет пилота" description="Заявки турбаз из Telegram и согласование времени вывоза">
      {key && <>
        <button className="button secondary" disabled={busy} onClick={() => load(key)}><RefreshCw size={16}/> Обновить</button>
        <button className="button secondary" disabled={busy} onClick={() => {
          setKey(''); setRequests([]); setPoints({}); clearPlan(); setError(''); setNotice('')
        }}><LogOut size={16}/> Выйти</button>
      </>}
    </PageHeading>
    {!selected && !confirmTrip && error && <p className="warning" role="alert">{error}</p>}
    {notice && <p className="pilot-notice" role="status">{notice}</p>}
    {!key ? <section className="panel pilot-access">
      <div className="panel-heading"><div><h2>Доступ перевозчика</h2><p>Введите ключ, который выдал координатор пилота.</p></div></div>
      <form className="form-grid" onSubmit={signIn}>
        <label className="span-2">Ключ доступа<input type="password" name="key" required autoComplete="off" maxLength={300}/></label>
        <div className="form-actions span-2"><button type="submit" className="button primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button></div>
      </form>
    </section> : <section className="panel">
      <div className="panel-heading"><div><h2>Заявки из Telegram</h2><p>Отметьте заявки для общего рейса · время Казахстана</p></div></div>
      {requests.length === 0 ? <Empty>{busy ? 'Загружаем заявки…' : 'Новые заявки появятся после отправки в Telegram.'}</Empty> :
        <div className="table-wrap pilot-requests"><table>
          <thead><tr><th>Рейс</th><th>Заявка</th><th>База</th><th>Объём</th><th>Запрошено</th><th>Согласовано</th><th>Уведомление</th><th>Действие</th></tr></thead>
          <tbody>{requests.map((row) => <tr key={row.id}>
            <td className="pilot-checkbox">{!row.scheduledDate && row.requestedDate >= today &&
              <input type="checkbox" aria-label={`Выбрать заявку №${row.id}`} disabled={busy}
                checked={Object.hasOwn(points, row.id)} onChange={(e) => toggleRequest(row, e.target.checked)}/>}</td>
            <td>№{row.id}</td><td>{row.baseName}</td><td>{fmt(row.volume)} м³</td>
            <td>{prettyDate(row.requestedDate)} · {row.requestedWindow}</td>
            <td>{row.scheduledDate ? `${prettyDate(row.scheduledDate)} · ${row.scheduledWindow}` : 'Ожидает'}</td>
            <td>{row.scheduledDate ? row.notified ? 'Отправлено' : 'Ожидает отправки' : '—'}</td>
            <td>{!row.scheduledDate
              ? <button className="text-link" disabled={busy} onClick={() => { setSelected(row); setError(''); setNotice('') }}><CalendarCheck size={15}/> Согласовать</button>
              : !row.notified && <button className="text-link" disabled={busy}
                onClick={() => { if (row.scheduledDate && row.scheduledWindow) void schedule(row.id, row.scheduledDate, row.scheduledWindow) }}>
                <RotateCw size={15}/> Повторить отправку
              </button>}
            </td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
    {key && picks.length > 0 && <section className="panel pilot-planner">
      <div className="panel-heading"><div><h2>Подготовить рейс</h2>
        <p>Выбрано {picks.length} · {fmt(picks.reduce((sum, row) => sum + row.volume, 0))} м³</p>
      </div></div>
      <form className="form-grid" onSubmit={calculate}>
        {picks.map((row) => <label key={row.id}>Точка для заявки №{row.id} · {row.baseName}
          <select required disabled={busy} value={points[row.id]} onChange={(e) => {
            setPoints({ ...points, [row.id]: e.target.value }); clearPlan()
          }}>
            <option value="">Выберите базу на схеме</option>
            {activeBases.map((base) => <option key={base.id} value={base.id}>{base.name}</option>)}
          </select>
        </label>)}
        <label>Автомобиль<select disabled={busy} value={vehicle?.id ?? ''} onChange={(e) => {
          setVehicleId(e.target.value); clearPlan()
        }}>
          {vehicles.map((row) => <option key={row.id} value={row.id}>{row.name} · {fmt(row.capacity)} м³</option>)}
        </select></label>
        {planError && <p className="warning span-2" role="alert">{planError}</p>}
        <div className="form-actions span-2"><button className="button primary" type="submit" disabled={busy || !vehicle}>
          <Route size={16}/> Рассчитать рейс
        </button></div>
      </form>
    </section>}
    {key && plan && trip && <PilotTrip trip={trip} vehicle={plan.vehicle} bases={activeBases} count={plan.trips.length}
      index={tripIndex} completed={tripCompleted} available={tripAvailable} busy={busy} onSelect={setTripIndex}
      onApprove={() => { setError(''); setNotice(''); setConfirmTrip(trip) }}/>}
    {selected && <Dialog title={`Согласовать вывоз №${selected.id}`} close={() => { if (!busy) setSelected(null) }}>
      <p className="muted">{selected.baseName} · {fmt(selected.volume)} м³</p>
      <form className="form-grid pilot-schedule" onSubmit={confirm}>
        <label>Дата вывоза<input type="date" name="date" min={today} max="9999-12-31" required defaultValue={selected.requestedDate < today ? today : selected.requestedDate}/></label>
        <label>Интервал вывоза<select name="window" defaultValue={selected.requestedWindow}>{pilotWindows.map((window) => <option key={window}>{window}</option>)}</select></label>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2">
          <button className="button secondary" type="button" disabled={busy} onClick={() => setSelected(null)}>Отмена</button>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Согласовать и уведомить'}</button>
        </div>
      </form>
    </Dialog>}
    {confirmTrip && <Dialog title="Согласовать рейс" close={() => { if (!busy) setConfirmTrip(undefined) }}>
      <p>Вывоз {prettyDate(confirmTrip.date)} · {confirmTrip.window} · {fmt(confirmTrip.volume)} м³</p>
      <p className="muted">Бот отправит дату и интервал по всем заявкам этого рейса.</p>
      <form className="form-grid pilot-schedule" onSubmit={approveTrip}>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2">
          <button className="button secondary" type="button" disabled={busy} onClick={() => setConfirmTrip(undefined)}>Отмена</button>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Отправляем…' : 'Согласовать и уведомить всех'}</button>
        </div>
      </form>
    </Dialog>}
  </>
}

import { CalendarCheck, LogOut, RefreshCw, RotateCw, Route, Trash2, Truck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { fmt, prettyDate, type Base, type Trip, type Vehicle } from './model'
import PilotAccess from './PilotAccess'
import PilotTrip, { PilotResultJump } from './PilotTrip'
import { pilotApi, pilotProblem } from './pilot-api'
import { pilotPickupDate, pilotToday, pilotWindows, type PilotPlan, type PilotPlanInput, type PilotRequest, type PilotRun } from './pilot-request'
import { pilotTimingFromDraft, type PilotTimingDraft } from './pilot-timing'
import { Link } from './routes'
import { Dialog, Empty, PageHeading } from './ui'

export default function PilotDesk({ bases, vehicles, pilotKey: key, setPilotKey: setKey }: {
  bases: Base[]; vehicles: Vehicle[]; pilotKey: string; setPilotKey: (key: string) => void
}) {
  const loadedKey = useRef('')
  const tableHeading = useRef<HTMLHeadingElement>(null)
  const [requests, setRequests] = useState<PilotRequest[]>([])
  const [selected, setSelected] = useState<PilotRequest | null>(null)
  const [deleting, setDeleting] = useState<PilotRequest[]>([])
  const [points, setPoints] = useState<Record<number, string>>({})
  const [vehicleId, setVehicleId] = useState('')
  const [plan, setPlan] = useState<PilotPlan & { input: PilotPlanInput; runIds: string[] }>()
  const [timingDrafts, setTimingDrafts] = useState<Record<string, PilotTimingDraft>>({})
  const [tripIndex, setTripIndex] = useState(0)
  const [confirmTrip, setConfirmTrip] = useState<Trip>()
  const [completed, setCompleted] = useState<number[]>([])
  const [planError, setPlanError] = useState('')
  const [busy, setBusy] = useState(Boolean(key))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const today = pilotToday()
  const canPlan = (row: PilotRequest) => !row.runId && pilotPickupDate(row) >= today
  const picks = requests.filter((row) => Object.hasOwn(points, row.id) && canPlan(row))
  const vehicle = vehicles.find((row) => row.id === vehicleId) ?? vehicles[0]
  const activeBases = bases.filter((base) => base.active)
  const trip = plan?.trips[tripIndex]
  const plannedRunId = plan?.runIds[tripIndex] ?? ''
  const timingDraft = timingDrafts[plannedRunId] ?? { departure: '', stops: {} }
  const tripIds = trip?.stops.flatMap((stop) => stop.requestIds.map(Number)) ?? []
  const tripCompleted = completed.includes(tripIndex)
  const tripAvailable = tripIds.every((id) => picks.some((row) => row.id === id))

  useEffect(() => {
    if (!key || busy || selected || confirmTrip || deleting.length) return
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
  }, [key, busy, selected, confirmTrip, deleting])

  function clearPlan() {
    setPlan(undefined)
    setTimingDrafts({})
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

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!vehicle || !picks.length) return
    clearPlan()
    const assignments = picks.flatMap((row) => {
      const point = activeBases.find((base) => base.id === points[row.id])
      if (!point) return []
      const { id, name, x, y } = point
      return [{ id: row.id, point: { id, name, x, y } }]
    })
    if (assignments.length !== picks.length) {
      setPlanError('Укажите точку на схеме для каждой выбранной заявки.')
      return
    }
    const input = { assignments, vehicle }
    setBusy(true)
    try {
      const result = await pilotApi<PilotPlan>(key, { action: 'plan', input })
      setPlan({ ...result, input, runIds: result.trips.map(() => crypto.randomUUID()) })
    } catch (cause) {
      setPlanError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  const load = useCallback(async (credential: string, signal?: AbortSignal) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const body = await pilotApi<{ requests: PilotRequest[] }>(credential, undefined, signal)
      if (signal?.aborted) return
      loadedKey.current = credential
      setRequests(body.requests)
      if (!key) setKey(credential)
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
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  async function approveTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!confirmTrip || !plan) return
    const ids = new Set(confirmTrip.stops.flatMap((stop) => stop.requestIds.map(Number)))
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { requests: updated } = await pilotApi<{ requests: PilotRequest[]; run: PilotRun }>(key, {
        action: 'publishRun', runId: plannedRunId, timing: pilotTimingFromDraft(confirmTrip, timingDraft),
        input: { ...plan.input, assignments: plan.input.assignments.filter(({ id }) => ids.has(id)) },
      })
      const byId = new Map(updated.map((row) => [row.id, row]))
      setRequests((old) => old.map((row) => byId.get(row.id) ?? row))
      setCompleted((old) => [...old, tripIndex])
      setConfirmTrip(undefined)
      const sent = updated.filter((row) => row.notified).length
      setNotice(sent === updated.length
        ? `Рейс передан перевозчику. Уведомления отправлены по всем заявкам (${sent}).`
        : `Рейс передан перевозчику. Отправлено уведомлений: ${sent} из ${updated.length}. Остальные можно отправить повторно в списке заявок.`)
    } catch (cause) {
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const form = new FormData(event.currentTarget)
    void schedule(selected.id, String(form.get('date')), String(form.get('window')))
  }

  function askToDelete(rows: PilotRequest[]) {
    setDeleting(rows)
    setError('')
    setNotice('')
  }

  async function removeRequests() {
    setBusy(true)
    setError('')
    try {
      const { deleted } = await pilotApi<{ deleted: number[] }>(key, {
        action: 'deleteRequests', ids: deleting.map((row) => row.id),
      })
      const ids = new Set(deleted)
      setRequests((old) => old.filter((row) => !ids.has(row.id)))
      setPoints((old) => Object.fromEntries(Object.entries(old).filter(([id]) => !ids.has(Number(id)))))
      clearPlan()
      setDeleting([])
      setNotice(deleted.length === 1 ? `Заявка №${deleted[0]} удалена.` : `Удалено заявок: ${deleted.length}.`)
      requestAnimationFrame(() => tableHeading.current?.focus({ preventScroll: true }))
    } catch (cause) {
      setError(pilotProblem(cause))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <PageHeading title="Кабинет пилота" description="Заявки турбаз из Telegram и согласование времени вывоза">
      <Link className="button secondary" page="pilot-carrier"><Truck size={16}/> Рейсы пилота</Link>
      {key && <>
        <button className="button secondary" disabled={busy} onClick={() => load(key)}><RefreshCw size={16}/> Обновить</button>
        <button className="button secondary" disabled={busy} onClick={() => {
          setKey(''); setRequests([]); setPoints({}); clearPlan(); setError(''); setNotice('')
        }}><LogOut size={16}/> Выйти</button>
      </>}
    </PageHeading>
    {!selected && !confirmTrip && !deleting.length && error && <p className="warning" role="alert">{error}</p>}
    {notice && <p className="pilot-notice" role="status">{notice}</p>}
    {!key ? <PilotAccess busy={busy} onSignIn={load}/> : <section className="panel">
      <div className="panel-heading">
        <div><h2 ref={tableHeading} tabIndex={-1}>Заявки из Telegram</h2><p>Время Казахстана</p></div>
        {picks.length > 1 &&
          <button className="button secondary" disabled={busy} onClick={() => askToDelete(picks)}>
            <Trash2 size={16}/> Удалить выбранные ({picks.length})
          </button>}
      </div>
      {requests.length === 0 ? <Empty>{busy ? 'Загружаем заявки…' : 'Новые заявки появятся после отправки в Telegram.'}</Empty> :
        <div className="table-wrap pilot-requests"><table>
          <thead><tr><th>Рейс</th><th>Заявка</th><th>База</th><th>Объём</th><th>Запрошено</th><th>Согласовано</th><th>Уведомление</th><th>Действие</th></tr></thead>
          <tbody>{requests.map((row) => <tr key={row.id}>
            <td className="pilot-checkbox">{canPlan(row) &&
              <input type="checkbox" aria-label={`Выбрать заявку №${row.id}`} disabled={busy}
                checked={Object.hasOwn(points, row.id)} onChange={(e) => toggleRequest(row, e.target.checked)}/>}</td>
            <td>№{row.id}</td><td>{row.baseName}</td><td>{fmt(row.volume)} м³</td>
            <td>{prettyDate(row.requestedDate)} · {row.requestedWindow}</td>
            <td>{row.scheduledDate ? <>
              {prettyDate(row.scheduledDate)} · {row.scheduledWindow}
              {!row.runId && <div className="muted">Без рейса</div>}
            </> : 'Ожидает'}</td>
            <td>{row.scheduledDate ? row.notified ? 'Отправлено' : 'Ожидает отправки' : '—'}</td>
            <td><div className="row-actions">{!row.scheduledDate
              ? <button className="text-link" disabled={busy} onClick={() => { setSelected(row); setError(''); setNotice('') }}><CalendarCheck size={15}/> Согласовать</button>
              : !row.notified && <button className="text-link" disabled={busy}
                onClick={() => { if (row.scheduledDate && row.scheduledWindow) void schedule(row.id, row.scheduledDate, row.scheduledWindow) }}>
                <RotateCw size={15}/> Повторить отправку
              </button>}
              {!row.runId && <button className="icon-button danger" aria-label={`Удалить заявку №${row.id}`}
                title={`Удалить заявку №${row.id}`} disabled={busy} onClick={() => askToDelete([row])}><Trash2 size={16}/></button>}
            </div>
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
        <div className="form-actions span-2 pilot-calculate-actions">
          <button className="button primary" type="submit" disabled={busy || !vehicle}>
            <Route size={16}/> {busy ? 'Обрабатываем…' : 'Рассчитать рейс'}
          </button>
          <PilotResultJump target="pilot-calculated-trip" visible={Boolean(trip)}/>
        </div>
      </form>
    </section>}
    {key && plan && trip && <PilotTrip trip={trip} vehicle={plan.vehicle} count={plan.trips.length}
      index={tripIndex} completed={tripCompleted} available={tripAvailable} busy={busy} onSelect={setTripIndex}
      timing={timingDraft} onTimingChange={(draft) => setTimingDrafts((old) => ({ ...old, [plannedRunId]: draft }))}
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
      <p className="muted">Рейс появится у перевозчика. Бот отправит подтверждения по заявкам, для которых они ещё не отправлены.</p>
      <form className="form-grid pilot-schedule" onSubmit={approveTrip}>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2">
          <button className="button secondary" type="button" disabled={busy} onClick={() => setConfirmTrip(undefined)}>Отмена</button>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Отправляем…' : 'Согласовать и уведомить всех'}</button>
        </div>
      </form>
    </Dialog>}
    {deleting.length > 0 && <Dialog title={deleting.length === 1 ? `Удалить заявку №${deleting[0].id}?` : 'Удалить выбранные заявки?'}
      close={() => { if (!busy) setDeleting([]) }}>
      <p>{deleting.length === 1 ? deleting[0].baseName : deleting.map((row) => `№${row.id}`).join(', ')}</p>
      <p className="muted">Заявки исчезнут из кабинета. Уже отправленные сообщения останутся в Telegram.</p>
      {error && <p className="warning" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="button secondary" disabled={busy} onClick={() => setDeleting([])}>Отмена</button>
        <button className="button danger-button" disabled={busy} onClick={removeRequests}>
          {busy ? 'Удаляем…' : deleting.length === 1 ? 'Удалить заявку' : 'Удалить заявки'}
        </button>
      </div>
    </Dialog>}
  </>
}

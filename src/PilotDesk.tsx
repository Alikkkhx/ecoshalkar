import { CalendarCheck, LogOut, RefreshCw, RotateCw } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { fmt, prettyDate } from './model'
import { pilotToday, pilotWindows, type PilotRequest } from './pilot-request'
import { Dialog, Empty, PageHeading } from './ui'

async function pilotApi<T>(key: string, payload?: { id: number; date: string; window: string }, signal?: AbortSignal): Promise<T> {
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

export default function PilotDesk() {
  const [key, setKey] = useState('')
  const [requests, setRequests] = useState<PilotRequest[]>([])
  const [selected, setSelected] = useState<PilotRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const today = pilotToday()

  useEffect(() => {
    if (!key || busy || selected) return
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
  }, [key, busy, selected])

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
        <button className="button secondary" disabled={busy} onClick={() => { setKey(''); setRequests([]); setError(''); setNotice('') }}><LogOut size={16}/> Выйти</button>
      </>}
    </PageHeading>
    {!selected && error && <p className="warning" role="alert">{error}</p>}
    {notice && <p className="pilot-notice" role="status">{notice}</p>}
    {!key ? <section className="panel pilot-access">
      <div className="panel-heading"><div><h2>Доступ перевозчика</h2><p>Введите ключ, который выдал координатор пилота.</p></div></div>
      <form className="form-grid" onSubmit={signIn}>
        <label className="span-2">Ключ доступа<input type="password" name="key" required autoComplete="off" maxLength={300}/></label>
        <div className="form-actions span-2"><button type="submit" className="button primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button></div>
      </form>
    </section> : <section className="panel">
      <div className="panel-heading"><div><h2>Заявки из Telegram</h2><p>Последние 100 заявок · время Казахстана</p></div></div>
      {requests.length === 0 ? <Empty>{busy ? 'Загружаем заявки…' : 'Новые заявки появятся после отправки в Telegram.'}</Empty> :
        <div className="table-wrap"><table>
          <thead><tr><th>Заявка</th><th>База</th><th>Объём</th><th>Запрошено</th><th>Согласовано</th><th>Уведомление</th><th>Действие</th></tr></thead>
          <tbody>{requests.map((row) => <tr key={row.id}>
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
  </>
}

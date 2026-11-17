import { ArrowRight, Pencil, Plus, Truck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { fmt, money, prettyDate, type DemoData, type Run, type RunStatus, type Vehicle } from './model'
import { cost } from './optimizer'
import RouteMap from './RouteMap'
import { Link } from './routes'
import { Dialog, Empty, PageHeading, Status } from './ui'

const transitions: Record<RunStatus, RunStatus[]> = {
  'Запланирована': ['В процессе', 'Отменена'],
  'В процессе': ['Выполнена', 'Отменена'],
  'Выполнена': [],
  'Отменена': [],
}

export default function Carrier({ data, change, notice }: {
  data: DemoData
  change: (update: (data: DemoData) => DemoData) => void
  notice: (message: string) => void
}) {
  const [selected, setSelected] = useState<string>()
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)
  const [error, setError] = useState('')
  const run = data.runs.find((r) => r.id === selected)
  const current = editing && editing !== 'new' ? editing : undefined
  const available = data.requests.filter((r) => r.status === 'Новая')

  function updateRun(run: Run, status: RunStatus) {
    const ids = run.stops.flatMap((s) => s.requestIds)
    change((old) => ({
      ...old,
      runs: old.runs.map((r) => r.id === run.id ? { ...r, status } : r),
      requests: old.requests.map((r) => ids.includes(r.id) ? { ...r, status: status === 'Отменена' ? 'Новая' : status } : r),
    }))
    notice(status === 'Отменена' ? 'Рейс отменён, заявки снова доступны' : 'Статус рейса и заявок обновлён')
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name')).trim()
    if (!name || data.vehicles.some((v) => v.id !== current?.id && v.name.toLowerCase() === name.toLowerCase())) {
      setError('Введите уникальное название автомобиля.'); return
    }
    const vehicle = { id: current?.id ?? crypto.randomUUID(), name, capacity: Number(form.get('capacity')), rate: Number(form.get('rate')) }
    change((old) => ({ ...old, vehicles: current ? old.vehicles.map((v) => v.id === current.id ? vehicle : v) : [...old.vehicles, vehicle] }))
    setEditing(null); setError('')
    notice(current ? 'Автомобиль обновлён' : 'Автомобиль добавлен')
  }

  return <>
    <PageHeading title="Для перевозчиков" description="Автопарк, доступные заявки и выполнение рейсов">
      <Link className="button secondary" page="pilot-carrier">Рейсы пилота</Link>
      <Link className="button primary" page="logistics">Спланировать рейс <ArrowRight size={17}/></Link>
    </PageHeading>
    <section className="panel">
      <div className="panel-heading"><div><h2>Автопарк</h2><p>Вместимость и расчётный тариф</p></div><button className="button secondary" onClick={() => { setError(''); setEditing('new') }}><Plus size={16}/> Добавить</button></div>
      {data.vehicles.length ? <div className="vehicle-list">{data.vehicles.map((v) => <div className="vehicle-row" key={v.id}>
        <Truck size={19}/><div><strong>{v.name}</strong><small>{fmt(v.capacity)} м³ · {v.rate} ₸/км</small></div>
        <button className="icon-button" aria-label={`Редактировать ${v.name}`} onClick={() => { setError(''); setEditing(v) }}><Pencil size={17}/></button>
      </div>)}</div> : <Empty>Автопарк пуст. Добавьте автомобиль для планирования рейсов</Empty>}
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>Сформированные рейсы</h2><p>Выберите рейс, чтобы увидеть маршрут и обновить статус</p></div></div>
      {data.runs.length ? <div className="table-wrap"><table><thead><tr><th>Дата и интервал</th><th>Автомобиль</th><th>Загрузка</th><th>Пробег</th><th>Статус</th></tr></thead>
        <tbody>{[...data.runs].sort((a, b) => b.date.localeCompare(a.date)).map((r) => <tr key={r.id}>
          <td><button className="table-link" onClick={() => setSelected(r.id)}>{prettyDate(r.date)} · {r.window}</button></td>
          <td>{r.vehicleName}</td><td>{fmt(r.volume)} / {fmt(r.capacity)} м³</td><td>{r.km} км</td><td><Status status={r.status}/></td>
        </tr>)}</tbody>
      </table></div> : <Empty>Рейсы появятся после сохранения маршрута</Empty>}
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>Доступные заявки</h2><p>{available.length} ожидают планирования</p></div><Link className="text-link" page="requests">Все заявки <ArrowRight size={14}/></Link></div>
      {available.length ? <div className="table-wrap"><table><thead><tr><th>Заявка</th><th>База отдыха</th><th>Дата и интервал</th><th>Объём</th></tr></thead>
        <tbody>{available.map((r) => <tr key={r.id}><td>ЭШ-{r.code}</td><td>{data.bases.find((b) => b.id === r.baseId)?.name}</td><td>{prettyDate(r.date)} · {r.window}</td><td>{fmt(r.volume)} м³</td></tr>)}</tbody>
      </table></div> : <Empty>Новых заявок нет</Empty>}
    </section>
    {run && <Dialog title={`Рейс · ${run.vehicleName}`} close={() => setSelected(undefined)}>
      <RouteMap compact bases={data.bases} trip={run}/>
      <dl className="detail-list"><div><dt>Статус</dt><dd><Status status={run.status}/></dd></div><div><dt>Интервал</dt><dd>{prettyDate(run.date)} · {run.window}</dd></div>
        <div><dt>Точки сбора</dt><dd>{run.stops.map((s) => s.name).join(' → ')}</dd></div>
        <div><dt>Загрузка</dt><dd>{fmt(run.volume)} из {fmt(run.capacity)} м³</dd></div>
        <div><dt>Расчётные затраты</dt><dd>{money(cost(run.km, run.rate))}</dd></div></dl>
      {transitions[run.status].length > 0 && <div className="form-actions">
        {transitions[run.status].map((status) => <button key={status} className={`button ${status === 'Отменена' ? 'secondary' : 'primary'}`} onClick={() => updateRun(run, status)}>
          {{ 'В процессе': 'Начать рейс', 'Выполнена': 'Завершить рейс', 'Отменена': 'Отменить рейс' }[status as Exclude<RunStatus, 'Запланирована'>]}
        </button>)}
      </div>}
    </Dialog>}
    {editing && <Dialog title={current ? 'Редактировать автомобиль' : 'Добавить автомобиль'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={submit}>
        <label className="span-2">Название<input name="name" maxLength={60} required defaultValue={current?.name}/></label>
        <label>Вместимость, м³<input name="capacity" type="number" min=".1" max="100" step=".1" required defaultValue={current?.capacity ?? 12}/></label>
        <label>Тариф, ₸/км<input name="rate" type="number" min="0" max="100000" step="1" required defaultValue={current?.rate ?? 380}/></label>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2"><button className="button primary">Сохранить</button></div>
      </form>
    </Dialog>}
  </>
}

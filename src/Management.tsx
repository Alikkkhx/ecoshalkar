import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { activeRequest, dateKey, fmt, prettyDate, statuses, windows, type Base, type DemoData, type Request, type RequestStatus, type TimeWindow } from './model'
import { Dialog, Empty, PageHeading, Status } from './ui'

type Change = (update: (data: DemoData) => DemoData) => void
type Notice = (message: string) => void

export function Bases({ data, change, notice }: { data: DemoData; change: Change; notice: Notice }) {
  const [view, setView] = useState<Base | null>(null)
  const [editing, setEditing] = useState<Base | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Base | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const area = String(form.get('area')).trim()
    const contact = String(form.get('contact')).trim()
    if (!name || !area || !contact) { notice('Заполните название, местоположение и контакт.'); return }
    const current = editing && editing !== 'new' ? editing : undefined
    if (data.bases.some((base) => base.id !== current?.id && base.name.toLowerCase() === name.toLowerCase())) {
      notice('База с таким названием уже есть.'); return
    }
    const base: Base = {
      id: current?.id ?? crypto.randomUUID(),
      name, area, contact, average: Number(form.get('average')), active: form.get('active') === 'yes',
      x: current?.x ?? 108 + (data.bases.length * 31) % 260,
      y: current?.y ?? 120 + (data.bases.length * 53) % 210,
    }
    change((old) => ({ ...old, bases: current ? old.bases.map((b) => b.id === base.id ? base : b) : [...old.bases, base] }))
    setEditing(null)
    notice(current ? 'Изменения базы сохранены' : 'База добавлена')
  }

  const current = editing && editing !== 'new' ? editing : undefined
  return <>
    <PageHeading title="Базы отдыха" description="Демонстрационные объекты и контакты">
      <button className="button primary" onClick={() => setEditing('new')}><Plus size={18}/> Добавить базу</button>
    </PageHeading>
    <section className="panel">
      {!data.bases.length ? <Empty>Добавьте первую базу отдыха</Empty> : <div className="table-wrap"><table>
        <thead><tr><th>База отдыха</th><th>Местоположение</th><th>Контакт</th><th>Средний объём</th><th>Активные заявки</th><th>Статус</th><th>Действия</th></tr></thead>
        <tbody>{data.bases.map((base) => <tr key={base.id}>
          <td><button className="table-link" onClick={() => setView(base)}>{base.name}</button></td><td>{base.area}</td><td>{base.contact}</td>
          <td>{fmt(base.average)} м³</td><td>{data.requests.filter((r) => r.baseId === base.id && activeRequest(r)).length}</td>
          <td><Status status={base.active ? 'На обслуживании' : 'Неактивна'}/></td>
          <td><div className="row-actions">
            <button className="icon-button" aria-label={`Просмотреть ${base.name}`} onClick={() => setView(base)}><Eye size={17}/></button>
            <button className="icon-button" aria-label={`Редактировать ${base.name}`} onClick={() => setEditing(base)}><Pencil size={17}/></button>
            <button className="icon-button danger" aria-label={`Удалить ${base.name}`} onClick={() => setDeleting(base)}><Trash2 size={17}/></button>
          </div></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {view && <Dialog title={view.name} close={() => setView(null)}>
      <dl className="detail-list"><div><dt>Условное местоположение</dt><dd>{view.area}</dd></div><div><dt>Контакт</dt><dd>{view.contact}</dd></div><div><dt>Средний объём</dt><dd>{fmt(view.average)} м³</dd></div><div><dt>Статус</dt><dd><Status status={view.active ? 'На обслуживании' : 'Неактивна'}/></dd></div></dl>
      <button className="button secondary" onClick={() => { setView(null); setEditing(view) }}><Pencil size={16}/> Редактировать</button>
    </Dialog>}
    {editing && <Dialog title={current ? 'Редактировать базу' : 'Добавить базу'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={submit}>
        <label>Название<input name="name" required maxLength={70} defaultValue={current?.name}/></label>
        <label>Условное местоположение<input name="area" required maxLength={70} defaultValue={current?.area}/></label>
        <label>Контакт<input name="contact" required maxLength={70} defaultValue={current?.contact}/></label>
        <label>Средний объём, м³<input name="average" type="number" required min="0" max="100" step=".1" defaultValue={current?.average ?? 1}/></label>
        <label className="span-2">Статус обслуживания<select name="active" defaultValue={current?.active === false ? 'no' : 'yes'}><option value="yes">На обслуживании</option><option value="no">Неактивна</option></select></label>
        <div className="form-actions span-2"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Отмена</button><button className="button primary">Сохранить</button></div>
      </form>
    </Dialog>}
    {deleting && <Dialog title={`Удалить «${deleting.name}»?`} close={() => setDeleting(null)}>
      {data.requests.some((r) => r.baseId === deleting.id) ? <>
        <p className="muted">У базы есть заявки. Чтобы сохранить историю, установите статус «Неактивна».</p>
        <div className="form-actions"><button className="button secondary" onClick={() => { setEditing(deleting); setDeleting(null) }}>Редактировать статус</button></div>
      </> : <>
        <p className="muted">База исчезнет из списка и со схемы.</p>
        <div className="form-actions"><button className="button secondary" onClick={() => setDeleting(null)}>Отмена</button><button className="button danger-button" onClick={() => {
          change((old) => ({ ...old, bases: old.bases.filter((base) => base.id !== deleting.id) }))
          setDeleting(null); notice('База удалена')
        }}>Удалить</button></div>
      </>}
    </Dialog>}
  </>
}

export function Requests({ data, change, notice, createOpen, setCreateOpen, openPilotRequest }: {
  data: DemoData; change: Change; notice: Notice; createOpen: boolean; setCreateOpen: (open: boolean) => void
  openPilotRequest: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<RequestStatus | ''>('')
  const [view, setView] = useState<Request | null>(null)
  const nameOf = (id: string) => data.bases.find((b) => b.id === id)?.name ?? 'База'
  const filtered = data.requests.filter((r) =>
    (!filter || r.status === filter) &&
    (`ЭШ-${r.code} ${nameOf(r.baseId)} ${r.note}`.toLowerCase().includes(query.trim().toLowerCase())),
  ).sort((a, b) => b.code - a.code)
  const available = data.bases.filter((b) => b.active)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = new FormData(event.currentTarget)
    const baseId = String(input.get('base'))
    if (!available.some((b) => b.id === baseId)) { notice('Выберите активную базу.'); return }
    const request: Request = {
      id: crypto.randomUUID(), code: Math.max(100, ...data.requests.map((r) => r.code)) + 1,
      baseId, volume: Number(input.get('volume')), date: String(input.get('date')),
      window: input.get('window') as TimeWindow, note: String(input.get('note')).trim(),
      status: 'Новая', created: dateKey(),
    }
    change((old) => ({ ...old, requests: [...old.requests, request] }))
    setCreateOpen(false)
    setFilter('')
    setQuery('')
    notice(`Заявка ЭШ-${request.code} создана`)
  }

  return <>
    <PageHeading title="Заявки на вывоз" description="Заявки в этой таблице относятся к демо">
      <button className="button secondary" onClick={() => setCreateOpen(true)}>Создать демозаявку</button>
      <button className="button primary" onClick={openPilotRequest}><Plus size={18}/> Создать заявку для пилота</button>
    </PageHeading>
    <section className="panel">
      <div className="toolbar">
        <label className="search"><Search size={18}/><input aria-label="Поиск заявок" placeholder="Поиск по базе или номеру" value={query} onChange={(e) => setQuery(e.target.value)}/></label>
        <select aria-label="Фильтр по статусу" value={filter} onChange={(e) => setFilter(e.target.value as RequestStatus | '')}><option value="">Все статусы</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {!filtered.length ? <Empty>Заявок по выбранным условиям нет</Empty> : <div className="table-wrap"><table>
        <thead><tr><th>Заявка</th><th>База отдыха</th><th>Объём</th><th>Дата вывоза</th><th>Интервал</th><th>Статус</th></tr></thead>
        <tbody>{filtered.map((r) => <tr key={r.id}>
          <td><button className="table-link mono" onClick={() => setView(r)}>ЭШ-{r.code}</button></td><td>{nameOf(r.baseId)}</td><td>{fmt(r.volume)} м³</td><td>{prettyDate(r.date)}</td><td>{r.window}</td><td><Status status={r.status}/></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {createOpen && <Dialog title="Новая заявка" close={() => setCreateOpen(false)}>
      {available.length === 0 ? <Empty>Добавьте активную базу отдыха перед созданием заявки</Empty> :
      <form onSubmit={submit} className="form-grid">
        <label className="span-2">База отдыха<select name="base" aria-label="База отдыха" required defaultValue=""><option value="" disabled>Выберите базу</option>{available.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Объём отходов, м³<input type="number" name="volume" required min=".1" max="100" step=".1" placeholder="2,5"/></label>
        <label>Желаемая дата вывоза<input type="date" name="date" min={dateKey()} max="9999-12-31" defaultValue={dateKey(1)} required/></label>
        <label className="span-2">Временной интервал<select name="window">{windows.map((w) => <option key={w}>{w}</option>)}</select></label>
        <label className="span-2">Комментарий<textarea name="note" rows={3} maxLength={500} placeholder="Например, где находится площадка сбора"/></label>
        <div className="form-actions span-2"><button className="button secondary" type="button" onClick={() => setCreateOpen(false)}>Отмена</button><button className="button primary">Создать заявку</button></div>
      </form>}
    </Dialog>}
    {view && <Dialog title={`Заявка ЭШ-${view.code}`} close={() => setView(null)}>
      <dl className="detail-list"><div><dt>База отдыха</dt><dd>{nameOf(view.baseId)}</dd></div><div><dt>Объём</dt><dd>{fmt(view.volume)} м³</dd></div><div><dt>Дата и интервал</dt><dd>{prettyDate(view.date)} · {view.window}</dd></div><div><dt>Статус</dt><dd><Status status={view.status}/></dd></div>{view.note && <div><dt>Комментарий</dt><dd>{view.note}</dd></div>}</dl>
      {view.status === 'Новая' && <button className="button secondary" onClick={() => {
        change((old) => ({ ...old, requests: old.requests.map((r) => r.id === view.id && r.status === 'Новая' ? { ...r, status: 'Отменена' } : r) }))
        setView(null); notice('Заявка отменена')
      }}>Отменить заявку</button>}
    </Dialog>}
  </>
}

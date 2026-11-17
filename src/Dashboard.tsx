import { ArrowRight, ArrowUpRight, Play } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { activeRequest, dateKey, fmt, juryIds, money, prettyDate, statuses, type DemoData } from './model'
import { optimize } from './optimizer'
import RouteMap, { RouteEffect } from './RouteMap'
import { Link } from './routes'
import { Empty, PageHeading, ResourceBoundary, Status } from './ui'

const TrendChart = lazy(() => import('./TrendChart'))

export default function Dashboard({ data, startJury }: { data: DemoData; startJury: () => void }) {
  const active = data.requests.filter(activeRequest)
  const upcoming = data.runs.filter((r) => r.status === 'Запланирована' || r.status === 'В процессе')
  const newRequests = data.requests.filter((r) => r.status === 'Новая')
  const juryRequests = newRequests.filter((r) => juryIds.includes(r.id))
  const vehicle = data.vehicles.find((v) => v.id === 'v1') ?? data.vehicles[0]
  const preview = vehicle ? optimize(juryRequests.filter((r) => r.volume <= vehicle.capacity), data.bases, vehicle.capacity, vehicle.rate) : optimize([], [], 1, 0)
  const route = preview.trips[0] ?? upcoming[0]
  const days = Array.from({ length: 7 }, (_, i) => dateKey(i - 6))
  const trend = days.map((date) => ({ day: prettyDate(date), total: data.requests.filter((r) => r.created === date).length }))
  const volumes = data.bases.map((b) => ({ id: b.id, name: b.name, volume: active.filter((r) => r.baseId === b.id).reduce((v, r) => v + r.volume, 0) }))
    .filter((b) => b.volume > 0).sort((a, b) => b.volume - a.volume)
  const scores = [
    ['Активные заявки', active.length, `${newRequests.length} ожидают планирования`],
    ['Базы отдыха', data.bases.length, `${data.bases.filter((b) => b.active).length} на обслуживании`],
    ['Рейсы в работе', upcoming.length, `${upcoming.filter((r) => r.status === 'Запланирована').length} запланировано`],
    ['Объём отходов', fmt(active.reduce((n, r) => n + r.volume, 0)) + ' м³', 'Во всех активных заявках'],
    ['Сокращение пробега', fmt(preview.savedKm) + ' км', 'По заявкам демосценария'],
    ['Экономия на вывозе', money(preview.savedCost), 'По условному тарифу'],
  ]
  const peak = Math.max(1, ...volumes.map((b) => b.volume))
  return <>
    <PageHeading title="Обзор логистики" description="Заявки, рейсы и расчётный эффект совместного вывоза">
      <button className="button primary" onClick={startJury}><Play size={16}/> Демо для жюри</button>
    </PageHeading>
    <section className="dashboard-hero" aria-label="Демонстрационный маршрут">
      <div className="hero-copy">
        <span className="hero-kicker"><i/> Имантау-Шалкарская зона</span>
        <h2>Один рейс.<br/>Несколько баз.</h2>
        <p>Объединяйте заявки и сравнивайте пробег до выезда машины.</p>
        <Link page="logistics" className="hero-link">Открыть логистику <ArrowUpRight size={16}/></Link>
      </div>
      <RouteMap bases={data.bases} trip={route} compact/>
      {preview.beforeKm > 0 && <RouteEffect percent={preview.percent} km={preview.beforeKm}/>}
    </section>
    <section className="stat-grid" aria-label="Основные показатели">
      {scores.map(([label, value, foot]) => <div className="panel stat" key={label}><span>{label}</span><strong>{value}</strong><small>{foot}</small></div>)}
    </section>
    <div className="dashboard-grid">
      <section className="panel chart-panel">
        <div className="panel-heading"><div><h2>Динамика заявок</h2><p>Дата создания · последние 7 дней</p></div><span className="chart-key"><i/> Заявки</span></div>
        <ResourceBoundary fallback={<ul className="ranking-list">{trend.map((entry) =>
          <li className="ranking" key={entry.day}><div><span>{entry.day}</span><strong>{entry.total}</strong></div></li>)}</ul>}>
          <Suspense fallback={<div className="trend empty" role="status">Загружаем график…</div>}><TrendChart trend={trend}/></Suspense>
        </ResourceBoundary>
      </section>
      <section className="panel rankings">
        <div className="panel-heading"><div><h2>Объём по базам</h2><p>Активные заявки, м³</p></div></div>
        {volumes.length ? <div className="ranking-list">{volumes.map((b) =>
          <div key={b.id} className="ranking"><div><span>{b.name}</span><strong>{fmt(b.volume)}</strong></div><div className="bar"><i style={{ width: (100 * b.volume / peak) + '%' }}/></div></div>,
        )}</div> : <Empty>Активных заявок пока нет</Empty>}
      </section>
      <section className="panel dashboard-compare">
        <div className="panel-heading"><div><h2>Пробег до и после</h2><p>Заявки демосценария, км</p></div><Link className="text-link" page="logistics">Маршруты <ArrowRight size={14}/></Link></div>
        {preview.beforeKm ? <div className="ranking-list">
          {[['Отдельные рейсы', preview.beforeKm], ['Совместный вывоз', preview.afterKm]].map(([label, km], i) =>
            <div className={'ranking ' + (i === 0 ? 'baseline' : '')} key={label}><div><span>{label}</span><strong>{km}</strong></div><div className="bar"><i style={{ width: 100 * Number(km) / Math.max(preview.beforeKm, preview.afterKm) + '%' }}/></div></div>,
          )}
        </div> : <Empty>Заявки демосценария уже обработаны</Empty>}
      </section>
      <section className="panel status-panel">
        <div className="panel-heading"><div><h2>Статусы заявок</h2><p>Всего {data.requests.length}</p></div></div>
        <div className="status-list">{statuses.map((status) => <div key={status}><Status status={status}/><strong>{data.requests.filter((r) => r.status === status).length}</strong></div>)}</div>
      </section>
    </div>
  </>
}

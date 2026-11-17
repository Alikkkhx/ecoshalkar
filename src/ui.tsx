import { ArrowUpRight, Inbox, X } from 'lucide-react'
import { Component, useEffect, useRef, type ReactNode } from 'react'
import { fmt, money, type RequestStatus } from './model'
import type { optimize } from './optimizer'

export function Brand() {
  return <span className="brand"><img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" width="36" height="36"/><span>Eco<span>Shalkar</span></span></span>
}

export function Status({ status }: { status: RequestStatus | 'На обслуживании' | 'Неактивна' }) {
  const tone = { 'Новая': 'new', 'Запланирована': 'planned', 'В процессе': 'progress', 'Выполнена': 'done', 'Отменена': 'muted', 'На обслуживании': 'done', 'Неактивна': 'muted' }[status]
  return <span className={`status status-${tone}`}><i/>{status}</span>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Inbox size={25} aria-hidden="true"/><p>{children}</p></div>
}

export class ResourceBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFailure?: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure?.()
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog className="dialog" ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); close() }}>
    <div className="dialog-head"><h2>{title}</h2><button className="icon-button" aria-label="Закрыть" onClick={close}><X size={20}/></button></div>
    {children}
  </dialog>
}

export function PageHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    {children && <div className="heading-actions">{children}</div>}
  </div>
}

export function Comparison({ result }: { result: Omit<ReturnType<typeof optimize>, 'trips'> }) {
  const { beforeTrips, afterTrips, beforeKm, afterKm, savedKm, beforeCost, afterCost, savedCost, percent } = result
  const summary = savedKm > 0 ? 'Потенциальная экономия' : savedKm < 0 ? 'Увеличение пробега' : 'Пробег одинаковый'
  return <section className="panel comparison">
    <div className="panel-heading"><div><h2>Сравнение сценариев</h2><p>Расчёт по условному километражу и тарифу</p></div></div>
    <div className="comparison-values">
      <div><span>Отдельные рейсы</span><strong>{fmt(beforeKm)} км</strong><small>{beforeTrips} рейс. · {money(beforeCost)}</small></div>
      <div><span>Совместный вывоз</span><strong>{fmt(afterKm)} км</strong><small>{afterTrips} рейс. · {money(afterCost)}</small></div>
    </div>
    <div className={`comparison-result ${savedKm < 0 ? 'negative' : ''}`}>
      <div><ArrowUpRight size={18}/><strong>{summary}</strong></div>
      <span>{fmt(Math.abs(savedKm))} км · {money(Math.abs(savedCost))} · {fmt(Math.abs(percent))}%</span>
    </div>
  </section>
}

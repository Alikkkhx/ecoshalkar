export const windows = ['08:00–11:00', '11:00–14:00', '14:00–18:00'] as const
export type TimeWindow = typeof windows[number]

export const statuses = ['Новая', 'Запланирована', 'В процессе', 'Выполнена', 'Отменена'] as const
export type RequestStatus = typeof statuses[number]
export type RunStatus = 'Запланирована' | 'В процессе' | 'Выполнена' | 'Отменена'
export type Point = { x: number; y: number }
export type Base = Point & {
  id: string
  name: string
  area: string
  contact: string
  average: number
  active: boolean
}
export type Request = {
  id: string
  code: number
  baseId: string
  volume: number
  date: string
  window: TimeWindow
  note: string
  created: string
  status: RequestStatus
}
export type Vehicle = {
  id: string
  name: string
  capacity: number
  rate: number
}
export type Stop = Point & {
  id: string
  name: string
  requestIds: string[]
  volume: number
  fromPrevious: number
}
export type Trip = {
  date: string
  window: TimeWindow
  stops: Stop[]
  volume: number
  km: number
  returnKm: number
}
export type Run = Trip & {
  id: string
  vehicleId: string
  vehicleName: string
  capacity: number
  rate: number
  status: RunStatus
}
export type DemoData = {
  bases: Base[]
  requests: Request[]
  vehicles: Vehicle[]
  runs: Run[]
}

export const depot = { id: 'depot', name: 'Условный пункт приёма', x: 617, y: 154 }
export const juryIds = ['r1', 'r2', 'r3', 'r4', 'r5']
export const activeRequest = (r: Request) =>
  r.status !== 'Выполнена' && r.status !== 'Отменена'

export function dateKey(offset = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
}

export const fmt = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(n)
export const money = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(n) + ' ₸'
export const prettyDate = (date: string, weekday = false) =>
  new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', ...(weekday ? { weekday: 'short' } : {}),
  }).format(new Date(date + 'T12:00:00'))

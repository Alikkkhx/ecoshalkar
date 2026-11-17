import { dateKey, statuses, windows, type Base, type DemoData, type Request, type Run, type Vehicle } from './model'
import { optimize } from './optimizer'

const bases: Base[] = [
  { id: 'b1', name: 'Кедровый мыс', area: 'Северный берег', contact: 'Анна К. · демо', average: 2.4, active: true, x: 140, y: 151 },
  { id: 'b2', name: 'Сосновый причал', area: 'Восточный берег', contact: 'Данияр А. · демо', average: 2.1, active: true, x: 238, y: 193 },
  { id: 'b3', name: 'Семь бухт', area: 'Южный берег', contact: 'Лаура С. · демо', average: 2.8, active: true, x: 236, y: 285 },
  { id: 'b4', name: 'Тропа журавлей', area: 'Лесной кордон', contact: 'Руслан М. · демо', average: 1.5, active: true, x: 315, y: 237 },
  { id: 'b5', name: 'Лисья падь', area: 'Лесная дорога', contact: 'Алия Н. · демо', average: 1.6, active: true, x: 317, y: 154 },
  { id: 'b6', name: 'Ольховый склон', area: 'Западный берег', contact: 'Илья П. · демо', average: 1.8, active: true, x: 98, y: 244 },
  { id: 'b7', name: 'Излучина', area: 'Предгорье', contact: 'Гульнара В. · демо', average: 1.2, active: false, x: 179, y: 327 },
]

const vehicles: Vehicle[] = [
  { id: 'v1', name: 'Экофургон 12', capacity: 12, rate: 380 },
  { id: 'v2', name: 'Компакт 6', capacity: 6, rate: 320 },
  { id: 'v3', name: 'Экофургон 18', capacity: 18, rate: 460 },
]

export function makeDemo(): DemoData {
  const requests: Request[] = [
    ...[2.4, 2.1, 2.8, 1.5, 1.6].map((volume, i): Request => ({
      id: 'r' + (i + 1), code: 101 + i, baseId: 'b' + (i + 1), volume, date: dateKey(1),
      window: windows[0], note: '', created: dateKey([-2, -1, -1, 0, 0][i]), status: 'Новая',
    })),
    { id: 'r6', code: 106, baseId: 'b6', volume: 1.8, date: dateKey(1), window: windows[1], note: 'Подъезд с лесной дороги', created: dateKey(-3), status: 'Новая' },
    { id: 'r7', code: 107, baseId: 'b3', volume: 2.6, date: dateKey(-1), window: windows[0], note: '', created: dateKey(-6), status: 'Выполнена' },
    { id: 'r8', code: 108, baseId: 'b2', volume: 1.9, date: dateKey(-1), window: windows[0], note: '', created: dateKey(-5), status: 'Выполнена' },
    { id: 'r9', code: 109, baseId: 'b4', volume: 2, date: dateKey(0), window: windows[1], note: '', created: dateKey(-4), status: 'В процессе' },
    { id: 'r10', code: 110, baseId: 'b5', volume: 1.4, date: dateKey(2), window: windows[2], note: '', created: dateKey(-3), status: 'Запланирована' },
    { id: 'r11', code: 111, baseId: 'b6', volume: 2.5, date: dateKey(-2), window: windows[1], note: '', created: dateKey(-4), status: 'Выполнена' },
    { id: 'r12', code: 112, baseId: 'b1', volume: 1.2, date: dateKey(-1), window: windows[2], note: 'База перенесла вывоз', created: dateKey(-2), status: 'Отменена' },
  ]
  const runs = [
    { ids: ['r7', 'r8'], status: 'Выполнена', vehicle: vehicles[0] },
    { ids: ['r9'], status: 'В процессе', vehicle: vehicles[1] },
    { ids: ['r10'], status: 'Запланирована', vehicle: vehicles[2] },
    { ids: ['r11'], status: 'Выполнена', vehicle: vehicles[1] },
  ].flatMap(({ ids, status, vehicle }, i) =>
    optimize(requests.filter((r) => ids.includes(r.id)), bases, vehicle.capacity, vehicle.rate).trips.map((trip): Run => ({
      ...trip, status: status as Run['status'], id: 'demo-' + i,
      vehicleId: vehicle.id, vehicleName: vehicle.name, capacity: vehicle.capacity, rate: vehicle.rate,
    })),
  )
  return { bases: bases.map((b) => ({ ...b })), requests, vehicles: vehicles.map((v) => ({ ...v })), runs }
}

const storageKey = 'ecoshalkar.workspace.v1'

type Fields = Record<string, unknown>
const record = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const string = (value: unknown): value is string => typeof value === 'string'
const text = (value: unknown): value is string => string(value) && value.trim().length > 0
const number = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const volume = (value: unknown) => typeof value === 'number' && number(value, 0.1, 100) &&
  Math.abs(value * 10 - Math.round(value * 10)) < 1e-8
const date = (value: unknown) => {
  if (!string(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(value + 'T')
}
const choice = (options: readonly string[], value: unknown) => string(value) && options.includes(value)
const point = (item: Fields) => number(item.x, 0, 720) && number(item.y, 0, 410)

function rows(value: unknown, check: (row: Fields) => boolean): value is Fields[] {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  for (const row of value) {
    if (!record(row) || !text(row.id) || ids.has(row.id) || !check(row)) return false
    ids.add(row.id)
  }
  return true
}

export function isDemoData(value: unknown): value is DemoData {
  if (!record(value) ||
      !rows(value.bases, (b) => point(b) && text(b.name) && text(b.area) && text(b.contact) &&
        number(b.average, 0, 100) && typeof b.active === 'boolean') ||
      !rows(value.vehicles, (v) => text(v.name) && volume(v.capacity) && number(v.rate, 0, 100000))) return false
  const baseIds = new Set(value.bases.map((b) => b.id))

  if (!rows(value.requests, (r) => baseIds.has(r.baseId) && Number.isSafeInteger(r.code) &&
      number(r.code, 1, Number.MAX_SAFE_INTEGER) && volume(r.volume) && date(r.date) && date(r.created) &&
      choice(windows, r.window) && choice(statuses, r.status) && string(r.note))) return false
  const requestsById = new Map(value.requests.map((r) => [r.id, r]))
  const vehicleIds = new Set(value.vehicles.map((v) => v.id))

  return rows(value.runs, (run) =>
    vehicleIds.has(run.vehicleId) && text(run.vehicleName) && volume(run.capacity) &&
    volume(run.volume) && number(run.volume, 0.1, Number(run.capacity)) && number(run.rate, 0, 100000) &&
    date(run.date) && choice(windows, run.window) &&
    choice(['Запланирована', 'В процессе', 'Выполнена', 'Отменена'], run.status) &&
    number(run.km, 0, 1000000) && number(run.returnKm, 0, 1000000) &&
    rows(run.stops, (stop) => baseIds.has(stop.id) && text(stop.name) && point(stop) && volume(stop.volume) &&
      number(stop.fromPrevious, 0, 1000000) && Array.isArray(stop.requestIds) && stop.requestIds.length > 0 &&
      stop.requestIds.every((id: unknown) => requestsById.get(id)?.baseId === stop.id)) && run.stops.length > 0,
  )
}

export function loadDemo(): { data: DemoData; warning: string } {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { data: makeDemo(), warning: '' }
    const data: unknown = JSON.parse(raw)
    if (!isDemoData(data)) throw new Error('invalid demo data')
    return { data, warning: '' }
  } catch {
    return { data: makeDemo(), warning: 'Не удалось прочитать сохранённые данные. Загружен исходный демосценарий.' }
  }
}

export function saveDemo(data: DemoData) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}

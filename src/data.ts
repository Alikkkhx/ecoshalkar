import { dateKey, windows, type Base, type DemoData, type Request, type Run, type Vehicle } from './model'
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
export function loadDemo(): { data: DemoData; warning: string } {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { data: makeDemo(), warning: '' }
    const data: DemoData = JSON.parse(raw)
    if (!Array.isArray(data?.bases) || !Array.isArray(data.requests) || !Array.isArray(data.vehicles) ||
      !Array.isArray(data.runs) || !data.vehicles.length ||
      data.requests.some((r) => !data.bases.some((b) => b.id === r.baseId))) {
      throw new Error('invalid demo data')
    }
    return { data, warning: '' }
  } catch {
    return { data: makeDemo(), warning: 'Не удалось прочитать сохранённые данные. Загружен исходный демосценарий.' }
  }
}

export function saveDemo(data: DemoData) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}

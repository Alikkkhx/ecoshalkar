import { depot, type Base, type Point, type Request, type Stop, type Trip } from './model.js'

type PlanningBase = Pick<Base, 'id' | 'name' | 'x' | 'y'>
type PlanningRequest = Pick<Request, 'id' | 'code' | 'baseId' | 'volume' | 'date' | 'window'>

// Synthetic Euclidean distance matrix expressed in km. The scheme is not a road network.
export function buildMatrix(bases: PlanningBase[]) {
  const points = [depot, ...bases]
  const matrix = new Map<string, Map<string, number>>()
  for (const a of points) {
    const row = new Map<string, number>()
    for (const b of points) row.set(b.id, a.id === b.id ? 0 : distance(a, b))
    matrix.set(a.id, row)
  }
  return (a: string, b: string) => {
    const km = matrix.get(a)?.get(b)
    if (km === undefined) throw new Error('Точка маршрута отсутствует на схеме.')
    return km
  }
}

function distance(a: Point, b: Point) {
  return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 4.75))
}

type Distance = ReturnType<typeof buildMatrix>
type Pickup = { request: PlanningRequest; base: PlanningBase }
export const cost = (km: number, rate: number) => km * rate
export const volumeUnits = (volume: number) => Math.round(volume * 10)
const volumeFits = (volume: number, capacity: number) => volumeUnits(volume) <= volumeUnits(capacity)

function orderedStops(stops: Stop[], km: Distance) {
  // Nearest-neighbor order is supplied by the grouping step. Reverse a span when it improves the loop.
  const route = [...stops]
  let improved = true
  while (improved) {
    improved = false
    for (let start = 0; start < route.length - 1; start++) {
      for (let end = start + 1; end < route.length; end++) {
        const before = route[start - 1]?.id ?? depot.id
        const after = route[end + 1]?.id ?? depot.id
        const first = route[start].id
        const last = route[end].id
        if (km(before, last) + km(first, after) < km(before, first) + km(last, after)) {
          route.splice(start, end - start + 1, ...route.slice(start, end + 1).reverse())
          improved = true
        }
      }
    }
  }
  return route
}

function planSlot(pickups: Pickup[], capacity: number, km: Distance) {
  const remaining = [...pickups]
  const trips: Trip[] = []
  while (remaining.length) {
    const { date, window } = remaining[0].request
    let used = 0
    let current = depot.id
    const stops: Stop[] = []
    while (remaining.length) {
      let best = -1
      let nearest = Infinity
      for (const [i, { request, base }] of remaining.entries()) {
        const distance = km(current, base.id)
        if (distance < nearest && used + volumeUnits(request.volume) <= volumeUnits(capacity)) {
          best = i
          nearest = distance
        }
      }
      if (best < 0) break
      const [{ request, base }] = remaining.splice(best, 1)
      used += volumeUnits(request.volume)
      const existing = stops.find((s) => s.id === base.id)
      if (existing) {
        existing.requestIds.push(request.id)
        existing.volume = (volumeUnits(existing.volume) + volumeUnits(request.volume)) / 10
      } else {
        stops.push({ ...base, requestIds: [request.id], volume: request.volume, fromPrevious: 0 })
      }
      current = base.id
    }
    const route = orderedStops(stops, km).map((stop, i, list) => ({
      ...stop, fromPrevious: km(list[i - 1]?.id ?? depot.id, stop.id),
    }))
    const returnKm = km(route.at(-1)!.id, depot.id)
    trips.push({
      date, window, stops: route, volume: used / 10, returnKm,
      km: returnKm + route.reduce((sum, stop) => sum + stop.fromPrevious, 0),
    })
  }
  return trips
}

export function optimize(requests: PlanningRequest[], bases: PlanningBase[], capacity: number, rate: number) {
  if (!Number.isFinite(capacity) || capacity < 0.1 || !Number.isFinite(rate) || rate < 0) {
    throw new Error('Проверьте вместимость автомобиля и тариф.')
  }
  const km = buildMatrix(bases)
  const slots = new Map<string, Pickup[]>()
  let baselineKm = 0
  for (const request of requests) {
    const base = bases.find((base) => base.id === request.baseId)
    if (!base) throw new Error('В заявке указана неизвестная база.')
    if (!Number.isFinite(request.volume) || request.volume < 0.1) throw new Error('В заявке указан неверный объём.')
    if (!volumeFits(request.volume, capacity)) throw new Error(`Заявка ЭШ-${request.code} не помещается в машину. Выберите автомобиль большей вместимости.`)
    const key = request.date + '/' + request.window
    const slot = slots.get(key) ?? []
    slot.push({ request, base })
    slots.set(key, slot)
    baselineKm += 2 * km(depot.id, base.id)
  }
  const trips = [...slots.keys()].sort().flatMap((key) => planSlot(slots.get(key)!, capacity, km))
  return { trips, ...compare(requests.length, trips.length, baselineKm, trips.reduce((sum, trip) => sum + trip.km, 0), rate) }
}

function compare(beforeTrips: number, afterTrips: number, beforeKm: number, afterKm: number, rate: number, beforeCost = cost(beforeKm, rate)) {
  const savedKm = beforeKm - afterKm
  return {
    beforeTrips, afterTrips, beforeKm, afterKm, savedKm,
    beforeCost, afterCost: cost(afterKm, rate),
    savedCost: beforeCost - cost(afterKm, rate),
    percent: beforeKm ? 100 * savedKm / beforeKm : 0,
  }
}

export function estimate(
  bases: number, volume: number, capacity: number, distance: number, rate: number, detour: number,
  baseline?: { trips: number; km: number; cost: number },
) {
  const perBase = volumeUnits(volume)
  const room = volumeUnits(capacity)
  if (!Number.isSafeInteger(bases) || bases < 1 || ![volume, capacity, distance, rate, detour].every(Number.isFinite) ||
      perBase < 1 || room < 1 || distance <= 0 || rate < 0 || detour < 0) {
    throw new Error('Проверьте параметры расчёта.')
  }
  if (perBase > room) throw new Error('Объём одной базы превышает вместимость. Укажите машину большей вместимости.')
  const stopsPerTrip = Math.floor(room / perBase)
  const afterTrips = Math.ceil(bases / stopsPerTrip)
  const sharedTrips = afterTrips === 1
    ? Number(bases > 1)
    : stopsPerTrip === 1 ? 0 : Math.floor(bases / stopsPerTrip) + Number(bases % stopsPerTrip > 1)
  if (baseline && (!Number.isSafeInteger(baseline.trips) || baseline.trips < 1 || baseline.trips > 10000 ||
      !Number.isFinite(baseline.km) || baseline.km < 0.1 || baseline.km > 1000000 ||
      !Number.isFinite(baseline.cost) || baseline.cost < 0 || baseline.cost > 1000000000)) {
    throw new Error('Проверьте фактические данные: до 10 000 рейсов, от 0,1 до 1 000 000 км и до 1 млрд ₸.')
  }
  return compare(
    baseline?.trips ?? bases, afterTrips, baseline?.km ?? bases * 2 * distance,
    afterTrips * 2 * distance + sharedTrips * detour, rate, baseline?.cost,
  )
}

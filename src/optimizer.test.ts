import { describe, expect, it } from 'vitest'
import { makeDemo } from './data'
import { depot, juryIds, windows } from './model'
import { buildMatrix, cost, estimate, optimize } from './optimizer'
import { tripShares } from './pilot'

const scenario = () => {
  const data = makeDemo()
  const requests = data.requests.filter((r) => juryIds.includes(r.id))
  return { ...data, requests }
}

describe('Стоимость и сравнение сценариев', () => {
  it('считает расходы по общему пробегу и тарифу', () => {
    expect(cost(220, 380)).toBe(83_600)
    expect(cost(220, 0)).toBe(0)
  })

  it('даёт 900 км против 220 км в примере калькулятора', () => {
    const result = estimate(5, 2, 12, 90, 380, 40)
    expect(result).toMatchObject({ beforeTrips: 5, afterTrips: 1, beforeKm: 900, afterKm: 220, savedKm: 680, savedCost: 258_400 })
    expect(result.percent).toBeCloseTo(75.5556, 3)
  })

  it('прибавляет дополнительные километры только к совместным рейсам', () => {
    expect(estimate(5, 2, 4, 90, 380, 40)).toMatchObject({ afterTrips: 3, afterKm: 620 })
    expect(estimate(1, 2, 12, 90, 380, 40)).toMatchObject({ afterTrips: 1, afterKm: 180, savedCost: 0 })
  })

  it('показывает рост расходов при длинном объезде и отвергает неверные параметры', () => {
    expect(estimate(2, 2, 12, 90, 380, 200).savedKm).toBe(-20)
    expect(() => estimate(2, 13, 12, 90, 380, 0)).toThrow(/превышает вместимость/)
    expect(() => estimate(2, -1, 12, 90, 380, 0)).toThrow(/Проверьте/)
  })

  it('сравнивает с введёнными расходами и пробегом независимо', () => {
    expect(estimate(5, 2, 12, 90, 380, 40, { trips: 2, km: 300, cost: 80000 })).toMatchObject({
      beforeTrips: 2, beforeKm: 300, beforeCost: 80000, afterKm: 220, afterCost: 83600, savedKm: 80, savedCost: -3600,
    })
    expect(() => estimate(5, 2, 12, 90, 380, 40, { trips: 0, km: 300, cost: 80000 })).toThrow(/фактические данные/)
  })

  it('распределяет оплату по объёму с округлением до тенге и сохраняет итог', () => {
    const { bases, requests } = scenario()
    const [trip] = optimize(requests, bases, 12, 380).trips
    const shares = tripShares(trip, 380)
    expect(shares).toHaveLength(5)
    expect(shares.reduce((total, row) => total + row.amount, 0)).toBe(85120)
    for (const { stop, amount } of shares) {
      expect(Math.abs(amount - 85120 * stop.volume / trip.volume)).toBeLessThan(1)
    }
  })
})

describe('Маршруты и загрузка', () => {
  it('группирует пять заявок и сравнивает замкнутые рейсы', () => {
    const { bases, requests } = scenario()
    const result = optimize(requests, bases, 12, 380)
    expect(result).toMatchObject({ beforeTrips: 5, afterTrips: 1, savedCost: result.savedKm * 380 })
    const matrix = buildMatrix(bases)
    expect(result.beforeKm).toBe(requests.reduce((km, r) => km + 2 * matrix(depot.id, r.baseId), 0))
    expect(result.afterKm).toBeLessThan(result.beforeKm)
    const trip = result.trips[0]
    expect(trip.volume).toBe(10.4)
    expect(trip.km).toBe(trip.returnKm + trip.stops.reduce((km, s) => km + s.fromPrevious, 0))
    expect(trip.returnKm).toBe(matrix(trip.stops.at(-1)!.id, depot.id))
  })

  it('разбивает рейсы по вместимости без потерь и дублей', () => {
    const { bases, requests } = scenario()
    const result = optimize(requests, bases, 6, 380)
    expect(result.trips.length).toBeGreaterThan(1)
    expect(result.trips.every((trip) => trip.volume <= 6)).toBe(true)
    expect(result.trips.flatMap((trip) => trip.stops.flatMap((s) => s.requestIds)).sort()).toEqual(requests.map((r) => r.id).sort())
  })

  it('не объединяет разные дни или временные окна', () => {
    const { bases, requests } = scenario()
    const selection = [requests[0], { ...requests[1], date: '2040-01-01' }, { ...requests[2], window: windows[1] }]
    expect(optimize(selection, bases, 12, 380).afterTrips).toBe(3)
  })

  it('объединяет заявки одной базы в одну остановку', () => {
    const { bases, requests } = scenario()
    const duplicates = [requests[0], { ...requests[1], baseId: requests[0].baseId }]
    const result = optimize(duplicates, bases, 12, 380)
    expect(result.trips[0].stops).toHaveLength(1)
    expect(result.trips[0].stops[0].volume).toBe(4.5)
  })

  it('обрабатывает точную границу десятичных объёмов', () => {
    const { bases, requests } = scenario()
    const selection = [{ ...requests[0], volume: .1 }, { ...requests[1], volume: .2 }]
    const result = optimize(selection, bases, .3, 380)
    expect(result.trips).toHaveLength(1)
    expect(result.trips[0].volume).toBe(.3)
  })

  it('отвергает слишком крупные заявки и пустой выбор оставляет без рейсов', () => {
    const { bases, requests } = scenario()
    expect(() => optimize(requests, bases, 2, 380)).toThrow(/не помещается/)
    expect(optimize([], bases, 12, 380)).toMatchObject({ trips: [], percent: 0, afterKm: 0 })
  })
})

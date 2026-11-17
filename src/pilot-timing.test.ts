import { describe, expect, it } from 'vitest'
import type { Trip } from './model'
import { estimatePilotTiming, pilotClock, pilotTimingFromDraft, readPilotTiming, type PilotTiming } from './pilot-timing'

const trip: Trip = {
  date: '2030-06-01', window: '08:00–11:00', volume: 2, km: 30, returnKm: 10,
  stops: ['first', 'second'].map((id) => ({ id, name: id, x: 0, y: 0, requestIds: [id], volume: 1, fromPrevious: 10 })),
}
const timing: PilotTiming = {
  departure: '07:45',
  stops: [{ id: 'first', travel: 10, load: 30 }, { id: 'second', travel: 20, load: 130 }],
}

describe('Проверка временного окна рейса', () => {
  it('учитывает ожидание открытия окна, дорогу и погрузку, включая точное закрытие', () => {
    const [first, second] = estimatePilotTiming(trip, timing)
    expect(first).toMatchObject({ arrival: 475, loadingStarts: 480, finish: 510, lateBy: 0 })
    expect(second).toMatchObject({ arrival: 530, finish: 660, lateBy: 0 })
    const delayed = { ...timing, stops: [timing.stops[0], { ...timing.stops[1], load: 131 }] }
    expect(estimatePilotTiming(trip, delayed)[1].lateBy).toBe(1)
    expect(pilotClock(1445)).toBe('00:05 (+1 дн.)')
  })

  it('принимает явно введённый ноль и отклоняет пропуск или порядок от другого рейса', () => {
    const draft = { departure: '08:00', stops: { first: { travel: '0', load: '0' }, second: { travel: '', load: '0' } } }
    expect(pilotTimingFromDraft(trip, draft)).toBeUndefined()
    draft.stops.second.travel = '0'
    expect(pilotTimingFromDraft(trip, draft)?.stops[0]).toMatchObject({ travel: 0, load: 0 })
    expect(readPilotTiming(trip, { ...timing, stops: [...timing.stops].reverse() })).toBeUndefined()
  })
})

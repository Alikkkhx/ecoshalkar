import { describe, expect, it } from 'vitest'
import { pilotToday, type PilotRequest } from '../src/pilot-request.js'
import { planPilotRequests, readPilotPlan } from './pilot-plan.js'

const vehicle = { id: 'truck', name: 'Компакт', capacity: 6, rate: 320 }
const point = { id: 'b1', name: 'Кедровый мыс', x: 140, y: 151 }
const request = (id: number, volume: number): PilotRequest => ({
  id, source: 'telegram', contact: null, volume, baseName: point.name, requestedDate: pilotToday(), requestedWindow: '08:00–11:00',
  scheduledDate: null, scheduledWindow: null, runId: null, notified: false,
})

describe('Планирование по заявкам из PostgreSQL', () => {
  it('загружает объём из строки заявки и ограничивает загрузку машины', () => {
    const input = readPilotPlan({
      vehicle,
      assignments: [{ id: 1, point, volume: 1 }, { id: 2, point, volume: 1 }],
    })!
    const { trips } = planPilotRequests(input, [request(1, 2.5), request(2, 4)])
    expect(trips.map(({ volume }) => volume)).toEqual([2.5, 4])
  })

  it('отклоняет дубли заявок и несовпадающие координаты одной точки', () => {
    expect(readPilotPlan({ vehicle, assignments: [{ id: 1, point }, { id: 1, point }] })).toBeUndefined()
    expect(readPilotPlan({
      vehicle, assignments: [{ id: 1, point }, { id: 2, point: { ...point, x: 200 } }],
    })).toBeUndefined()
  })

  it('планирует согласованную ранее заявку на подтверждённое время', () => {
    const input = readPilotPlan({ vehicle, assignments: [{ id: 1, point }] })!
    const date = pilotToday()
    const row: PilotRequest = {
      ...request(1, 2.5), requestedDate: '2020-01-01', scheduledDate: date, scheduledWindow: '11:00–14:00',
    }
    expect(planPilotRequests(input, [row]).trips[0]).toMatchObject({ date, window: '11:00–14:00' })
  })
})

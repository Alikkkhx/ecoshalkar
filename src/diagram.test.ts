import { describe, expect, it } from 'vitest'
import { makeDemo } from './data'
import { diagramRoute, pointOnDiagram, roadPoints } from './diagram'
import { depot, juryIds } from './model'
import { optimize } from './optimizer'

describe('Схема маршрута', () => {
  it('сохраняет порядок пяти остановок и ведёт по дорогам вокруг озера', () => {
    const data = makeDemo()
    const [trip] = optimize(data.requests.filter((request) => juryIds.includes(request.id)), data.bases, 12, 380).trips
    const line = diagramRoute([depot, ...trip.stops, depot]).split(' ')
    let cursor = 0
    for (const waypoint of [depot, ...trip.stops, depot]) {
      const index = line.indexOf(roadPoints([waypoint]), cursor)
      expect(index).toBeGreaterThanOrEqual(cursor)
      cursor = index + 1
    }
    expect(line).toContain('92,274')
    expect(trip.km).toBe(224)
  })

  it('показывает произвольную точку на ближайшей дорожке и замыкает маршрут', () => {
    const existingPointInsideLake = { x: 155, y: 218 }
    const attached = roadPoints([pointOnDiagram(existingPointInsideLake)])
    const line = diagramRoute([depot, existingPointInsideLake, depot]).split(' ')
    expect(line).toContain(attached)
    expect(attached).not.toBe('155,218')
    expect(line[0]).toBe('617,154')
    expect(line.at(-1)).toBe(line[0])
  })
})

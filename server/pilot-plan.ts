import { depot, type Vehicle } from '../src/model.js'
import { optimize } from '../src/optimizer.js'
import { pilotPickupDate, pilotPickupWindow, validPickupDate, type PilotPlanInput, type PilotPoint, type PilotRequest } from '../src/pilot-request.js'
import { objectBody } from './pilot-runtime.js'

const text = (value: unknown, length: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= length
const number = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
export const validPilotId = (id: unknown): id is number => number(id, 1, 2147483647) && Number.isSafeInteger(id)
export const validRunId = (id: unknown): id is string =>
  typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)

export function readPilotPlan(value: unknown): PilotPlanInput | undefined {
  const { assignments, vehicle } = objectBody(value)
  if (!Array.isArray(assignments) || assignments.length === 0 || assignments.length > 100) return
  const { id, name, capacity, rate } = objectBody(vehicle)
  if (!text(id, 100) || !text(name, 200) || !number(capacity, 0.1, 100) ||
      Math.abs(capacity * 10 - Math.round(capacity * 10)) > 1e-8 || !number(rate, 0, 100000)) return
  const parsedVehicle: Vehicle = { id, name, capacity, rate }
  const ids = new Set<number>()
  const points = new Map<string, PilotPoint>()
  const parsed: PilotPlanInput['assignments'] = []
  for (const item of assignments) {
    const { id, point } = objectBody(item)
    const { id: pointId, name, x, y } = objectBody(point)
    if (!validPilotId(id) || ids.has(id) || !text(pointId, 100) || pointId === depot.id ||
        !text(name, 200) || !number(x, 0, 720) || !number(y, 0, 410)) return
    const previous = points.get(pointId)
    if (previous && (previous.name !== name || previous.x !== x || previous.y !== y)) return
    const parsedPoint = { id: pointId, name, x, y }
    points.set(pointId, parsedPoint)
    ids.add(id)
    parsed.push({ id, point: parsedPoint })
  }
  return { assignments: parsed, vehicle: parsedVehicle }
}

export function planPilotRequests(input: PilotPlanInput, rows: PilotRequest[]) {
  const requests = new Map(rows.map((row) => [row.id, row]))
  const points = new Map<string, PilotPoint>()
  const selected = input.assignments.map(({ id, point }) => {
    const row = requests.get(id)
    if (!row || !validPickupDate(pilotPickupDate(row))) {
      throw new Error('Проверьте состав рейса и дату вывоза.')
    }
    points.set(point.id, point)
    return { id: String(id), code: id, baseId: point.id, volume: row.volume, date: pilotPickupDate(row), window: pilotPickupWindow(row) }
  })
  return {
    trips: optimize(selected, [...points.values()], input.vehicle.capacity, input.vehicle.rate).trips,
    vehicle: input.vehicle,
  }
}

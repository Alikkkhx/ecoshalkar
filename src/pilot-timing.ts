import type { Trip } from './model.js'

export type PilotTiming = {
  departure: string
  stops: { id: string; travel: number; load: number }[]
}

export type PilotTimingDraft = {
  departure: string
  stops: Record<string, { travel: string; load: string }>
}

export const pilotMaxDuration = 1440
const isClock = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
const isDuration = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= pilotMaxDuration
const asObject = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}

export function readPilotTiming(trip: Trip, value: unknown): PilotTiming | undefined {
  const { departure, stops } = asObject(value)
  if (!isClock(departure) || !Array.isArray(stops) || stops.length !== trip.stops.length) return
  const legs: PilotTiming['stops'] = []
  for (const [index, candidate] of stops.entries()) {
    const { id, travel, load } = asObject(candidate)
    if (id !== trip.stops[index].id || !isDuration(travel) || !isDuration(load)) return
    legs.push({ id: trip.stops[index].id, travel, load })
  }
  return { departure, stops: legs }
}

export function pilotTimingFromDraft(trip: Trip, draft: PilotTimingDraft) {
  const minutes = (value?: string) => value?.trim() ? Number(value) : undefined
  return readPilotTiming(trip, {
    departure: draft.departure,
    stops: trip.stops.map(({ id }) => ({ id, travel: minutes(draft.stops[id]?.travel), load: minutes(draft.stops[id]?.load) })),
  })
}

function clockMinutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

export function pilotClock(minutes: number) {
  const day = Math.floor(minutes / 1440)
  const hours = String(Math.floor((minutes % 1440) / 60)).padStart(2, '0')
  const rest = String(minutes % 60).padStart(2, '0')
  return `${hours}:${rest}${day ? ` (+${day} дн.)` : ''}`
}

export function estimatePilotTiming(trip: Trip, timing: PilotTiming) {
  const [start, end] = trip.window.split('–').map(clockMinutes)
  let ready = clockMinutes(timing.departure)
  return timing.stops.map(({ id, travel, load }) => {
    const arrival = ready + travel
    const loadingStarts = Math.max(arrival, start)
    const finish = loadingStarts + load
    ready = finish
    return { id, arrival, loadingStarts, finish, lateBy: Math.max(0, finish - end) }
  })
}

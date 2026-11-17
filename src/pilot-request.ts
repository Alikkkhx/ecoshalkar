import { windows, type Base, type TimeWindow, type Trip, type Vehicle } from './model.js'
import type { PilotTiming } from './pilot-timing.js'

export type PilotPoint = Pick<Base, 'id' | 'name' | 'x' | 'y'>
export type PilotPlanInput = { assignments: { id: number; point: PilotPoint }[]; vehicle: Vehicle }
export type PilotPlan = { trips: Trip[]; vehicle: Vehicle }
export type PilotRunStatus = 'Запланирована' | 'В процессе' | 'Выполнена'
export type PilotRunFact = { actualKm: number | null; actualVolume: number | null }
export type PilotRun = { id: string; trip: Trip; vehicle: Vehicle; status: PilotRunStatus; timing: PilotTiming | null } & PilotRunFact

export type PilotRequest = {
  id: number
  source: 'telegram' | 'web'
  contact: string | null
  baseName: string
  volume: number
  requestedDate: string
  requestedWindow: TimeWindow
  scheduledDate: string | null
  scheduledWindow: TimeWindow | null
  runId: string | null
  notified: boolean
}

export const pilotPickupDate = (request: PilotRequest) => request.scheduledDate ?? request.requestedDate
export const pilotPickupWindow = (request: PilotRequest) => request.scheduledWindow ?? request.requestedWindow

export const pilotWindows = windows

export function pilotToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  return parts.filter((part) => part.type !== 'literal').map((part) => part.value).join('-')
}

export function validPickupDate(value: string, today = pilotToday()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < today) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value + 'T')
}

export const pickupWindow = (value: string): TimeWindow | undefined =>
  windows.find((window) => window === value.replace(/\s/g, '').replace(/-/g, '–'))

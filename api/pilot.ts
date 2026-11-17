import { randomUUID } from 'node:crypto'
import { pickupWindow, validPickupDate, type PilotPlanInput, type PilotRequest, type PilotRun } from '../src/pilot-request.js'
import { readPilotTiming } from '../src/pilot-timing.js'
import { readPilotDraft, sendPickupNotice } from '../server/pilot-bot.js'
import { planPilotRequests, readPilotPlan, validPilotId, validRunId } from '../server/pilot-plan.js'
import { ensurePilotRuns, json, objectBody, runtimeStore, sameSecret } from '../server/pilot-runtime.js'
import type { PilotStore } from '../server/pilot-store.js'

async function notify(store: PilotStore, bot: string, request: PilotRequest) {
  if (request.notified || request.source === 'web') return request
  const claim = randomUUID()
  const chat = await store.claimNotice(request.id, claim)
  if (!chat) return (await store.get(request.id)) ?? request
  try {
    await sendPickupNotice(bot, chat, `По заявке №${request.id} согласован вывоз: ${request.scheduledDate}, ${request.scheduledWindow}.`)
  } catch {
    await store.finishNotice(request.id, claim, false)
    return request
  }
  await store.finishNotice(request.id, claim, true)
  return { ...request, notified: true }
}

async function notifyRequests(store: PilotStore, bot: string, scheduled: PilotRequest[]) {
  const requests: PilotRequest[] = []
  for (let i = 0; i < scheduled.length; i += 5) {
    requests.push(...await Promise.all(scheduled.slice(i, i + 5).map((row) => notify(store, bot, row))))
  }
  return requests
}

function matchesRun(run: PilotRun, input: PilotPlanInput) {
  const { id, name, capacity, rate } = input.vehicle
  if (run.vehicle.id !== id || run.vehicle.name !== name || run.vehicle.capacity !== capacity || run.vehicle.rate !== rate) return false
  return run.trip.stops.reduce((count, stop) => count + stop.requestIds.length, 0) === input.assignments.length &&
    input.assignments.every(({ id, point }) => run.trip.stops.some((stop) => stop.id === point.id &&
      stop.name === point.name && stop.x === point.x && stop.y === point.y && stop.requestIds.includes(String(id))))
}

function validRequestIds(ids: unknown): ids is number[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= 100 &&
    ids.every(validPilotId) && new Set(ids).size === ids.length
}

function validFact(value: unknown): value is number | null {
  return value === null || typeof value === 'number' && Number.isFinite(value) && value >= 0
}

async function planOrPublish(store: PilotStore, bot: string, body: Record<string, unknown>) {
  const input = readPilotPlan(body.input)
  if (!input) return json({ error: 'Проверьте заявки, точки на схеме и автомобиль.' }, 400)
  const ids = input.assignments.map(({ id }) => id)
  const rows = await store.getRequests(ids)
  const changed = () => json({ error: 'Состав рейса изменился. Обновите список и пересчитайте маршрут.' }, 409)
  if (body.action === 'plan') {
    if (rows.length !== ids.length || rows.some((row) => row.runId)) return changed()
    try {
      return json(planPilotRequests(input, rows))
    } catch (error) {
      const message = error instanceof Error ? error.message.replace('Заявка ЭШ-', 'Заявка №') : 'Проверьте параметры рейса.'
      return json({ error: message }, 400)
    }
  }
  const { runId } = body
  if (!validRunId(runId)) return json({ error: 'Проверьте идентификатор рейса.' }, 400)
  let run = await store.getRun(runId)
  let scheduled: PilotRequest[] = []
  if (!run) {
    if (rows.length !== ids.length || rows.some((row) => row.runId)) return changed()
    let plan
    try {
      plan = planPilotRequests(input, rows)
    } catch {
      return json({ error: 'Пересчитайте рейс по доступным заявкам.' }, 400)
    }
    if (plan.trips.length !== 1) return json({ error: 'Согласуйте каждый рассчитанный рейс отдельно.' }, 400)
    const [trip] = plan.trips
    const timing = body.timing === undefined ? null : readPilotTiming(trip, body.timing)
    if (timing === undefined) return json({ error: 'Сверьте время выезда и остановки с выбранным рейсом.' }, 400)
    scheduled = await store.saveRun(runId, ids, trip, plan.vehicle, timing)
    run = await store.getRun(runId)
  }
  if (!run || !matchesRun(run, input)) return changed()
  if (!scheduled.length) scheduled = await store.getRequests(ids)
  if (scheduled.length !== ids.length || scheduled.some((row) => row.runId !== runId)) return changed()
  return json({ run, requests: await notifyRequests(store, bot, scheduled) })
}

export default {
  async fetch(request: Request) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return json({ error: 'Метод недоступен.' }, 405)
    }
    const key = process.env.PILOT_OPERATOR_KEY
    const bot = process.env.TELEGRAM_BOT_TOKEN
    if (!key || !bot || !process.env.DATABASE_URL) {
      return json({ error: 'Кабинет пилота пока не подключён.' }, 503)
    }
    if (!sameSecret(request.headers.get('authorization'), 'Bearer ' + key)) {
      return json({ error: 'Проверьте ключ доступа перевозчика.' }, 401)
    }

    try {
      const store = runtimeStore()
      if (!store) return json({ error: 'Хранилище недоступно.' }, 503)
      await ensurePilotRuns()
      if (request.method === 'GET') {
        if (new URL(request.url).searchParams.get('view') === 'runs') {
          const [runs, unassigned] = await Promise.all([store.listRuns(), store.listUnassigned()])
          return json({ runs, unassigned })
        }
        return json({ requests: await store.list() })
      }

      const body = objectBody(await request.json().catch(() => null))
      if (body.action === 'createRequest') {
        const draft = readPilotDraft(body)
        if (!validRunId(body.requestKey) || !draft) return json({ error: 'Проверьте базу, объём, дату и интервал.' }, 400)
        const request = await store.registerWeb(body.requestKey, draft)
        return request ? json({ request }, 201) : json({ error: 'Эта отправка уже обработана. Обновите список заявок.' }, 409)
      }
      if (body.action === 'plan' || body.action === 'publishRun') return await planOrPublish(store, bot, body)
      if (body.action === 'deleteRequests') {
        if (!validRequestIds(body.ids)) return json({ error: 'Проверьте выбранные заявки.' }, 400)
        const deleted = await store.deleteRequests(body.ids)
        return deleted.length === body.ids.length ? json({ deleted }) :
          json({ error: 'Удаление доступно для заявок без рейса. Дождитесь окончания отправки уведомлений и обновите список.' }, 409)
      }
      if (body.action === 'deleteRun') {
        if (!validRunId(body.runId)) return json({ error: 'Проверьте идентификатор рейса.' }, 400)
        const status = await store.deleteRun(body.runId)
        return status ? json({ status }) : json({ error: 'Удалить можно запланированный или завершённый рейс. Обновите журнал.' }, 409)
      }
      if (body.action === 'progressRun') {
        const { runId, status, actualKm = null, actualVolume = null } = body
        if (!validRunId(runId) || (status !== 'В процессе' && status !== 'Выполнена')) {
          return json({ error: 'Проверьте рейс и статус.' }, 400)
        }
        if (!validFact(actualKm) || !validFact(actualVolume) ||
            (status === 'В процессе' && (actualKm !== null || actualVolume !== null))) {
          return json({ error: 'Укажите неотрицательный пробег и объём или оставьте поля пустыми.' }, 400)
        }
        const run = await store.progressRun(runId, status, { actualKm, actualVolume })
        return run ? json({ run }) : json({ error: 'Статус изменился. Обновите список рейсов.' }, 409)
      }
      const { id, ids, date, window } = body
      const slot = typeof window === 'string' ? pickupWindow(window) : undefined
      if (typeof date !== 'string' || !slot) {
        return json({ error: 'Проверьте заявку, дату и интервал.' }, 400)
      }
      if (ids !== undefined) {
        if (!validRequestIds(ids) || !validPickupDate(date)) {
          return json({ error: 'Проверьте выбранные заявки и дату рейса.' }, 400)
        }
        const scheduled = await store.scheduleTrip(ids, date, slot)
        if (scheduled.length !== ids.length) {
          return json({ error: 'Состав рейса изменился. Обновите список и пересчитайте маршрут.' }, 409)
        }
        return json({ requests: await notifyRequests(store, bot, scheduled) })
      }
      if (!validPilotId(id)) return json({ error: 'Проверьте номер заявки.' }, 400)
      // An existing schedule can be re-notified after its date has passed. A new one must be current.
      const existing = await store.get(id)
      if (!existing) return json({ error: 'Заявка не найдена.' }, 404)
      if (existing.scheduledDate && (date !== existing.scheduledDate || slot !== existing.scheduledWindow)) {
        return json({ error: 'У заявки уже согласовано другое время. Обновите список.' }, 409)
      }
      if (!existing.scheduledDate && !validPickupDate(date)) {
        return json({ error: 'Укажите сегодняшнюю или будущую дату.' }, 400)
      }
      const scheduled = await store.schedule(id, date, slot)
      if (!scheduled) return json({ error: 'У заявки уже согласовано другое время. Обновите список.' }, 409)
      return json({ request: await notify(store, bot, scheduled) })
    } catch {
      console.error('Pilot request could not be processed')
      return json({ error: 'Кабинет временно недоступен. Попробуйте ещё раз.' }, 503)
    }
  },
}

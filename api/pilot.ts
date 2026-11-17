import { randomUUID } from 'node:crypto'
import { pickupWindow, validPickupDate, type PilotRequest } from '../src/pilot-request.js'
import { sendPickupNotice } from '../server/pilot-bot.js'
import { json, objectBody, runtimeStore, sameSecret } from '../server/pilot-runtime.js'
import type { PilotStore } from '../server/pilot-store.js'

function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647
}

async function notify(store: PilotStore, bot: string, request: PilotRequest) {
  if (request.notified) return request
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
      if (request.method === 'GET') return json({ requests: await store.list() })

      const { id, ids, date, window } = objectBody(await request.json().catch(() => null))
      const slot = typeof window === 'string' ? pickupWindow(window) : undefined
      if (typeof date !== 'string' || !slot) {
        return json({ error: 'Проверьте заявку, дату и интервал.' }, 400)
      }
      if (ids !== undefined) {
        if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 ||
            !ids.every(validId) || new Set(ids).size !== ids.length || !validPickupDate(date)) {
          return json({ error: 'Проверьте выбранные заявки и дату рейса.' }, 400)
        }
        const scheduled = await store.scheduleTrip(ids, date, slot)
        if (scheduled.length !== ids.length) {
          return json({ error: 'Состав рейса изменился. Обновите список и пересчитайте маршрут.' }, 409)
        }
        const requests: PilotRequest[] = []
        for (let i = 0; i < scheduled.length; i += 5) {
          requests.push(...await Promise.all(scheduled.slice(i, i + 5).map((row) => notify(store, bot, row))))
        }
        return json({ requests })
      }
      if (!validId(id)) return json({ error: 'Проверьте номер заявки.' }, 400)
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

import { randomUUID } from 'node:crypto'
import { pickupWindow, validPickupDate } from '../src/pilot-request.js'
import { sendPickupNotice } from '../server/pilot-bot.js'
import { json, objectBody, runtimeStore, sameSecret } from '../server/pilot-runtime.js'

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

      const { id, date, window } = objectBody(await request.json().catch(() => null))
      const slot = typeof window === 'string' ? pickupWindow(window) : undefined
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || id > 2147483647 ||
          typeof date !== 'string' || !slot) {
        return json({ error: 'Проверьте заявку, дату и интервал.' }, 400)
      }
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
      if (scheduled.notified) return json({ request: scheduled })

      const claim = randomUUID()
      const chat = await store.claimNotice(id, claim)
      if (!chat) return json({ request: await store.get(id) ?? scheduled })
      try {
        await sendPickupNotice(bot, chat, `По заявке №${id} согласован вывоз: ${date}, ${slot}.`)
      } catch {
        await store.finishNotice(id, claim, false)
        return json({ request: scheduled })
      }
      await store.finishNotice(id, claim, true)
      return json({ request: { ...scheduled, notified: true } })
    } catch {
      console.error('Pilot request could not be processed')
      return json({ error: 'Кабинет временно недоступен. Попробуйте ещё раз.' }, 503)
    }
  },
}

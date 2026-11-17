import { telegramApi, telegramReply } from '../server/pilot-bot.js'
import { json, migratePilot, objectBody, runtimeStore, sameSecret } from '../server/pilot-runtime.js'

export default {
  async fetch(request: Request) {
    if (request.method !== 'POST' && request.method !== 'PUT') return json({ error: 'Метод недоступен.' }, 405)
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET
    const token = process.env.TELEGRAM_BOT_TOKEN
    if (!secret || !process.env.DATABASE_URL || !token) {
      return json({ error: 'Бот ещё не подключён.' }, 503)
    }
    if (request.method === 'PUT') {
      if (!sameSecret(request.headers.get('authorization'), 'Bearer ' + secret)) {
        return json({ error: 'Нет доступа.' }, 403)
      }
      const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
      if (!domain || !/^[a-z0-9.-]+$/i.test(domain)) return json({ error: 'Не настроен публичный адрес.' }, 503)
      const url = `https://${domain}/api/telegram`
      try {
        const bot = objectBody(await telegramApi(token, 'getMe'))
        await migratePilot()
        await telegramApi(token, 'setWebhook', { url, secret_token: secret, allowed_updates: ['message'] })
        const webhook = objectBody(await telegramApi(token, 'getWebhookInfo'))
        if (webhook.url !== url) return json({ error: 'Telegram не подтвердил вызов Vercel.' }, 503)
        return json({ username: bot.username, webhook: url })
      } catch {
        console.error('Telegram setup failed')
        return json({ error: 'Не удалось подключить базу или Telegram. Проверьте настройки.' }, 503)
      }
    }
    if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'), secret)) {
      return json({ error: 'Нет доступа.' }, 403)
    }

    try {
      const body = await request.json().catch(() => null)
      if (!body) return json({ error: 'Некорректное сообщение.' }, 400)
      const store = runtimeStore()
      if (!store) return json({ error: 'Хранилище недоступно.' }, 503)
      const reply = await telegramReply(body, store)
      return json(reply ?? { ok: true })
    } catch {
      console.error('Telegram request could not be processed')
      return json({ error: 'Не удалось обработать заявку.' }, 503)
    }
  },
}

import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { readPilotDraft } from '../server/pilot-bot.js'
import { validRunId } from '../server/pilot-plan.js'
import { ensurePilotRuns, json, objectBody, runtimeStore } from '../server/pilot-runtime.js'

export default {
  async fetch(request: Request) {
    if (request.method !== 'POST') return json({ error: 'Метод недоступен.' }, 405)
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'Проверьте данные заявки.' }, 415)
    }
    const secret = process.env.PILOT_OPERATOR_KEY
    const store = runtimeStore()
    if (!secret || !store) return json({ error: 'Подача заявок временно недоступна.' }, 503)

    try {
      const body = await request.text()
      if (body.length > 4096) return json({ error: 'Данные заявки слишком длинные.' }, 413)
      let value: unknown
      try { value = JSON.parse(body) } catch { return json({ error: 'Проверьте данные заявки.' }, 400) }
      const payload = objectBody(value)
      const draft = readPilotDraft(payload)
      const { requestKey, contact: suppliedContact = '' } = payload
      if (!validRunId(requestKey) || !draft || typeof suppliedContact !== 'string' ||
          suppliedContact.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(suppliedContact)) {
        return json({ error: 'Проверьте название базы, объём, дату, интервал и контакт.' }, 400)
      }
      const contact = suppliedContact.trim() || null
      const ip = request.headers.get('x-vercel-forwarded-for')?.trim() ?? ''
      const sender = createHmac('sha256', secret).update('pilot-web:' + (isIP(ip) ? ip : 'unknown')).digest('hex')
      await ensurePilotRuns()
      const receipt = await store.findWebReceipt(requestKey, draft, contact)
      if (receipt) return json({ id: receipt }, 201)
      if (!await store.takePublicSlot(sender)) {
        return json({ error: 'Слишком много заявок за короткое время. Попробуйте через 15 минут.' }, 429)
      }
      const saved = await store.registerWeb(requestKey, draft, contact)
      return saved ? json({ id: saved.id }, 201) : json({ error: 'Эта отправка уже обработана.' }, 409)
    } catch {
      console.error('Public pilot request could not be processed')
      return json({ error: 'Подача заявок временно недоступна. Попробуйте ещё раз.' }, 503)
    }
  },
}

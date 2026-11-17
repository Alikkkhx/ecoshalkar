import { pilotToday, pilotWindows, pickupWindow, validPickupDate } from '../src/pilot-request.js'
import { objectBody } from './pilot-runtime.js'
import type { PilotDraft, PilotStore } from './pilot-store.js'

const newRequest = 'Подать заявку'
const keyboard = { keyboard: [[{ text: newRequest }]], resize_keyboard: true, is_persistent: true }
const instruction = () => [
  'Отправьте заявку одним сообщением в формате:',
  'Название базы | Объём в м³ | Дата | Интервал',
  '',
  `Пример: Кедровый мыс | 2,5 | ${pilotToday(new Date(Date.now() + 86400000))} | 08:00-11:00`,
  `Интервалы: ${pilotWindows.join(', ')}. Дата по местному времени Казахстана.`,
].join('\n')

export function readPilotDraft(payload: unknown): PilotDraft | null {
  const { baseName: name, volume, date, window: interval } = objectBody(payload)
  if (typeof name !== 'string' || typeof volume !== 'number' ||
      typeof date !== 'string' || typeof interval !== 'string') return null
  const baseName = name.trim()
  const window = pickupWindow(interval)
  const tenths = Math.round(volume * 10)
  if (baseName.length < 2 || baseName.length > 70 || /[\u0000-\u001f\u007f]/.test(baseName) ||
      !Number.isFinite(volume) || volume < .1 || volume > 100 || Math.abs(volume * 10 - tenths) > 1e-8 ||
      !validPickupDate(date) || !window) return null
  return { baseName, volumeTenths: tenths, date, window }
}

export function parsePilotDraft(text: string): PilotDraft | null {
  const parts = text.split('|').map((part) => part.trim())
  if (parts.length !== 4) return null
  const [baseName, volume, date, window] = parts
  if (!/^\d{1,3}(?:[.,]\d)?$/.test(volume)) return null
  return readPilotDraft({ baseName, volume: Number(volume.replace(',', '.')), date, window })
}

export async function telegramReply(update: unknown, store: Pick<PilotStore, 'register'>) {
  const payload = objectBody(update)
  const message = objectBody(payload.message)
  const chat = objectBody(message.chat)
  const updateId = payload.update_id
  if (chat.type !== 'private' || typeof chat.id !== 'number' || !Number.isSafeInteger(chat.id) || chat.id <= 0 ||
      typeof updateId !== 'number' || !Number.isSafeInteger(updateId) || updateId < 0 || typeof message.text !== 'string') return null

  const text = message.text.trim()
  let reply: string
  if (/^\/start(?:\s|$)/.test(text)) {
    reply = 'EcoShalkar принимает заявки на вывоз отходов. Нажмите «Подать заявку». После согласования мы пришлём дату и интервал вывоза.'
  } else if (text === newRequest || text === '/new' || text === '/help') {
    reply = instruction()
  } else {
    const draft = parsePilotDraft(text)
    if (!draft) {
      reply = 'Проверьте название, объём от 0,1 до 100 м³, дату и интервал.\n\n' + instruction()
    } else {
      const id = await store.register(updateId, chat.id, draft)
      reply = `Заявка №${id} принята. База «${draft.baseName}», ${draft.date}, ${draft.window}. Сообщим, когда диспетчер согласует вывоз.`
    }
  }
  return { method: 'sendMessage', chat_id: chat.id, text: reply, reply_markup: keyboard }
}

export async function sendPickupNotice(token: string, chat: string, text: string) {
  await telegramApi(token, 'sendMessage', { chat_id: chat, text })
}

export async function telegramApi(token: string, method: 'sendMessage' | 'getMe' | 'setWebhook' | 'getWebhookInfo', data: object = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(7000),
  })
  const body = objectBody(await res.json())
  if (!res.ok || body.ok !== true) throw new Error('Telegram API call failed')
  return body.result
}

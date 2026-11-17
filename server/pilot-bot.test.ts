import { describe, expect, it, vi } from 'vitest'
import { pilotToday, validPickupDate } from '../src/pilot-request.js'
import { parsePilotDraft, telegramReply } from './pilot-bot.js'
import type { PilotStore } from './pilot-store.js'

const date = pilotToday()
const update = (text: string, type = 'private') => ({ update_id: 42, message: { chat: { id: 19, type }, text } })

describe('Заявка из Telegram', () => {
  it('принимает дробный объём и нормализует интервалы', () => {
    expect(parsePilotDraft(`Лесной мыс | 2,5 | ${date} | 08:00-11:00`)).toEqual({
      baseName: 'Лесной мыс', volumeTenths: 25, date, window: '08:00–11:00',
    })
  })

  it('не принимает прошедшую дату, неправильные объём и интервал', () => {
    expect(validPickupDate('2031-02-29', '2031-01-01')).toBe(false)
    expect(parsePilotDraft('Лесной мыс | 2.5 | 2000-01-01 | 08:00-11:00')).toBeNull()
    expect(parsePilotDraft(`Лесной мыс | 0,05 | ${date} | 08:00-11:00`)).toBeNull()
    expect(parsePilotDraft(`Лесной мыс | 2,5 | ${date} | 06:00-08:00`)).toBeNull()
  })

  it('передаёт идентификатор обновления в хранилище и игнорирует групповые чаты', async () => {
    const register = vi.fn(async () => 7)
    const store: PilotStore = {
      register, list: vi.fn(), get: vi.fn(), schedule: vi.fn(), scheduleTrip: vi.fn(), claimNotice: vi.fn(), finishNotice: vi.fn(),
    }
    const message = `Лесной мыс | 2,5 | ${date} | 08:00-11:00`
    expect(await telegramReply(update(message, 'group'), store)).toBeNull()
    expect(register).not.toHaveBeenCalled()
    expect(await telegramReply(update(message), store)).toMatchObject({ chat_id: 19, text: expect.stringContaining('№7 принята') })
    expect(register).toHaveBeenCalledWith(42, 19, expect.objectContaining({ volumeTenths: 25 }))
  })
})

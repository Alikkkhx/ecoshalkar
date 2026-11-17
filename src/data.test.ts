import { describe, expect, it, vi } from 'vitest'
import { isDemoData, loadDemo, makeDemo } from './data'

describe('Локальное состояние', () => {
  it('принимает исходное и пустое состояние', () => {
    expect(isDemoData(makeDemo())).toBe(true)
    expect(isDemoData({ bases: [], requests: [], runs: [], vehicles: [] })).toBe(true)
  })

  it('отвергает старый формат без рейсов и неверные поля', () => {
    const data = makeDemo()
    const { bases, requests, vehicles } = data
    expect(isDemoData({ bases, requests, vehicles })).toBe(false)
    expect(isDemoData({ ...data, requests: [{ ...requests[0], date: '2026-02-31' }] })).toBe(false)
    expect(isDemoData({ ...data, requests: [{ ...requests[0], volume: -1 }] })).toBe(false)
    expect(isDemoData({ ...data, runs: [{ ...data.runs[0], stops: [null] }] })).toBe(false)
  })

  it('восстанавливает демо при битом JSON или недоступном хранилище', () => {
    try {
      vi.stubGlobal('localStorage', { getItem: () => '{' })
      const corrupted = loadDemo()
      expect(corrupted.warning).toContain('исходный демосценарий')
      expect(corrupted.data.requests).toHaveLength(12)

      vi.stubGlobal('localStorage', { getItem: () => { throw new Error('Storage unavailable') } })
      const inaccessible = loadDemo()
      expect(inaccessible.warning).toContain('исходный демосценарий')
      expect(inaccessible.data.bases).toHaveLength(7)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('загружает изменённую рабочую копию', () => {
    const data = makeDemo()
    data.bases[0].name = 'Новая тестовая база'
    try {
      vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(data) })
      expect(loadDemo()).toEqual({ data, warning: '' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

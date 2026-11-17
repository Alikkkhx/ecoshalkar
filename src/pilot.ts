import type { Trip } from './model'
import { cost, volumeUnits } from './optimizer'

export const pilotStages = [
  { period: 'Ноябрь–декабрь 2026', title: 'Интервью и исходные рейсы', description: 'Собрать обезличенные данные о пробеге, объёме и расходах. Выяснить, какие заявки перевозчик уже объединяет.' },
  { period: 'Январь–февраль 2027', title: 'Подготовка пилота', description: 'Согласовать пункт приёма, допустимость совместного вывоза, дорожные расстояния и тариф.' },
  { period: 'Март–апрель 2027', title: 'Подготовка к работе на реальных данных', description: 'Подключить общий журнал для участников, учесть время в дороге, загрузки и занятость автомобиля.' },
  { period: 'Май–июнь 2027', title: 'Полевой пилот', description: 'Цель — 5 и более баз, 1–2 перевозчика и не менее 10 реальных заявок. Сравнить показатели до и после.' },
]

export const pilotMetrics = [
  ['Пробег на 1 м³', 'Общий пробег ÷ вывезенный объём'],
  ['Загрузка машины', 'Вывезенный объём ÷ вместимость'],
  ['Стоимость на базу', 'Фактические расходы по согласованным правилам'],
  ['Выполнение в срок', 'Выполненные в согласованный срок заявки ÷ все заявки со сроком в периоде'],
]

export function tripShares(trip: Trip, rate: number) {
  const budget = Math.round(cost(trip.km, rate))
  const total = volumeUnits(trip.volume)
  const rows = trip.stops.map((stop, index) => {
    const amount = budget * volumeUnits(stop.volume) / total
    return { stop, index, amount: Math.floor(amount), remainder: amount % 1 }
  })
  const leftover = budget - rows.reduce((sum, row) => sum + row.amount, 0)
  const remainderOrder = [...rows].sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  for (const row of remainderOrder.slice(0, leftover)) row.amount++
  return rows
}

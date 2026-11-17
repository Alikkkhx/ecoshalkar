import { createHash, timingSafeEqual } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import schema from './pilot-schema.js'
import { pilotStore } from './pilot-store.js'

export function runtimeStore() {
  const url = process.env.DATABASE_URL
  if (!url) return null
  const sql = neon(url)
  return pilotStore((statement, parameters) => sql.query(statement, parameters))
}

export async function migratePilot() {
  const sql = neon(process.env.DATABASE_URL!)
  await sql.transaction(schema.map((statement) => sql.query(statement)))
}

export const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })

export function sameSecret(given: string | null, expected: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return given !== null && timingSafeEqual(digest(given), digest(expected))
}

export const objectBody = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}

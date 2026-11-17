import { createHash, timingSafeEqual } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import schema, { runSchema } from './pilot-schema.js'
import { pilotStore } from './pilot-store.js'

export function runtimeStore() {
  const url = process.env.DATABASE_URL
  if (!url) return null
  const sql = neon(url)
  return pilotStore((statement, parameters) => sql.query(statement, parameters))
}

export async function migratePilot() {
  const sql = neon(process.env.DATABASE_URL!)
  await sql.transaction([
    sql.query('SELECT pg_advisory_xact_lock(491725821)'),
    ...[...schema, ...runSchema].map((statement) => sql.query(statement)),
  ])
}

let runMigration: Promise<void> | undefined

export function ensurePilotRuns() {
  runMigration ??= (async () => {
    const sql = neon(process.env.DATABASE_URL!)
    const [version] = await sql`
      SELECT EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'ecoshalkar' AND table_name = 'pilot_run' AND column_name = 'timing')
      AND EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'ecoshalkar' AND table_name = 'pilot_request' AND column_name = 'deleted_at')
      AND to_regclass('ecoshalkar.pilot_web_request') IS NOT NULL AS ready
    `
    if (!version.ready) await migratePilot()
  })().catch((error) => {
    runMigration = undefined
    throw error
  })
  return runMigration
}

export const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })

export function sameSecret(given: string | null, expected: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return given !== null && timingSafeEqual(digest(given), digest(expected))
}

export const objectBody = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}

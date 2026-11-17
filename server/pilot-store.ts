import type { PilotRequest, PilotRun, PilotRunFact } from '../src/pilot-request.js'
import type { TimeWindow } from '../src/model.js'

export type PilotDraft = {
  baseName: string
  volumeTenths: number
  date: string
  window: TimeWindow
}

export type Query = (statement: string, parameters?: unknown[]) => Promise<Record<string, unknown>[]>
const fields = `
  id, base_name AS "baseName", volume_tenths::float8 / 10 AS volume,
  requested_date::text AS "requestedDate", requested_window AS "requestedWindow",
  scheduled_date::text AS "scheduledDate", scheduled_window AS "scheduledWindow",
  pilot_run_id AS "runId",
  CASE WHEN telegram_chat_id IS NULL THEN 'web' ELSE 'telegram' END AS source,
  web_contact AS contact,
  notice_sent_at IS NOT NULL AS notified
`
const runFields = `id, trip, vehicle, status, timing, actual_km AS "actualKm", actual_volume AS "actualVolume"`

export function pilotStore(query: Query) {
  async function register(updateId: number, chatId: number, draft: PilotDraft) {
    const [row] = await query(`
      INSERT INTO ecoshalkar.pilot_request
        (telegram_update_id, telegram_chat_id, base_name, volume_tenths, requested_date, requested_window)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (telegram_update_id) DO UPDATE SET telegram_update_id = EXCLUDED.telegram_update_id
      RETURNING id
    `, [updateId, chatId, draft.baseName, draft.volumeTenths, draft.date, draft.window])
    return Number(row.id)
  }

  async function registerWeb(key: string, draft: PilotDraft, contact: string | null = null) {
    const [row] = await query(`
      INSERT INTO ecoshalkar.pilot_request
        (web_request_id, base_name, volume_tenths, requested_date, requested_window, web_contact)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (web_request_id) DO UPDATE SET web_request_id = EXCLUDED.web_request_id
      WHERE pilot_request.deleted_at IS NULL AND pilot_request.base_name = EXCLUDED.base_name
        AND pilot_request.volume_tenths = EXCLUDED.volume_tenths
        AND pilot_request.requested_date = EXCLUDED.requested_date
        AND pilot_request.requested_window = EXCLUDED.requested_window
        AND pilot_request.web_contact IS NOT DISTINCT FROM EXCLUDED.web_contact
      RETURNING ${fields}
    `, [key, draft.baseName, draft.volumeTenths, draft.date, draft.window, contact])
    return row as PilotRequest | undefined
  }

  async function findWebReceipt(key: string, draft: PilotDraft, contact: string | null) {
    const [row] = await query(`
      SELECT id FROM ecoshalkar.pilot_request WHERE web_request_id = $1 AND deleted_at IS NULL
        AND base_name = $2 AND volume_tenths = $3 AND requested_date = $4 AND requested_window = $5
        AND web_contact IS NOT DISTINCT FROM $6
    `, [key, draft.baseName, draft.volumeTenths, draft.date, draft.window, contact])
    return row ? Number(row.id) : undefined
  }

  async function takePublicSlot(sender: string) {
    const [row] = await query(`
      INSERT INTO ecoshalkar.pilot_web_quota (sender, bucket, used)
      VALUES ($1, floor(extract(epoch from now()) / 900)::bigint, 1)
      ON CONFLICT (sender) DO UPDATE SET bucket = EXCLUDED.bucket,
        used = CASE WHEN pilot_web_quota.bucket < EXCLUDED.bucket THEN 1 ELSE pilot_web_quota.used + 1 END
      WHERE pilot_web_quota.bucket < EXCLUDED.bucket OR pilot_web_quota.used < 10
      RETURNING used
    `, [sender])
    return Boolean(row)
  }

  async function list() {
    return await query(`
      SELECT ${fields} FROM ecoshalkar.pilot_request WHERE deleted_at IS NULL ORDER BY id DESC LIMIT 100
    `) as unknown as PilotRequest[]
  }

  async function get(id: number) {
    const [row] = await query(`
      SELECT ${fields} FROM ecoshalkar.pilot_request WHERE id = $1 AND deleted_at IS NULL
    `, [id])
    return row as PilotRequest | undefined
  }

  async function getRequests(ids: number[]) {
    return await query(`
      SELECT ${fields} FROM ecoshalkar.pilot_request WHERE id = ANY($1::int[]) AND deleted_at IS NULL
    `, [ids]) as unknown as PilotRequest[]
  }

  async function getRun(id: string) {
    const [row] = await query(`
      SELECT ${runFields} FROM ecoshalkar.pilot_run WHERE id = $1 AND deleted_at IS NULL
    `, [id])
    return row as PilotRun | undefined
  }

  async function listRuns() {
    return await query(`
      SELECT ${runFields} FROM ecoshalkar.pilot_run
      WHERE deleted_at IS NULL
      ORDER BY (status = 'Выполнена'), pickup_date DESC, created_at DESC LIMIT 100
    `) as unknown as PilotRun[]
  }

  async function listUnassigned() {
    return await query(`
      SELECT ${fields} FROM ecoshalkar.pilot_request
      WHERE scheduled_date IS NOT NULL AND pilot_run_id IS NULL AND deleted_at IS NULL
      ORDER BY scheduled_date DESC, id DESC LIMIT 100
    `) as unknown as PilotRequest[]
  }

  async function progressRun(id: string, status: 'В процессе' | 'Выполнена', fact: PilotRunFact) {
    const previous = status === 'В процессе' ? 'Запланирована' : 'В процессе'
    const [row] = await query(`
      UPDATE ecoshalkar.pilot_run SET status = $2,
        actual_km = CASE WHEN $2 = 'Выполнена' AND status = 'В процессе' THEN $4 ELSE actual_km END,
        actual_volume = CASE WHEN $2 = 'Выполнена' AND status = 'В процессе' THEN $5 ELSE actual_volume END
      WHERE id = $1 AND deleted_at IS NULL AND status IN ($3, $2)
      RETURNING ${runFields}
    `, [id, status, previous, fact.actualKm, fact.actualVolume])
    return row as PilotRun | undefined
  }

  async function deleteRun(id: string) {
    const [row] = await query(`
      WITH removed AS (
        UPDATE ecoshalkar.pilot_run SET deleted_at = COALESCE(deleted_at, now())
        WHERE id = $1 AND status IN ('Запланирована', 'Выполнена')
        RETURNING id, status
      ), released AS (
        UPDATE ecoshalkar.pilot_request SET pilot_run_id = NULL
        WHERE pilot_run_id IN (SELECT id FROM removed WHERE status = 'Запланирована')
        RETURNING id
      )
      SELECT status FROM removed
    `, [id])
    return row?.status as 'Запланирована' | 'Выполнена' | undefined
  }

  async function deleteRequests(ids: number[]) {
    return (await query(`
      WITH eligible AS MATERIALIZED (
        SELECT id FROM ecoshalkar.pilot_request
        WHERE id = ANY($1::int[]) AND pilot_run_id IS NULL
          AND (notice_claim_until IS NULL OR notice_claim_until <= now())
        ORDER BY id FOR UPDATE
      )
      UPDATE ecoshalkar.pilot_request SET deleted_at = COALESCE(deleted_at, now())
      WHERE id IN (SELECT id FROM eligible)
        AND (SELECT count(*) FROM eligible) = cardinality($1::int[])
      RETURNING id
    `, [ids])).map((row) => Number(row.id))
  }

  async function saveRun(id: string, ids: number[], trip: PilotRun['trip'], vehicle: PilotRun['vehicle'], timing: PilotRun['timing']) {
    return await query(`
      WITH eligible AS MATERIALIZED (
        SELECT id FROM ecoshalkar.pilot_request
        WHERE id = ANY($1::int[]) AND COALESCE(scheduled_date, requested_date) = $2
          AND COALESCE(scheduled_window, requested_window) = $3 AND pilot_run_id IS NULL AND deleted_at IS NULL
        ORDER BY id FOR UPDATE
      ), created AS (
        INSERT INTO ecoshalkar.pilot_run (id, pickup_date, trip, vehicle, timing)
        SELECT $4, $2, $5, $6, $7 WHERE (SELECT count(*) FROM eligible) = cardinality($1::int[])
        ON CONFLICT (id) DO NOTHING
        RETURNING id
      )
      UPDATE ecoshalkar.pilot_request
      SET scheduled_date = $2, scheduled_window = $3, pilot_run_id = (SELECT id FROM created)
      WHERE id IN (SELECT id FROM eligible) AND EXISTS (SELECT 1 FROM created)
      RETURNING ${fields}
    `, [ids, trip.date, trip.window, id, JSON.stringify(trip), JSON.stringify(vehicle), timing ? JSON.stringify(timing) : null]) as unknown as PilotRequest[]
  }

  async function schedule(id: number, date: string, window: TimeWindow) {
    const [row] = await query(`
      UPDATE ecoshalkar.pilot_request
      SET scheduled_date = $2, scheduled_window = $3
      WHERE id = $1 AND deleted_at IS NULL AND (scheduled_date IS NULL OR (scheduled_date = $2 AND scheduled_window = $3))
      RETURNING ${fields}
    `, [id, date, window])
    return row as PilotRequest | undefined
  }

  async function scheduleTrip(ids: number[], date: string, window: TimeWindow) {
    return await query(`
      WITH eligible AS MATERIALIZED (
        SELECT id FROM ecoshalkar.pilot_request
        WHERE id = ANY($1::int[]) AND requested_date = $2 AND requested_window = $3 AND deleted_at IS NULL
          AND (scheduled_date IS NULL OR (scheduled_date = $2 AND scheduled_window = $3))
        ORDER BY id FOR UPDATE
      )
      UPDATE ecoshalkar.pilot_request
      SET scheduled_date = $2, scheduled_window = $3
      WHERE id IN (SELECT id FROM eligible)
        AND (SELECT count(*) FROM eligible) = cardinality($1::int[])
      RETURNING ${fields}
    `, [ids, date, window]) as unknown as PilotRequest[]
  }

  async function claimNotice(id: number, claim: string) {
    const [row] = await query(`
      UPDATE ecoshalkar.pilot_request
      SET notice_claim = $2, notice_claim_until = now() + interval '2 minutes'
      WHERE id = $1 AND scheduled_date IS NOT NULL AND notice_sent_at IS NULL AND deleted_at IS NULL
        AND telegram_chat_id IS NOT NULL
        AND (notice_claim IS NULL OR notice_claim_until < now())
      RETURNING telegram_chat_id::text AS chat
    `, [id, claim])
    return row ? String(row.chat) : null
  }

  async function finishNotice(id: number, claim: string, delivered: boolean) {
    await query(`
      UPDATE ecoshalkar.pilot_request
      SET notice_claim = NULL, notice_claim_until = NULL,
          notice_sent_at = CASE WHEN $3 THEN now() ELSE notice_sent_at END
      WHERE id = $1 AND notice_claim = $2
    `, [id, claim, delivered])
  }

  return { register, registerWeb, findWebReceipt, takePublicSlot, list, get, getRequests, getRun, listRuns, listUnassigned, progressRun, deleteRun, deleteRequests, saveRun, schedule, scheduleTrip, claimNotice, finishNotice }
}

export type PilotStore = ReturnType<typeof pilotStore>

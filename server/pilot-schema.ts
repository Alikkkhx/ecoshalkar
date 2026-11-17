const schema = [
  'CREATE SCHEMA IF NOT EXISTS ecoshalkar',
  `CREATE TABLE IF NOT EXISTS ecoshalkar.pilot_request (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    telegram_update_id bigint NOT NULL UNIQUE,
    telegram_chat_id bigint NOT NULL,
    base_name text NOT NULL CHECK (char_length(base_name) BETWEEN 2 AND 70),
    volume_tenths integer NOT NULL CHECK (volume_tenths BETWEEN 1 AND 1000),
    requested_date date NOT NULL,
    requested_window text NOT NULL,
    scheduled_date date,
    scheduled_window text,
    notice_sent_at timestamptz,
    notice_claim uuid,
    notice_claim_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((scheduled_date IS NULL) = (scheduled_window IS NULL))
  )`,
  `ALTER TABLE ecoshalkar.pilot_request ADD COLUMN IF NOT EXISTS deleted_at timestamptz`,
  `ALTER TABLE ecoshalkar.pilot_request
    ALTER COLUMN telegram_update_id DROP NOT NULL,
    ALTER COLUMN telegram_chat_id DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS web_request_id uuid`,
  `CREATE UNIQUE INDEX IF NOT EXISTS pilot_web_request ON ecoshalkar.pilot_request(web_request_id)`,
  `ALTER TABLE ecoshalkar.pilot_request ADD COLUMN IF NOT EXISTS web_contact text`,
  `CREATE TABLE IF NOT EXISTS ecoshalkar.pilot_web_quota (
    sender text PRIMARY KEY,
    bucket bigint NOT NULL,
    used integer NOT NULL
  )`,
]

export const runSchema = [
  `CREATE TABLE IF NOT EXISTS ecoshalkar.pilot_run (
    id uuid PRIMARY KEY,
    pickup_date date NOT NULL,
    trip jsonb NOT NULL,
    vehicle jsonb NOT NULL,
    status text NOT NULL DEFAULT 'Запланирована' CHECK (status IN ('Запланирована', 'В процессе', 'Выполнена')),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE ecoshalkar.pilot_request ADD COLUMN IF NOT EXISTS pilot_run_id uuid REFERENCES ecoshalkar.pilot_run(id)`,
  `CREATE INDEX IF NOT EXISTS pilot_request_run ON ecoshalkar.pilot_request(pilot_run_id) WHERE pilot_run_id IS NOT NULL`,
  `ALTER TABLE ecoshalkar.pilot_run ADD COLUMN IF NOT EXISTS deleted_at timestamptz`,
  `ALTER TABLE ecoshalkar.pilot_run
    ADD COLUMN IF NOT EXISTS actual_km double precision CHECK (actual_km >= 0),
    ADD COLUMN IF NOT EXISTS actual_volume double precision CHECK (actual_volume >= 0),
    ADD COLUMN IF NOT EXISTS timing jsonb`,
]

export default schema

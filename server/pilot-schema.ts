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
]

export default schema

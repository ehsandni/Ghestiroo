-- Add login phone and invalidate existing sessions after password reset.
ALTER TABLE users ADD COLUMN phone text;
ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX users_phone_unique ON users (phone) WHERE phone IS NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_phone_normalized
  CHECK (phone IS NULL OR phone ~ '^09[0-9]{9}$');

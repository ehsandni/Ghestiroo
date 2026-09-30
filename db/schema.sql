-- Current schema reference. Runtime NEVER executes this file.
-- Update this reference with a NEW reviewed migration; do not edit applied migrations.
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  name text NOT NULL,
  phone text,
  password_hash text NOT NULL,
  session_version integer NOT NULL DEFAULT 0,
  mfa_secret text,
  mfa_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_phone_normalized CHECK (phone IS NULL OR phone ~ '^09[0-9]{9}$'),
  CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email)) AND length(email) > 0),
  CONSTRAINT users_password_hashed CHECK (password_hash LIKE '$argon2id$%'),
  CONSTRAINT users_mfa_enrolled CHECK (NOT mfa_enabled OR mfa_secret IS NOT NULL)
);
CREATE UNIQUE INDEX users_phone_unique ON users (phone) WHERE phone IS NOT NULL;

-- Intern Desk schema (idempotent: safe to run on every sync)

CREATE TABLE IF NOT EXISTS companies (
  id          serial PRIMARY KEY,
  key         text UNIQUE NOT NULL,
  name        text NOT NULL,
  tier        text,
  website     text,
  careers_url text,
  hr_email    text,
  notes       text,
  sources     text[] NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jobs (
  id            serial PRIMARY KEY,
  dedup_key     text UNIQUE NOT NULL,
  primary_source text NOT NULL,
  -- found by the very first sync of its tracker (not shown as "new")
  initial       boolean NOT NULL DEFAULT false,
  company_id    int REFERENCES companies(id),
  company       text NOT NULL,
  title         text NOT NULL,
  locations     text[] NOT NULL DEFAULT '{}',
  countries     text[] NOT NULL DEFAULT '{}',
  category      text NOT NULL DEFAULT 'Other',
  subcategory   text,
  job_type      text NOT NULL DEFAULT 'Other',
  start_period  text,
  start_month   text,
  opens_at      date,
  closes_at     date,
  rolling       boolean,
  apply_url     text,
  requirements  jsonb,
  note          text,
  first_seen    timestamptz NOT NULL DEFAULT now(),
  last_seen     timestamptz NOT NULL DEFAULT now(),
  -- set when no tracker lists the role any more (or every tracker marks it closed)
  closed_at     timestamptz
);
CREATE INDEX IF NOT EXISTS jobs_first_seen ON jobs (first_seen DESC);
CREATE INDEX IF NOT EXISTS jobs_closes_at ON jobs (closes_at);
CREATE INDEX IF NOT EXISTS jobs_company ON jobs (company_id);
CREATE INDEX IF NOT EXISTS jobs_category ON jobs (category);

-- added after the first version
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS start_estimated boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS listings (
  id            serial PRIMARY KEY,
  job_id        int NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  source        text NOT NULL,
  ext_id        text NOT NULL,
  apply_url     text,
  source_url    text,
  source_closed boolean NOT NULL DEFAULT false,
  first_seen    timestamptz NOT NULL DEFAULT now(),
  last_seen     timestamptz NOT NULL DEFAULT now(),
  -- set when a complete sync of this tracker no longer contains the listing
  gone_at       timestamptz,
  UNIQUE (source, ext_id)
);
CREATE INDEX IF NOT EXISTS listings_job ON listings (job_id);
CREATE INDEX IF NOT EXISTS listings_source ON listings (source);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS misses int NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS applications (
  job_id      int PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  stage       text NOT NULL DEFAULT 'new',
  notes       text,
  contact     text,
  follow_up   date,
  applied_at  timestamptz,
  checklist   jsonb NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- every stage change, for the statistics (response rate, time to answer)
CREATE TABLE IF NOT EXISTS stage_events (
  id      serial PRIMARY KEY,
  job_id  int NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  stage   text NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stage_events_job ON stage_events (job_id, at);

-- hidden companies / categories
CREATE TABLE IF NOT EXISTS hidden (
  kind        text NOT NULL CHECK (kind IN ('company', 'category')),
  value       text NOT NULL,
  label       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, value)
);

CREATE TABLE IF NOT EXISTS sync_runs (
  id           serial PRIMARY KEY,
  source       text NOT NULL,
  started_at   timestamptz NOT NULL,
  finished_at  timestamptz,
  ok           boolean NOT NULL DEFAULT false,
  complete     boolean NOT NULL DEFAULT false,
  fetched      int NOT NULL DEFAULT 0,
  new_jobs     int NOT NULL DEFAULT 0,
  gone         int NOT NULL DEFAULT 0,
  info         text,
  error        text
);
CREATE INDEX IF NOT EXISTS sync_runs_source ON sync_runs (source, id DESC);

CREATE TABLE IF NOT EXISTS login_failures (
  ip  text NOT NULL,
  at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_ip ON login_failures (ip, at);

CREATE TABLE IF NOT EXISTS kv (
  key    text PRIMARY KEY,
  value  text
);

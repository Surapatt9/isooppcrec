// ตารางชุดเดียวกับ docs/DATABASE_SCHEMA.md แปลงเป็นชนิดที่ SQLite มี และตารางเฉพาะในเครื่องอีก 4 ตาราง
// uuid และเวลาเก็บเป็นข้อความ, jsonb และ array เก็บเป็นข้อความ JSON, boolean เก็บเป็น 0 หรือ 1
import type { Db } from '../open';

const UTC = '????-??-??T??:??:??.???Z';
const utc = (column: string) => `${column} GLOB '${UTC}'`;
const optionalUtc = (column: string) => `(${column} IS NULL OR ${utc(column)})`;
const oneOf = (column: string, ...values: string[]) => `${column} IN (${values.map((v) => `'${v}'`).join(', ')})`;
const bool = (column: string) => `${column} IN (0, 1)`;
const json = (column: string) => `(${column} IS NULL OR json_valid(${column}))`;
const OWNER = 'user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE';

const TEMPLATE = `
  id TEXT PRIMARY KEY,
  ${OWNER},
  device_id TEXT,
  data_type TEXT NOT NULL,
  value REAL,
  unit TEXT NOT NULL,
  measured_at TEXT NOT NULL CHECK (${utc('measured_at')}),
  measured_end_at TEXT CHECK (${optionalUtc('measured_end_at')}),
  timezone TEXT NOT NULL,
  source_local_time TEXT,
  origin TEXT NOT NULL CHECK (${oneOf('origin', 'device', 'platform', 'manual', 'computed')}),
  source_platform TEXT NOT NULL CHECK (source_platform <> 'strava'),
  connection_method TEXT NOT NULL,
  source_app TEXT,
  source_record_id TEXT,
  source_version INTEGER NOT NULL DEFAULT 1,
  dedupe_key TEXT NOT NULL,
  data_quality TEXT NOT NULL DEFAULT 'unknown' CHECK (${oneOf('data_quality', 'good', 'low', 'invalid', 'unknown')}),
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (${oneOf('validation_status', 'pending', 'valid', 'suspect', 'rejected')}),
  sync_status TEXT NOT NULL DEFAULT 'local_only' CHECK (${oneOf('sync_status', 'local_only', 'pending', 'synced', 'failed')}),
  derived_from TEXT CHECK (${json('derived_from')}),
  imported_at TEXT NOT NULL CHECK (${utc('imported_at')}),
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  updated_at TEXT NOT NULL CHECK (${utc('updated_at')}),
  deleted_at TEXT CHECK (${optionalUtc('deleted_at')})`;

const TEMPLATE_RULES = `
  CHECK (origin <> 'device' OR device_id IS NOT NULL),
  CHECK (origin <> 'computed' OR derived_from IS NOT NULL),
  CHECK (measured_end_at IS NULL OR measured_end_at >= measured_at),
  UNIQUE (user_id, dedupe_key),
  FOREIGN KEY (device_id, user_id) REFERENCES devices (id, user_id)`;

const SCORE_COLUMNS = [
  'formula_version TEXT NOT NULL',
  `contributors TEXT NOT NULL CHECK (${json('contributors')})`,
  `inputs_complete INTEGER NOT NULL CHECK (${bool('inputs_complete')})`,
];

/** คอลัมน์และกฎเฉพาะของแต่ละตาราง ตรงกับ SQL 2 ในเอกสาร */
const RECORDS: Record<string, { columns?: string[]; rules: string[] }> = {
  heart_rate_records: {
    columns: [`context TEXT NOT NULL DEFAULT 'unknown' CHECK (${oneOf('context', 'rest', 'active', 'sleep', 'unknown')})`],
    rules: [
      oneOf('data_type', 'heart_rate', 'resting_heart_rate'),
      "value IS NOT NULL AND value BETWEEN 20 AND 250 AND unit = 'bpm'",
    ],
  },
  hrv_records: {
    columns: [
      `method TEXT NOT NULL CHECK (${oneOf('method', 'sdnn', 'rmssd', 'rr_series', 'vendor_unspecified')})`,
      'window_seconds INTEGER CHECK (window_seconds > 0)',
      `rr_ms TEXT CHECK (${json('rr_ms')})`,
    ],
    rules: [
      "data_type = 'hrv' AND unit = 'ms'",
      `(method = 'rr_series' AND rr_ms IS NOT NULL AND value IS NULL)
       OR (method <> 'rr_series' AND value IS NOT NULL AND value BETWEEN 0 AND 500)`,
    ],
  },
  ecg_records: {
    columns: [
      'sample_rate_hz REAL NOT NULL CHECK (sample_rate_hz > 0)',
      "lead TEXT NOT NULL DEFAULT 'unknown'",
      'duration_seconds REAL NOT NULL CHECK (duration_seconds > 0)',
      `samples_uv TEXT CHECK (${json('samples_uv')})`,
      'avg_hr_bpm REAL CHECK (avg_hr_bpm BETWEEN 20 AND 250)',
      'source_classification TEXT',
    ],
    rules: ["data_type = 'ecg' AND unit = 'uV'", oneOf('origin', 'device', 'platform')],
  },
  sleep_records: {
    columns: [
      'asleep_minutes INTEGER CHECK (asleep_minutes BETWEEN 0 AND 1440)',
      'awake_minutes INTEGER CHECK (awake_minutes BETWEEN 0 AND 1440)',
      `has_stages INTEGER NOT NULL DEFAULT 0 CHECK (${bool('has_stages')})`,
      'source_quality_score REAL',
    ],
    rules: ["data_type = 'sleep_session' AND unit = 'min'", 'measured_end_at IS NOT NULL'],
  },
  activity_records: {
    rules: [
      `(data_type = 'steps' AND unit = 'count')
       OR (data_type = 'distance' AND unit = 'm')
       OR (data_type IN ('active_calories', 'total_calories') AND unit = 'kcal')
       OR (data_type = 'active_minutes' AND unit = 'min')`,
      'value IS NOT NULL AND value >= 0',
    ],
  },
  workout_records: {
    columns: [
      'sport TEXT NOT NULL',
      'duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0)',
      'distance_m REAL CHECK (distance_m >= 0)',
      'active_calories_kcal REAL CHECK (active_calories_kcal >= 0)',
      'avg_hr_bpm REAL',
      'max_hr_bpm REAL',
      `has_route INTEGER NOT NULL DEFAULT 0 CHECK (${bool('has_route')})`,
    ],
    rules: ["data_type = 'workout' AND measured_end_at IS NOT NULL"],
  },
  spo2_records: { rules: ["data_type = 'spo2' AND unit = '%'", 'value IS NOT NULL AND value BETWEEN 50 AND 100'] },
  blood_pressure_records: {
    columns: [
      'systolic REAL NOT NULL CHECK (systolic BETWEEN 50 AND 300)',
      'diastolic REAL NOT NULL CHECK (diastolic BETWEEN 20 AND 200)',
      `method TEXT NOT NULL CHECK (${oneOf('method', 'cuff', 'cuffless_estimate', 'unknown')})`,
    ],
    rules: ["data_type = 'blood_pressure' AND unit = 'mmHg'", 'systolic > diastolic'],
  },
  blood_glucose_records: {
    columns: [
      "meal_context TEXT NOT NULL DEFAULT 'unknown'",
      `specimen TEXT NOT NULL CHECK (${oneOf('specimen', 'capillary_blood', 'interstitial_fluid', 'venous_blood', 'unknown')})`,
    ],
    rules: [
      "data_type = 'blood_glucose' AND unit IN ('mg/dL', 'mmol/L')",
      'value IS NOT NULL AND value > 0',
      "source_platform <> 'majdomo_loop'",
      "origin <> 'computed'",
    ],
  },
  body_metrics: {
    rules: [
      `(data_type = 'weight' AND unit = 'kg')
       OR (data_type = 'height' AND unit = 'cm')
       OR (data_type = 'body_fat' AND unit = '%')
       OR (data_type = 'bmi' AND unit = 'kg/m2')
       OR (data_type IN ('muscle_mass', 'fat_mass', 'lean_mass') AND unit = 'kg')`,
      'value IS NOT NULL AND value > 0',
    ],
  },
  other_vital_records: {
    columns: ['scale_note TEXT'],
    rules: [
      oneOf('data_type', 'stress_vendor_score', 'skin_temperature', 'body_temperature', 'respiratory_rate'),
      'value IS NOT NULL',
    ],
  },
  recovery_records: {
    columns: SCORE_COLUMNS,
    rules: [
      "data_type = 'recovery_score' AND unit = 'score'",
      'value IS NOT NULL AND value BETWEEN 0 AND 100',
      "origin = 'computed'",
    ],
  },
  score_records: {
    columns: SCORE_COLUMNS,
    rules: [
      "data_type IN ('sleep_score', 'health_score') AND unit = 'score'",
      'value IS NOT NULL AND value BETWEEN 0 AND 100',
      "origin = 'computed'",
      "data_type <> 'health_score' OR inputs_complete = 1",
    ],
  },
};

const recordTable = (name: string) => {
  const { columns = [], rules } = RECORDS[name]!;
  const parts = [TEMPLATE, ...columns, ...rules.map((rule) => `CHECK (${rule})`), TEMPLATE_RULES];
  if (name === 'sleep_records') parts.push('UNIQUE (id, user_id)');
  return `
CREATE TABLE ${name} (${parts.join(',\n  ')}) STRICT;
CREATE INDEX ${name}_timeline_idx ON ${name} (user_id, data_type, measured_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX ${name}_device_idx ON ${name} (device_id);`;
};

const ACCOUNT = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (${oneOf('status', 'active', 'deletion_requested')}),
  created_at TEXT NOT NULL CHECK (${utc('created_at')})
) STRICT;

CREATE TABLE user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  display_name TEXT,
  birth_year INTEGER CHECK (birth_year BETWEEN 1900 AND 2100),
  sex_for_calculation TEXT CHECK (${oneOf('sex_for_calculation', 'female', 'male', 'not_specified')}),
  height_cm REAL CHECK (height_cm BETWEEN 50 AND 260),
  timezone TEXT NOT NULL DEFAULT 'Asia/Bangkok',
  updated_at TEXT NOT NULL CHECK (${utc('updated_at')})
) STRICT;

CREATE TABLE user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  source_priority TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(source_priority)),
  goals TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(goals)),
  display TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(display)),
  alert_rules TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(alert_rules)),
  quiet_hours TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(quiet_hours)),
  report_schedule TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(report_schedule)),
  auto_sync_enabled INTEGER NOT NULL DEFAULT 1 CHECK (${bool('auto_sync_enabled')}),
  cloud_sync_enabled INTEGER NOT NULL DEFAULT 0 CHECK (${bool('cloud_sync_enabled')}),
  ai_enabled INTEGER NOT NULL DEFAULT 0 CHECK (${bool('ai_enabled')}),
  updated_at TEXT NOT NULL CHECK (${utc('updated_at')})
) STRICT;

CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  ${OWNER},
  adapter TEXT NOT NULL,
  model_name TEXT,
  advertised_name TEXT,
  hardware_id_hash TEXT NOT NULL,
  device_number TEXT,
  firmware_version TEXT,
  last_battery_percent INTEGER CHECK (last_battery_percent BETWEEN 0 AND 100),
  paired_at TEXT NOT NULL CHECK (${utc('paired_at')}),
  removed_at TEXT CHECK (${optionalUtc('removed_at')}),
  UNIQUE (user_id, hardware_id_hash),
  UNIQUE (id, user_id)
) STRICT;

CREATE TABLE device_capabilities (
  device_id TEXT NOT NULL,
  ${OWNER},
  capability TEXT NOT NULL,
  status TEXT NOT NULL CHECK (${oneOf('status', 'CONFIRMED', 'PARTIALLY_SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN', 'MANUAL_ENTRY')}),
  firmware_version TEXT NOT NULL DEFAULT 'unknown',
  evidence TEXT,
  verified_at TEXT CHECK (${optionalUtc('verified_at')}),
  PRIMARY KEY (device_id, capability, firmware_version),
  FOREIGN KEY (device_id, user_id) REFERENCES devices (id, user_id) ON DELETE CASCADE,
  CHECK (status <> 'CONFIRMED' OR (evidence IS NOT NULL AND verified_at IS NOT NULL))
) STRICT;
CREATE INDEX device_capabilities_user_idx ON device_capabilities (user_id);

CREATE TABLE device_connections (
  id TEXT PRIMARY KEY,
  ${OWNER},
  device_id TEXT NOT NULL,
  state TEXT NOT NULL,
  error_code TEXT,
  rssi INTEGER,
  occurred_at TEXT NOT NULL CHECK (${utc('occurred_at')}),
  FOREIGN KEY (device_id, user_id) REFERENCES devices (id, user_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX device_connections_device_idx ON device_connections (device_id, occurred_at DESC);
CREATE INDEX device_connections_user_idx ON device_connections (user_id);`;

const SLEEP_STAGES = `
CREATE TABLE sleep_stage_segments (
  id TEXT PRIMARY KEY,
  sleep_record_id TEXT NOT NULL,
  ${OWNER},
  stage TEXT NOT NULL CHECK (${oneOf('stage', 'in_bed', 'awake', 'light', 'deep', 'rem', 'asleep_unspecified')}),
  source_stage_code TEXT,
  started_at TEXT NOT NULL CHECK (${utc('started_at')}),
  ended_at TEXT NOT NULL CHECK (${utc('ended_at')}),
  CHECK (ended_at > started_at),
  UNIQUE (sleep_record_id, started_at),
  FOREIGN KEY (sleep_record_id, user_id) REFERENCES sleep_records (id, user_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX sleep_stage_segments_user_idx ON sleep_stage_segments (user_id, started_at DESC);`;

const REST = `
CREATE TABLE platform_connections (
  id TEXT PRIMARY KEY,
  ${OWNER},
  platform TEXT NOT NULL CHECK (${oneOf('platform', 'majdomo_loop', 'apple_health', 'health_connect', 'strava')}),
  status TEXT NOT NULL CHECK (${oneOf('status', 'connected', 'needs_permission', 'expired', 'disconnected', 'error')}),
  read_types TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(read_types)),
  write_types TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(write_types)),
  export_enabled INTEGER NOT NULL DEFAULT 0 CHECK (${bool('export_enabled')}),
  last_synced_at TEXT CHECK (${optionalUtc('last_synced_at')}),
  last_error TEXT,
  updated_at TEXT NOT NULL CHECK (${utc('updated_at')}),
  UNIQUE (user_id, platform)
) STRICT;

CREATE TABLE sync_history (
  id TEXT PRIMARY KEY,
  ${OWNER},
  platform TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (${oneOf('direction', 'import', 'export')}),
  trigger TEXT NOT NULL CHECK (${oneOf('trigger', 'manual', 'auto', 'background')}),
  status TEXT NOT NULL CHECK (${oneOf('status', 'running', 'success', 'partial', 'failed', 'cancelled')}),
  received_count INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  gap_ranges TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(gap_ranges)),
  error_code TEXT,
  started_at TEXT NOT NULL CHECK (${utc('started_at')}),
  finished_at TEXT CHECK (${optionalUtc('finished_at')})
) STRICT;
CREATE INDEX sync_history_user_idx ON sync_history (user_id, started_at DESC);

CREATE TABLE export_links (
  ${OWNER},
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  platform_record_id TEXT,
  record_id TEXT NOT NULL,
  record_version INTEGER NOT NULL DEFAULT 1,
  exported_at TEXT NOT NULL CHECK (${utc('exported_at')}),
  PRIMARY KEY (user_id, platform, external_id)
) STRICT;

CREATE TABLE strava_activity_cache (
  ${OWNER},
  strava_activity_id INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  fetched_at TEXT NOT NULL CHECK (${utc('fetched_at')}),
  expires_at TEXT NOT NULL CHECK (${utc('expires_at')}),
  PRIMARY KEY (user_id, strava_activity_id),
  CHECK (julianday(expires_at) <= julianday(fetched_at) + 7.00001)
) STRICT;
CREATE INDEX strava_activity_cache_expiry_idx ON strava_activity_cache (expires_at);

CREATE TABLE consents (
  id TEXT PRIMARY KEY,
  ${OWNER},
  purpose TEXT NOT NULL CHECK (${oneOf('purpose', 'process_health_data', 'cloud_sync', 'cross_border_transfer', 'vendor_sdk_server', 'ai_analysis', 'notifications')}),
  policy_version TEXT NOT NULL,
  granted INTEGER NOT NULL CHECK (${bool('granted')}),
  recorded_at TEXT NOT NULL CHECK (${utc('recorded_at')})
) STRICT;
CREATE INDEX consents_user_idx ON consents (user_id, purpose, recorded_at DESC);
CREATE TRIGGER consents_never_change BEFORE UPDATE ON consents
  BEGIN SELECT RAISE(ABORT, 'consents are append-only'); END;
CREATE TRIGGER consents_never_vanish BEFORE DELETE ON consents
  BEGIN SELECT RAISE(ABORT, 'consents are append-only'); END;

CREATE TABLE health_insights (
  id TEXT PRIMARY KEY,
  ${OWNER},
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  body TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK (json_valid(evidence)),
  sample_size INTEGER NOT NULL,
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  CHECK (period_end >= period_start)
) STRICT;
CREATE INDEX health_insights_user_idx ON health_insights (user_id, period_end DESC);

CREATE TABLE ai_reports (
  id TEXT PRIMARY KEY,
  ${OWNER},
  kind TEXT NOT NULL CHECK (${oneOf('kind', 'daily', 'weekly', 'monthly', 'yearly', 'custom')}),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  content TEXT NOT NULL CHECK (json_valid(content)),
  evidence TEXT NOT NULL CHECK (json_valid(evidence)),
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  UNIQUE (user_id, kind, period_start, period_end)
) STRICT;

CREATE TABLE ai_conversations (
  id TEXT PRIMARY KEY,
  ${OWNER},
  title TEXT,
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  UNIQUE (id, user_id)
) STRICT;
CREATE INDEX ai_conversations_user_idx ON ai_conversations (user_id, created_at DESC);

CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  ${OWNER},
  role TEXT NOT NULL CHECK (${oneOf('role', 'user', 'assistant')}),
  content TEXT NOT NULL,
  evidence TEXT CHECK (${json('evidence')}),
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  FOREIGN KEY (conversation_id, user_id) REFERENCES ai_conversations (id, user_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX ai_messages_conversation_idx ON ai_messages (conversation_id, created_at);
CREATE INDEX ai_messages_user_idx ON ai_messages (user_id);

CREATE TABLE health_alerts (
  id TEXT PRIMARY KEY,
  ${OWNER},
  kind TEXT NOT NULL,
  rule TEXT NOT NULL CHECK (json_valid(rule)),
  evidence TEXT NOT NULL CHECK (json_valid(evidence)),
  data_age_seconds INTEGER NOT NULL CHECK (data_age_seconds >= 0),
  created_at TEXT NOT NULL CHECK (${utc('created_at')}),
  read_at TEXT CHECK (${optionalUtc('read_at')})
) STRICT;
CREATE INDEX health_alerts_user_idx ON health_alerts (user_id, created_at DESC);

CREATE TABLE data_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (${oneOf('kind', 'export', 'delete_all', 'delete_type')}),
  detail TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(detail)),
  status TEXT NOT NULL DEFAULT 'received' CHECK (${oneOf('status', 'received', 'processing', 'done', 'failed')}),
  requested_at TEXT NOT NULL CHECK (${utc('requested_at')}),
  finished_at TEXT CHECK (${optionalUtc('finished_at')})
) STRICT;
CREATE INDEX data_requests_user_idx ON data_requests (user_id);`;

/** ไม่ส่งขึ้นคลาวด์ */
export const LOCAL_ONLY_TABLES = ['raw_device_samples', 'sync_queue', 'diagnostic_logs', 'local_state'] as const;

const LOCAL_ONLY = `
CREATE TABLE raw_device_samples (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  received_at TEXT NOT NULL CHECK (${utc('received_at')}),
  processed_at TEXT CHECK (${optionalUtc('processed_at')})
) STRICT;
CREATE INDEX raw_device_samples_age_idx ON raw_device_samples (received_at);

CREATE TABLE sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (${oneOf('operation', 'upsert', 'delete')}),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  queued_at TEXT NOT NULL CHECK (${utc('queued_at')}),
  UNIQUE (target, table_name, record_id)
) STRICT;

CREATE TABLE diagnostic_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (${oneOf('kind', 'connection', 'scan', 'gatt', 'error')}),
  code TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(detail)),
  occurred_at TEXT NOT NULL CHECK (${utc('occurred_at')})
) STRICT;
CREATE INDEX diagnostic_logs_time_idx ON diagnostic_logs (occurred_at DESC);

CREATE TABLE local_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL CHECK (${utc('updated_at')})
) STRICT;`;

export async function init(db: Db): Promise<void> {
  await db.exec(ACCOUNT);
  await db.exec(Object.keys(RECORDS).map(recordTable).join('\n'));
  await db.exec(SLEEP_STAGES);
  await db.exec(REST);
  await db.exec(LOCAL_ONLY);
}

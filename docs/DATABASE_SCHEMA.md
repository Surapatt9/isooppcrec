# DATABASE_SCHEMA — โครงสร้างฐานข้อมูล isoop

สถานะ: ใช้จริงในโค้ดของ Phase 3 แล้ว · 26 ธันวาคม 2026

SQL 1–4 ด้านล่างตรงกับไฟล์ใน `supabase/migrations/` และรันผ่านบน Supabase ที่ติดตั้งในเครื่องทดสอบ (PostgreSQL 17) ผลทดสอบอยู่ท้ายไฟล์ **ยังไม่ได้ติดตั้งบนโปรเจกต์ Supabase จริง**

## หลักการ 6 ข้อ

1. **เครื่องของผู้ใช้เป็นที่เก็บหลัก** ใช้ SQLite แบบเข้ารหัส ส่งขึ้นคลาวด์เฉพาะเมื่อผู้ใช้ยินยอม
2. **ทุกระเบียนมีที่มา** ใช้คอลัมน์ชุดเดียวกันทุกตารางผ่านแม่แบบ `private.record_template`
3. **กฎห้ามอยู่ในฐานข้อมูลด้วย** เช่น ปฏิเสธค่าน้ำตาลจาก LOOP และ ECG ที่ไม่ได้มาจากเครื่องวัด แม้โค้ดแอปจะผิดพลาด
4. **HRV ไม่ปนกัน** ทุกค่าต้องระบุวิธี SDNN, RMSSD, RR ดิบ หรือค่าผู้ผลิตที่ไม่ระบุวิธี
5. **กันข้อมูลซ้ำด้วยกุญแจที่คำนวณซ้ำได้** คือ `dedupe_key` ที่ไม่ซ้ำกันต่อผู้ใช้
6. **ผู้ใช้เห็นเฉพาะข้อมูลของตน** บังคับด้วย Row Level Security (RLS) และบัญชีที่เปิดเข้าสู่ระบบสองขั้นต้องผ่านขั้นที่สองก่อน

## ความสัมพันธ์หลัก

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--o{ devices : owns
  devices ||--o{ device_capabilities : reports
  devices ||--o{ device_connections : logs
  users ||--o{ platform_connections : links
  users ||--o{ sync_history : runs
  users ||--o{ consents : gives
  devices ||--o{ heart_rate_records : measures
  devices ||--o{ hrv_records : measures
  devices ||--o{ ecg_records : measures
  devices ||--o{ sleep_records : measures
  sleep_records ||--o{ sleep_stage_segments : contains
  devices ||--o{ activity_records : measures
  users ||--o{ recovery_records : computed_for
  users ||--o{ score_records : computed_for
  users ||--o{ export_links : exported
  users ||--o{ ai_conversations : chats
  ai_conversations ||--o{ ai_messages : contains
```

## เทียบกับรายชื่อตารางใน Master Prompt

| ที่ขอ | ตารางจริง | หมายเหตุ |
|---|---|---|
| Users, UserProfiles, UserPreferences | `users`, `user_profiles`, `user_preferences` | |
| Devices, DeviceConnections | `devices`, `device_connections` | |
| PlatformConnections, SyncHistory | `platform_connections`, `sync_history` | token ไม่อยู่ในตารางนี้ |
| HeartRateRecords, HRVRecords, ECGRecords | `heart_rate_records`, `hrv_records`, `ecg_records` | |
| SleepRecords | `sleep_records` และ `sleep_stage_segments` | แยกช่วงระยะการนอน |
| RecoveryRecords, ActivityRecords | `recovery_records`, `activity_records` | |
| SpO2Records, BloodPressureRecords, BloodGlucoseRecords, BodyMetrics | `spo2_records`, `blood_pressure_records`, `blood_glucose_records`, `body_metrics` | |
| HealthInsights, AIReports, AIConversations, HealthAlerts | `health_insights`, `ai_reports`, `ai_conversations`, `ai_messages`, `health_alerts` | |

ตารางที่เพิ่มเพราะข้อกำหนดต้องใช้:

| ตาราง | เหตุผล |
|---|---|
| `device_capabilities` | เก็บสถานะ CONFIRMED / UNKNOWN ฯลฯ ต่อเครื่องและต่อเฟิร์มแวร์ |
| `workout_records` | แยกการออกกำลังกายเป็นครั้ง ออกจากยอดก้าวราย 5 นาที |
| `score_records` | คะแนนการนอนและ Health Score พร้อมคะแนนย่อยและเวอร์ชันสูตร |
| `other_vital_records` | ความเครียด อุณหภูมิ อัตราหายใจ ซึ่งไม่มีในรายชื่อเดิม |
| `export_links` | จำว่าส่งอะไรออกไปแล้ว เพื่อไม่ให้วนกลับเข้ามา |
| `strava_activity_cache` | เก็บได้ไม่เกิน 7 วัน และแยกจากฐานข้อมูลสุขภาพตามนโยบาย Strava |
| `consents`, `data_requests`, `audit_logs` | ความยินยอม คำขอลบหรือส่งออก และบันทึกการเข้าถึง |

## ป้ายที่มาของข้อมูล

| `origin` | ข้อความที่แสดงผู้ใช้ |
|---|---|
| `device` | ข้อมูลจริงจากอุปกรณ์ |
| `platform` | ข้อมูลนำเข้าจากแพลตฟอร์ม |
| `manual` | ข้อมูลที่ผู้ใช้กรอกเอง |
| `computed` | ข้อมูลที่ระบบคำนวณ |
| `simulated` | ข้อมูลจำลองสำหรับทดสอบ (ฐานข้อมูลจริงปฏิเสธค่านี้) |

## SQL 1 — ผู้ใช้ อุปกรณ์ และแม่แบบระเบียน

`auth.users` และ `auth.uid()` เป็นของ Supabase Auth

```sql
create schema if not exists private;
revoke all on schema private from public;

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'deletion_requested')),
  created_at timestamptz not null default now()
);

create table public.user_profiles (
  user_id uuid primary key references public.users (id) on delete cascade,
  display_name text,
  birth_year smallint check (birth_year between 1900 and 2100),
  sex_for_calculation text check (sex_for_calculation in ('female', 'male', 'not_specified')),
  height_cm numeric check (height_cm between 50 and 260),
  timezone text not null default 'Asia/Bangkok',
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references public.users (id) on delete cascade,
  source_priority jsonb not null default '{}'::jsonb,  -- ลำดับแหล่งหลักต่อชนิดข้อมูล
  goals jsonb not null default '{}'::jsonb,
  display jsonb not null default '{}'::jsonb,          -- ธีม ภาษา ปี พ.ศ. หรือ ค.ศ. และหน่วยที่แสดง
  alert_rules jsonb not null default '{}'::jsonb,      -- เปิดปิดและเกณฑ์ของการเตือน 10 แบบ
  quiet_hours jsonb not null default '{}'::jsonb,
  report_schedule jsonb not null default '{}'::jsonb,  -- รายงานที่สร้างอัตโนมัติ
  auto_sync_enabled boolean not null default true,     -- ซิงก์กับสายรัดและแพลตฟอร์ม ไม่เกี่ยวกับคลาวด์
  cloud_sync_enabled boolean not null default false,   -- ค่าเริ่มต้นคือไม่ส่งขึ้นคลาวด์
  ai_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.devices (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  adapter text not null,                 -- เช่น veepoo_sdk, ble_heart_rate
  model_name text,
  advertised_name text,
  hardware_id_hash text not null,        -- แฮชของ MAC หรือ UUID ไม่เก็บค่าจริงบนคลาวด์
  device_number text,                    -- เลขอุปกรณ์ของผู้ผลิต ใช้ตรวจสิทธิ์ฟังก์ชัน
  firmware_version text,
  last_battery_percent smallint check (last_battery_percent between 0 and 100),
  paired_at timestamptz not null default now(),
  removed_at timestamptz,                -- "ลบอุปกรณ์" ในแอปคือใส่เวลาที่นี่ ประวัติยังอยู่
  unique (user_id, hardware_id_hash),
  unique (id, user_id)                   -- ให้ตารางอื่นอ้างอิงได้เฉพาะเครื่องของเจ้าของเดียวกัน
);

create table public.device_capabilities (
  device_id uuid not null,
  user_id uuid not null references public.users (id) on delete cascade,
  capability text not null,
  status text not null check (status in
    ('CONFIRMED', 'PARTIALLY_SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN', 'MANUAL_ENTRY')),
  firmware_version text not null default 'unknown',
  evidence text,                         -- อ้างถึงผลทดสอบที่ทำให้ได้สถานะนี้
  verified_at timestamptz,
  primary key (device_id, capability, firmware_version),
  foreign key (device_id, user_id) references public.devices (id, user_id) on delete cascade,
  constraint confirmed_needs_evidence
    check (status <> 'CONFIRMED' or (evidence is not null and verified_at is not null))
);
create index device_capabilities_user_idx on public.device_capabilities (user_id);

create table public.device_connections (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  device_id uuid not null,
  state text not null,
  error_code text,
  rssi smallint,
  occurred_at timestamptz not null default now(),
  foreign key (device_id, user_id) references public.devices (id, user_id) on delete cascade
);
create index device_connections_device_idx on public.device_connections (device_id, occurred_at desc);
create index device_connections_user_idx on public.device_connections (user_id);

create table private.record_template (
  id uuid primary key,                              -- UUIDv7 สร้างบนเครื่องผู้ใช้
  user_id uuid not null,
  device_id uuid,
  data_type text not null,
  value numeric,
  unit text not null,
  measured_at timestamptz not null,                 -- เวลาวัด (UTC)
  measured_end_at timestamptz,
  timezone text not null,                           -- ชื่อ IANA เช่น Asia/Bangkok
  source_local_time timestamp,                      -- เวลาตามนาฬิกาอุปกรณ์ก่อนแปลง
  origin text not null,
  source_platform text not null,                    -- majdomo_loop, apple_health, health_connect, manual, loop_health
  connection_method text not null,                  -- ble_sdk, ble_gatt, healthkit, health_connect, manual, internal
  source_app text,
  source_record_id text,
  source_version bigint not null default 1,
  dedupe_key text not null,
  data_quality text not null default 'unknown',
  validation_status text not null default 'pending',
  sync_status text not null default 'pending',
  derived_from uuid[],                              -- ระเบียนต้นทาง ถ้าเป็นค่าที่คำนวณ
  imported_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint origin_known check (origin in ('device', 'platform', 'manual', 'computed', 'simulated')),
  constraint no_simulated_in_production check (origin <> 'simulated'),
  constraint quality_known check (data_quality in ('good', 'low', 'invalid', 'unknown')),
  constraint validation_known check (validation_status in ('pending', 'valid', 'suspect', 'rejected')),
  constraint sync_known check (sync_status in ('local_only', 'pending', 'synced', 'failed')),
  constraint device_origin_has_device check (origin <> 'device' or device_id is not null),
  constraint computed_has_source check (origin <> 'computed' or derived_from is not null),
  constraint range_ordered check (measured_end_at is null or measured_end_at >= measured_at),
  constraint strava_not_in_health_store check (source_platform <> 'strava'),
  unique (user_id, dedupe_key)
);
```

## SQL 2 — ตารางข้อมูลสุขภาพ

```sql
create table public.heart_rate_records (
  like private.record_template including all,
  context text not null default 'unknown' check (context in ('rest', 'active', 'sleep', 'unknown')),
  constraint hr_type check (data_type in ('heart_rate', 'resting_heart_rate')),
  constraint hr_value check (value is not null and value between 20 and 250 and unit = 'bpm')
);

create table public.hrv_records (
  like private.record_template including all,
  method text not null check (method in ('sdnn', 'rmssd', 'rr_series', 'vendor_unspecified')),
  window_seconds integer check (window_seconds > 0),
  rr_ms integer[],
  constraint hrv_type check (data_type = 'hrv' and unit = 'ms'),
  constraint hrv_shape check (
    (method = 'rr_series' and rr_ms is not null and value is null)
    or (method <> 'rr_series' and value is not null and value between 0 and 500))
);

create table public.ecg_records (
  like private.record_template including all,
  sample_rate_hz numeric not null check (sample_rate_hz > 0),
  lead text not null default 'unknown',
  duration_seconds numeric not null check (duration_seconds > 0),
  samples_uv integer[],                             -- ไมโครโวลต์ ตามที่เครื่องวัดส่งมา
  avg_hr_bpm numeric check (avg_hr_bpm between 20 and 250),  -- ชีพจรเฉลี่ยที่เครื่องวัดรายงาน
  source_classification text,                       -- ผลจากแหล่งเดิมเท่านั้น
  constraint ecg_type check (data_type = 'ecg' and unit = 'uV'),
  constraint ecg_only_from_real_sensor check (origin in ('device', 'platform'))
);

create table public.sleep_records (
  like private.record_template including all,
  asleep_minutes integer check (asleep_minutes between 0 and 1440),
  awake_minutes integer check (awake_minutes between 0 and 1440),
  has_stages boolean not null default false,
  source_quality_score numeric,
  constraint sleep_type check (data_type = 'sleep_session' and unit = 'min'),
  constraint sleep_has_end check (measured_end_at is not null),
  unique (id, user_id)
);

create table public.sleep_stage_segments (
  id uuid primary key,
  sleep_record_id uuid not null,
  user_id uuid not null references public.users (id) on delete cascade,
  stage text not null check (stage in ('in_bed', 'awake', 'light', 'deep', 'rem', 'asleep_unspecified')),
  source_stage_code text,                           -- รหัสเดิมจากต้นทาง ใช้ตรวจย้อนหลัง
  started_at timestamptz not null,
  ended_at timestamptz not null,
  check (ended_at > started_at),
  unique (sleep_record_id, started_at),
  foreign key (sleep_record_id, user_id) references public.sleep_records (id, user_id) on delete cascade
);
create index sleep_stage_segments_user_idx on public.sleep_stage_segments (user_id, started_at desc);

create table public.activity_records (
  like private.record_template including all,
  constraint activity_type check (
    (data_type = 'steps' and unit = 'count')
    or (data_type = 'distance' and unit = 'm')
    or (data_type in ('active_calories', 'total_calories') and unit = 'kcal')
    or (data_type = 'active_minutes' and unit = 'min')),
  constraint activity_value check (value is not null and value >= 0)
);

create table public.workout_records (
  like private.record_template including all,
  sport text not null,
  duration_seconds integer not null check (duration_seconds > 0),
  distance_m numeric check (distance_m >= 0),
  active_calories_kcal numeric check (active_calories_kcal >= 0),
  avg_hr_bpm numeric,
  max_hr_bpm numeric,
  has_route boolean not null default false,
  constraint workout_type check (data_type = 'workout' and measured_end_at is not null)
);

create table public.spo2_records (
  like private.record_template including all,
  constraint spo2_type check (data_type = 'spo2' and unit = '%'),
  constraint spo2_value check (value is not null and value between 50 and 100)
);

create table public.blood_pressure_records (
  like private.record_template including all,
  systolic numeric not null check (systolic between 50 and 300),
  diastolic numeric not null check (diastolic between 20 and 200),
  method text not null check (method in ('cuff', 'cuffless_estimate', 'unknown')),
  constraint bp_type check (data_type = 'blood_pressure' and unit = 'mmHg'),
  constraint bp_order check (systolic > diastolic)
);

create table public.blood_glucose_records (
  like private.record_template including all,
  meal_context text not null default 'unknown',
  specimen text not null check (specimen in ('capillary_blood', 'interstitial_fluid', 'venous_blood', 'unknown')),
  constraint glucose_type check (data_type = 'blood_glucose' and unit in ('mg/dL', 'mmol/L')),
  constraint glucose_value check (value is not null and value > 0),
  constraint glucose_not_from_loop check (source_platform <> 'majdomo_loop'),
  constraint glucose_never_computed check (origin <> 'computed')
);

create table public.body_metrics (
  like private.record_template including all,
  constraint body_type check (
    (data_type = 'weight' and unit = 'kg')
    or (data_type = 'height' and unit = 'cm')
    or (data_type = 'body_fat' and unit = '%')
    or (data_type = 'bmi' and unit = 'kg/m2')
    or (data_type in ('muscle_mass', 'fat_mass', 'lean_mass') and unit = 'kg')),
  constraint body_value check (value is not null and value > 0)
);

create table public.other_vital_records (
  like private.record_template including all,
  scale_note text,                                  -- ความหมายของสเกลผู้ผลิต เช่นคะแนนความเครียด
  constraint vital_type check (data_type in
    ('stress_vendor_score', 'skin_temperature', 'body_temperature', 'respiratory_rate')),
  constraint vital_value check (value is not null)
);

create table public.recovery_records (
  like private.record_template including all,
  formula_version text not null,
  contributors jsonb not null,                      -- คะแนนย่อยและน้ำหนักที่ใช้จริง
  inputs_complete boolean not null,
  constraint recovery_type check (data_type = 'recovery_score' and unit = 'score'),
  constraint recovery_value check (value is not null and value between 0 and 100),
  constraint recovery_is_computed check (origin = 'computed')
);

-- คะแนนการนอนและ Health Score เก็บเป้าหมายที่ใช้คิดไว้ด้วย คะแนนเก่าจึงไม่เปลี่ยนเมื่อแก้เป้าหมาย
create table public.score_records (
  like private.record_template including all,
  formula_version text not null,
  contributors jsonb not null,                      -- คะแนนย่อย น้ำหนัก และเป้าหมายที่ใช้จริง
  inputs_complete boolean not null,
  constraint score_type check (data_type in ('sleep_score', 'health_score') and unit = 'score'),
  constraint score_value check (value is not null and value between 0 and 100),
  constraint score_is_computed check (origin = 'computed'),
  constraint health_score_needs_all check (data_type <> 'health_score' or inputs_complete)
);
```

## SQL 3 — แพลตฟอร์ม การซิงก์ AI และความเป็นส่วนตัว

```sql
create table public.platform_connections (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  platform text not null check (platform in ('majdomo_loop', 'apple_health', 'health_connect', 'strava')),
  status text not null check (status in ('connected', 'needs_permission', 'expired', 'disconnected', 'error')),
  read_types text[] not null default '{}',
  write_types text[] not null default '{}',
  export_enabled boolean not null default false,    -- ส่งค่าออกเมื่อผู้ใช้เปิดเองเท่านั้น
  last_synced_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now(),
  unique (user_id, platform)
);

-- อ่านได้เฉพาะฝั่งเซิร์ฟเวอร์ แอปเข้าไม่ถึง และเก็บเฉพาะค่าที่เข้ารหัสแล้ว
create table private.oauth_tokens (
  user_id uuid not null references public.users (id) on delete cascade,
  platform text not null,
  access_token_encrypted bytea not null,
  refresh_token_encrypted bytea not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, platform)
);

create table public.sync_history (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  platform text not null,
  direction text not null check (direction in ('import', 'export')),
  trigger text not null check (trigger in ('manual', 'auto', 'background')),
  status text not null check (status in ('running', 'success', 'partial', 'failed', 'cancelled')),
  received_count integer not null default 0,
  inserted_count integer not null default 0,
  duplicate_count integer not null default 0,
  rejected_count integer not null default 0,
  gap_ranges jsonb not null default '[]'::jsonb,    -- ช่วงเวลาที่ข้อมูลขาดหาย
  error_code text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index sync_history_user_idx on public.sync_history (user_id, started_at desc);

create table public.export_links (
  user_id uuid not null references public.users (id) on delete cascade,
  platform text not null,
  external_id text not null,                        -- รหัสที่เราตั้งตอนส่งออก
  platform_record_id text,                          -- รหัสที่ปลายทางตอบกลับ
  record_id uuid not null,
  record_version bigint not null default 1,
  exported_at timestamptz not null default now(),
  primary key (user_id, platform, external_id)
);

create table public.strava_activity_cache (
  user_id uuid not null references public.users (id) on delete cascade,
  strava_activity_id bigint not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  primary key (user_id, strava_activity_id),
  constraint cache_max_seven_days check (expires_at <= fetched_at + interval '7 days')
);
create index strava_activity_cache_expiry_idx on public.strava_activity_cache (expires_at);

create table public.consents (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  purpose text not null check (purpose in
    ('process_health_data', 'cloud_sync', 'cross_border_transfer', 'vendor_sdk_server', 'ai_analysis', 'notifications')),
  policy_version text not null,
  granted boolean not null,
  recorded_at timestamptz not null default now()
);
create index consents_user_idx on public.consents (user_id, purpose, recorded_at desc);

create table public.health_insights (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  body text not null,
  evidence jsonb not null,                          -- ค่าสถิติและรหัสระเบียนที่ใช้อ้างอิง
  sample_size integer not null,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index health_insights_user_idx on public.health_insights (user_id, period_end desc);

create table public.ai_reports (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('daily', 'weekly', 'monthly', 'yearly', 'custom')),
  period_start date not null,
  period_end date not null,
  content jsonb not null,
  evidence jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, period_start, period_end)
);

create table public.ai_conversations (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, created_at desc);

create table public.ai_messages (
  id uuid primary key,
  conversation_id uuid not null,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  evidence jsonb,
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);
create index ai_messages_user_idx on public.ai_messages (user_id);

create table public.health_alerts (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null,
  rule jsonb not null,                              -- เกณฑ์ที่ทำให้แจ้งเตือน
  evidence jsonb not null,
  data_age_seconds integer not null check (data_age_seconds >= 0),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index health_alerts_user_idx on public.health_alerts (user_id, created_at desc);

create table public.data_requests (
  id uuid primary key,
  user_id uuid references public.users (id) on delete set null,
  kind text not null check (kind in ('export', 'delete_all', 'delete_type')),
  detail jsonb not null default '{}'::jsonb,        -- ชนิดและช่วงเวลาที่ขอ ไม่มีค่าสุขภาพ
  status text not null default 'received' check (status in ('received', 'processing', 'done', 'failed')),
  requested_at timestamptz not null default now(),
  finished_at timestamptz
);
create index data_requests_user_idx on public.data_requests (user_id);

create table private.audit_logs (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  subject_user_id uuid,                             -- ไม่มี foreign key เพื่อให้คงอยู่หลังลบบัญชี
  detail jsonb not null default '{}'::jsonb,        -- ห้ามใส่ค่าสุขภาพ
  occurred_at timestamptz not null default now()
);
create index audit_logs_subject_idx on private.audit_logs (subject_user_id, occurred_at desc);
```

## SQL 4 — กุญแจอ้างอิง ดัชนี และสิทธิ์การเข้าถึง

`like ... including all` ไม่คัดลอก foreign key จึงต้องเพิ่มที่นี่ กุญแจอ้างอิงใช้คู่ `(device_id, user_id)` ผู้ใช้จึงผูกระเบียนกับเครื่องของคนอื่นไม่ได้

```sql
do $$
declare
  t text;
  record_tables text[] := array[
    'heart_rate_records', 'hrv_records', 'ecg_records', 'sleep_records', 'activity_records',
    'workout_records', 'spo2_records', 'blood_pressure_records', 'blood_glucose_records',
    'body_metrics', 'other_vital_records', 'recovery_records', 'score_records'];
begin
  foreach t in array record_tables loop
    execute format('alter table public.%I add constraint %I foreign key (user_id) references public.users (id) on delete cascade', t, t || '_user_fk');
    execute format('alter table public.%I add constraint %I foreign key (device_id, user_id) references public.devices (id, user_id)', t, t || '_device_fk');
    execute format('create index %I on public.%I (user_id, data_type, measured_at desc) where deleted_at is null', t || '_timeline_idx', t);
    execute format('create index %I on public.%I (device_id)', t || '_device_idx', t);
  end loop;
end $$;

-- บัญชีที่เปิดเข้าสู่ระบบสองขั้น ต้องผ่านขั้นที่สองก่อนจึงอ่านหรือเขียนได้
create function private.second_step_done() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f
                   where f.user_id = (select auth.uid()) and f.status = 'verified');
$$;
revoke execute on function private.second_step_done() from public, anon;
grant execute on function private.second_step_done() to authenticated;

do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy second_step on public.%I as restrictive for all to authenticated using ((select private.second_step_done())) with check ((select private.second_step_done()))', t);
  end loop;
end $$;

-- ตารางที่เจ้าของข้อมูลอ่านและเขียนเองได้ บทวิเคราะห์ รายงาน แชต และการแจ้งเตือนอยู่กลุ่มนี้เพราะสร้างในมือถือ
do $$
declare
  t text;
  owner_tables text[] := array[
    'user_profiles', 'user_preferences', 'devices', 'device_capabilities', 'device_connections',
    'platform_connections', 'sync_history', 'export_links',
    'heart_rate_records', 'hrv_records', 'ecg_records', 'sleep_records', 'sleep_stage_segments',
    'activity_records', 'workout_records', 'spo2_records', 'blood_pressure_records',
    'blood_glucose_records', 'body_metrics', 'other_vital_records', 'recovery_records', 'score_records',
    'health_insights', 'ai_reports', 'ai_conversations', 'ai_messages', 'health_alerts'];
begin
  foreach t in array owner_tables loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- แคช Strava เซิร์ฟเวอร์เป็นผู้เขียน เจ้าของข้อมูลอ่านได้อย่างเดียว
grant select on public.strava_activity_cache to authenticated;
create policy owner_read on public.strava_activity_cache for select to authenticated using (user_id = (select auth.uid()));

-- ความยินยอมเพิ่มได้แต่แก้ย้อนหลังไม่ได้ คำขอลบเพิ่มและดูได้
grant select on public.users to authenticated;
create policy owner_read on public.users for select to authenticated using (id = (select auth.uid()));
grant select, insert on public.consents, public.data_requests to authenticated;
create policy owner_read on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_read on public.data_requests for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.data_requests for insert to authenticated with check (user_id = (select auth.uid()));

-- สร้างแถวของผู้ใช้เมื่อสมัครผ่าน Supabase Auth
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id) values (new.id);
  insert into public.user_profiles (user_id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;
revoke execute on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- งานฝั่งเซิร์ฟเวอร์ (Edge Functions) ใช้บทบาท service_role
grant usage on schema private to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant select, insert, update, delete on private.oauth_tokens to service_role;
grant insert on private.audit_logs to service_role;
```

## กันข้อมูลซ้ำ

`dedupe_key` คือ SHA-256 ของค่าที่คงที่เสมอเมื่ออ่านซ้ำ:

| แหล่ง | ส่วนประกอบของกุญแจ |
|---|---|
| LOOP รายช่วง 5 นาที | เครื่อง + ชนิดข้อมูล + เวลาเริ่มช่วง (UTC) + ลำดับในช่วง |
| LOOP ECG | เครื่อง + เวลาวัด + ค่า CRC ที่อุปกรณ์ให้มา |
| Apple Health, Health Connect | แพลตฟอร์ม + รหัสระเบียนต้นทาง |
| กรอกเอง | รหัสที่สร้างตอนกดบันทึก |
| คำนวณ | ชนิดคะแนน + วันที่ + เวอร์ชันสูตร |

ช่วงล่าสุดของ LOOP อาจถูกอ่านตอนที่ยังวัดไม่ครบ จึงยอมให้ข้อมูลเวอร์ชันใหม่กว่าทับเท่านั้น

แอปส่งระเบียนขึ้นคลาวด์ผ่านฟังก์ชันชุดเดียว โค้ดอยู่ท้ายไฟล์ `supabase/migrations/20261226000400_access_rules.sql`

| ฟังก์ชัน | หน้าที่ |
|---|---|
| `save_records` | รับระเบียนของตารางสุขภาพ ตรวจความยินยอม `cloud_sync` และ `cross_border_transfer` ก่อนทุกครั้ง ใส่เจ้าของเป็นผู้เรียกเสมอ และไม่ให้เวอร์ชันเก่าหรือรายการที่ลบแล้วกลับมาทับ |
| `purge_deleted_records` | ลบถาวรเมื่อรายการถูกลบไปแล้ว 30 วัน |
| `erase_cloud_copy` | ลบสำเนาบนคลาวด์ทั้งหมดของผู้เรียก แต่เก็บประวัติความยินยอม |
| `write_audit` | บันทึกงานฝั่งเซิร์ฟเวอร์ แอปเรียกไม่ได้ |

ข้อมูลชนิดเดียวกันจากคนละแหล่ง เช่น ก้าวจาก LOOP และจาก iPhone **เก็บทั้งคู่แต่ไม่นำมาบวกกัน** หน้าจอและ AI ใช้แหล่งหลักเพียงแหล่งเดียวต่อช่วงเวลาตาม `user_preferences.source_priority`

## ค่าที่ตั้งในหน้าจอเก็บที่ใด

| สิ่งที่ตั้งได้ | หน้าจอ | เก็บที่ |
|---|---|---|
| เพศ ปีเกิด ส่วนสูง เขตเวลา | Onboarding, โปรไฟล์ | `user_profiles` |
| เป้าหมาย 4 ค่า | Settings | `user_preferences.goals` |
| ธีม ภาษา ปีที่แสดง และหน่วย | Settings | `user_preferences.display` |
| แหล่งข้อมูลหลัก | Settings | `user_preferences.source_priority` |
| เปิดปิดและเกณฑ์ของการเตือน 10 แบบ | Notifications | `user_preferences.alert_rules` |
| ช่วงเวลาเงียบ | Notifications | `user_preferences.quiet_hours` |
| รายงานอัตโนมัติ | Health Reports | `user_preferences.report_schedule` |
| ซิงก์อัตโนมัติ | Sync Center | `user_preferences.auto_sync_enabled` |
| ส่งต่อไป Apple Health | Sync Center | `platform_connections.export_enabled` |
| ความยินยอม 6 ข้อ | Onboarding, ขอความยินยอม, Privacy & Security | `consents` |
| ล็อกแอป และซ่อนหน้าจอ | Privacy & Security | Keychain หรือ Keystore ของเครื่องนั้น ไม่ซิงก์ |
| รหัส 4 หลักของสายรัด | Device Management | Keychain หรือ Keystore ของเครื่องนั้น ไม่ซิงก์และไม่ลง log |
| เข้าสู่ระบบสองขั้น | Privacy & Security | Supabase Auth |

ค่า `{}` หมายถึงใช้ค่าเริ่มต้นของแอป

## ฐานข้อมูลในเครื่อง

- SQLite เข้ารหัสด้วย SQLCipher กุญแจอยู่ใน iOS Keychain หรือ Android Keystore
- ใช้ชื่อตารางและคอลัมน์ชุดเดียวกับด้านบน ชนิดที่ SQLite ไม่มี (`uuid`, `timestamptz`, `jsonb`, array) เก็บเป็นข้อความหรือ JSON การทดสอบอัตโนมัติตรวจว่าตารางสองฝั่งตรงกัน
- เพิ่มตารางที่ไม่ส่งขึ้นคลาวด์ 4 ตาราง:
  - `raw_device_samples` ข้อมูลดิบจาก SDK เก็บ 90 วัน เพื่อแปลงใหม่ได้เมื่อแก้ตัวแปลงข้อมูล
  - `sync_queue` รายการที่รอส่งขึ้นคลาวด์หรือส่งไปแพลตฟอร์มอื่น
  - `diagnostic_logs` บันทึกการเชื่อมต่อ ไม่มีค่าสุขภาพ
  - `local_state` ค่าเล็กของเครื่องนี้ เช่น เคยผ่านหน้าเริ่มใช้งานแล้ว
- **ไฟล์สำรอง** `.isoop` (เดิม `.lhb`) คือฐานข้อมูล SQLCipher อีกไฟล์ที่ใช้รหัสของผู้ใช้ ไม่รวมตารางเฉพาะเครื่อง ประวัติการเชื่อมต่อ และข้อมูลของแพลตฟอร์ม
- Phase 4: โมดูล Swift และ Kotlin จะบันทึกข้อมูลดิบลง "กล่องรับ" ที่เข้ารหัสของตัวเองก่อน แล้วแอปย้ายเข้า `raw_device_samples` เมื่อทำงาน ข้อมูลจึงไม่หายแม้ปิดหน้าจอแอปอยู่

## การลบ การสำรอง และการขยาย

- ลบบัญชี: ลบแถวใน `auth.users` แล้วข้อมูลทุกตารางของผู้ใช้หายตาม foreign key แบบ cascade
- ข้อมูล Strava: งานตั้งเวลาลบแถวที่ `expires_at` ผ่านแล้วทุกชั่วโมง
- สำรอง: ใช้ระบบสำรองของผู้ให้บริการ ข้อมูลที่ลบแล้วจะหายจากชุดสำรองเมื่อครบอายุ ต้องแจ้งระยะเวลานี้ในนโยบายความเป็นส่วนตัว
- ยังไม่แบ่ง partition จนกว่าตารางใดจะใกล้ 100 ล้านแถว

## ผลทดสอบ SQL

ทดสอบ 26 ธันวาคม 2026 บน Supabase ในเครื่องทดสอบ ได้ 31 ตารางใน `public` และ **ผ่าน 45 จาก 45 ข้อ** ด้วย `supabase/tests/rules.test.sql`

| กลุ่ม | ข้อ | สิ่งที่ตรวจ |
|---|---|---|
| สมัครสมาชิก | 1 | สร้างแถวผู้ใช้ให้เอง โดยคลาวด์และ AI ปิดไว้ก่อน |
| บันทึกค่าที่ถูกต้อง | 2 | บันทึกได้ในตารางระเบียนทั้ง 13 ตาราง รวมค่าน้ำตาลที่กรอกเอง |
| กฎห้าม | 11 | ปฏิเสธค่าน้ำตาลจาก LOOP, ค่าน้ำตาลที่คำนวณ, ECG ที่ระบบสร้าง, ข้อมูลจำลอง, HRV ที่ไม่ระบุวิธี, RR ว่าง, ค่าคำนวณที่ไม่บอกต้นทาง, ข้อมูล Strava ในตารางสุขภาพ, แคช Strava เกิน 7 วัน, Health Score จากข้อมูลไม่ครบ และ CONFIRMED ที่ไม่มีหลักฐาน |
| กันซ้ำ | 2 | กุญแจซ้ำถูกปฏิเสธ และข้อมูลเวอร์ชันเก่าทับเวอร์ชันใหม่ไม่ได้ |
| รับระเบียนจากแอป | 9 | ไม่รับเมื่อไม่มีความยินยอมหรือถอนแล้ว ระเบียนเป็นของผู้เรียกเสมอ รายการที่ลบแล้วไม่กลับมา เลิกทำการลบได้ ช่วงการนอนถูกแทนทั้งชุด ส่งเข้าตารางอื่นไม่ได้ และลบสำเนาบนคลาวด์ได้ |
| แยกผู้ใช้และสิทธิ์ | 9 | อ่าน เขียน หรือผูกข้อมูลข้ามผู้ใช้ไม่ได้ แอปอ่าน token และเขียนแคช Strava ไม่ได้ และแก้ความยินยอมย้อนหลังไม่ได้ |
| เข้าสู่ระบบสองขั้น | 4 | บัญชีที่เปิดใช้แต่ยังไม่ผ่านขั้นที่สองอ่านและเขียนไม่ได้ ผ่านแล้วอ่านได้ และตั้งค้างไว้ไม่เสร็จก็ยังใช้งานได้ |
| ข้อมูลที่สร้างในมือถือ | 1 | แอปบันทึกการแจ้งเตือน รายงาน บทวิเคราะห์ แชต และค่าที่ตั้งของผู้ใช้เองได้ |
| การลบ | 4 | ลบบัญชีแล้วไม่เหลือแถวของผู้ใช้ในทุกตาราง ผู้ใช้อื่นไม่กระทบ ลบบทสนทนาแล้วข้อความหายด้วย และลบเครื่องที่ยังมีประวัติไม่ได้ |
| โครงสร้าง | 2 | ทุกตารางเปิด RLS และทุก foreign key มีดัชนี |

นอกจากนี้ `tests/cloud/live.test.ts` ทดสอบแอปกับ Supabase ในเครื่องผ่าน 15 จาก 15 ข้อ ตั้งแต่สมัคร ซิงก์สองเครื่อง จนถึงลบบัญชี

ยังไม่ได้ทดสอบ: โปรเจกต์ Supabase จริง, ความเร็วเมื่อข้อมูลมาก และงานลบแคช Strava ตามเวลา

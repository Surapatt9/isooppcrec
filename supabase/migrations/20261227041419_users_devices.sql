-- ผู้ใช้ อุปกรณ์ และแม่แบบระเบียน (SQL 1 ใน docs/DATABASE_SCHEMA.md)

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

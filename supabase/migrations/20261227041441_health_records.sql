-- ตารางข้อมูลสุขภาพ (SQL 2)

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

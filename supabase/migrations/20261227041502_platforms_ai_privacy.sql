-- แพลตฟอร์ม การซิงก์ AI และความเป็นส่วนตัว (SQL 3)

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

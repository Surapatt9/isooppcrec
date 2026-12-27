-- กุญแจอ้างอิง ดัชนี สิทธิ์การเข้าถึง และการรับระเบียนแบบกันซ้ำ (SQL 4)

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

-- รับระเบียนจากแอปครั้งละหลายรายการ ใช้ได้กับทั้ง 13 ตาราง เซิร์ฟเวอร์ตรวจความยินยอมล่าสุดเองอีกชั้น
-- เวอร์ชันใหม่กว่าเท่านั้นที่ทับของเดิม และ updated_at เป็นเวลาของเซิร์ฟเวอร์ เครื่องอื่นจึงดึงได้ครบ
create function public.save_records(target text, items jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  columns text;
  changes text;
  saved integer;
begin
  if target not in (
    'heart_rate_records', 'hrv_records', 'ecg_records', 'sleep_records', 'activity_records',
    'workout_records', 'spo2_records', 'blood_pressure_records', 'blood_glucose_records',
    'body_metrics', 'other_vital_records', 'recovery_records', 'score_records') then
    raise exception 'unknown_table';
  end if;

  if exists (
    select 1 from unnest(array['cloud_sync', 'cross_border_transfer']) as needed (purpose)
    where not coalesce((select c.granted from public.consents c
                        where c.user_id = me and c.purpose = needed.purpose
                        order by c.recorded_at desc, c.id desc limit 1), false)) then
    raise exception 'consent_required' using errcode = '42501';
  end if;

  select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
         string_agg(format('%1$I = excluded.%1$I', a.attname), ', ' order by a.attnum)
           filter (where a.attname not in ('id', 'user_id', 'dedupe_key', 'created_at'))
    into columns, changes
    from pg_catalog.pg_attribute a
   where a.attrelid = format('public.%I', target)::regclass and a.attnum > 0 and not a.attisdropped;

  -- รายการที่ลบไว้แล้วกลับมาได้เฉพาะเมื่อผู้ใช้กดเลิกทำที่รายการเดิม การอ่านซ้ำจากสายรัดจึงไม่นำค่าที่ลบกลับมา
  execute format($q$
    insert into public.%1$I as t (%2$s)
    select %2$s from jsonb_populate_recordset(null::public.%1$I,
      (select jsonb_agg(e || jsonb_build_object('user_id', $2, 'updated_at', now(), 'sync_status', 'synced'))
         from jsonb_array_elements($1) as e))
    on conflict (user_id, dedupe_key) do update set %3$s
      where (excluded.source_version > t.source_version and t.deleted_at is null)
         or (excluded.source_version >= t.source_version and excluded.id = t.id
             and excluded.deleted_at is distinct from t.deleted_at)
  $q$, target, columns, changes) using items, me;
  get diagnostics saved = row_count;

  if target = 'sleep_records' then
    delete from public.sleep_stage_segments s
     using public.sleep_records r, jsonb_array_elements(items) as e
     where s.sleep_record_id = r.id and r.user_id = me and r.dedupe_key = e ->> 'dedupe_key' and r.updated_at = now();
    insert into public.sleep_stage_segments (id, sleep_record_id, user_id, stage, source_stage_code, started_at, ended_at)
    select (x ->> 'id')::uuid, r.id, me, x ->> 'stage', x ->> 'source_stage_code',
           (x ->> 'started_at')::timestamptz, (x ->> 'ended_at')::timestamptz
      from jsonb_array_elements(items) as e
      join public.sleep_records r on r.user_id = me and r.dedupe_key = e ->> 'dedupe_key' and r.updated_at = now()
      cross join lateral jsonb_array_elements(coalesce(e -> 'stages', '[]'::jsonb)) as x;
  end if;
  return saved;
end $$;

-- ลบถาวรเมื่อครบ 30 วันหลังผู้ใช้ลบ กำหนดเดียวกับในมือถือ
create function public.purge_deleted_records() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  t text;
begin
  foreach t in array array[
    'heart_rate_records', 'hrv_records', 'ecg_records', 'sleep_records', 'activity_records',
    'workout_records', 'spo2_records', 'blood_pressure_records', 'blood_glucose_records',
    'body_metrics', 'other_vital_records', 'recovery_records', 'score_records'] loop
    execute format('delete from public.%I where user_id = (select auth.uid()) and deleted_at < now() - interval ''30 days''', t);
  end loop;
end $$;

-- ลบสำเนาบนคลาวด์โดยไม่ลบบัญชี ใช้เมื่อผู้ใช้ปิดการสำรอง ประวัติความยินยอมยังอยู่
create function public.erase_cloud_copy() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text;
begin
  foreach t in array array[
    'score_records', 'recovery_records', 'heart_rate_records', 'hrv_records', 'ecg_records', 'sleep_records',
    'activity_records', 'workout_records', 'spo2_records', 'blood_pressure_records', 'blood_glucose_records',
    'body_metrics', 'other_vital_records', 'devices'] loop
    execute format('delete from public.%I where user_id = $1', t) using me;
  end loop;
  update public.user_profiles
     set display_name = null, birth_year = null, sex_for_calculation = null, height_cm = null, updated_at = now()
   where user_id = me;
  update public.user_preferences
     set source_priority = '{}', goals = '{}', display = '{}', cloud_sync_enabled = false, updated_at = now()
   where user_id = me;
end $$;

-- Edge Functions เขียนบันทึกผ่านฟังก์ชันนี้ schema private จึงไม่ต้องเปิดให้ API เห็น
create function public.write_audit(actor text, action text, subject uuid, detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into private.audit_logs (actor, action, subject_user_id, detail) values (actor, action, subject, detail);
$$;

revoke execute on function public.save_records(text, jsonb), public.purge_deleted_records(), public.erase_cloud_copy(),
  public.write_audit(text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_records(text, jsonb), public.purge_deleted_records(), public.erase_cloud_copy() to authenticated;
grant execute on function public.write_audit(text, text, uuid, jsonb) to service_role;

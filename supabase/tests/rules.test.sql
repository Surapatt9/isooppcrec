-- กฎของฐานข้อมูลบนคลาวด์ รันด้วย npx supabase test db ทุกอย่างในไฟล์นี้ย้อนกลับเมื่อจบ จึงไม่เหลือข้อมูลทดสอบ
begin;
create extension if not exists pgtap with schema extensions;
create schema t;
create table t.results(n serial, name text, ok boolean, detail text);
create function t.expect_error(name text, stmt text, want text) returns void language plpgsql as $$
begin
  execute stmt;
  insert into t.results(name,ok,detail) values(name,false,'ไม่มีข้อผิดพลาด ทั้งที่ควรปฏิเสธ');
exception when others then
  insert into t.results(name,ok,detail) values(name, sqlerrm ilike '%'||want||'%', sqlerrm);
end $$;
create function t.expect(name text, ok boolean, detail text default '') returns void language sql as $$ insert into t.results(name,ok,detail) values(name,ok,detail) $$;

insert into auth.users (id) values ('00000000-0000-7000-8000-00000000000a'),('00000000-0000-7000-8000-00000000000b');
select t.expect('สมัครแล้วระบบสร้างแถวผู้ใช้ โปรไฟล์ และค่าตั้งต้น (ปิดคลาวด์และ AI ไว้ก่อน)',
  (select count(*)=2 from public.users where id::text like '00000000-0000-7000-8000-%') and (select count(*)=2 from public.user_profiles where user_id::text like '00000000-0000-7000-8000-%')
  and (select count(*)=2 and bool_and(not cloud_sync_enabled and not ai_enabled and auto_sync_enabled and display='{}' and alert_rules='{}' and report_schedule='{}') from public.user_preferences where user_id::text like '00000000-0000-7000-8000-%'));
insert into public.devices(id,user_id,adapter,hardware_id_hash) values
 ('00000000-0000-7000-8000-0000000000d1','00000000-0000-7000-8000-00000000000a','veepoo_sdk','hashA'),
 ('00000000-0000-7000-8000-0000000000d2','00000000-0000-7000-8000-00000000000b','veepoo_sdk','hashB');

-- ระเบียนชีพจรปกติของผู้ใช้ A และ B
insert into public.heart_rate_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key)
values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d1','heart_rate',61,'bpm','2026-12-25 23:00+07','Asia/Bangkok','device','majdomo_loop','ble_sdk','k1'),
       (gen_random_uuid(),'00000000-0000-7000-8000-00000000000b','00000000-0000-7000-8000-0000000000d2','heart_rate',72,'bpm','2026-12-25 23:00+07','Asia/Bangkok','device','majdomo_loop','ble_sdk','k1');

-- 0 ระเบียนที่ถูกต้องของตารางที่เหลืออีก 11 ตารางต้องบันทึกได้
do $$
declare
  a uuid := '00000000-0000-7000-8000-00000000000a'; d uuid := '00000000-0000-7000-8000-0000000000d1';
  c text := 'id,user_id,device_id,data_type,unit,measured_at,measured_end_at,timezone,origin,source_platform,connection_method,dedupe_key,';
  v text; ts text := quote_literal('2026-12-25 23:00+07'); te text := quote_literal('2026-12-26 06:00+07');
begin
  v := format('gen_random_uuid(),%L,%L,', a, d);
  execute 'insert into public.hrv_records('||c||'method,value) values ('||v||'''hrv'',''ms'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p1'',''rmssd'',42)';
  execute 'insert into public.hrv_records('||c||'method,rr_ms) values ('||v||'''hrv'',''ms'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p1b'',''rr_series'',array[820,840,810])';
  execute 'insert into public.ecg_records('||c||'sample_rate_hz,duration_seconds,avg_hr_bpm,samples_uv) values ('||v||'''ecg'',''uV'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p2'',250,30,62,array[1,2,3])';
  execute 'insert into public.sleep_records('||c||'asleep_minutes) values ('||v||'''sleep_session'',''min'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p3'',400)';
  execute 'insert into public.activity_records('||c||'value) values ('||v||'''steps'',''count'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p4'',321)';
  execute 'insert into public.workout_records('||c||'sport,duration_seconds) values ('||v||'''workout'',''s'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p5'',''running'',1800)';
  execute 'insert into public.spo2_records('||c||'value) values ('||v||'''spo2'',''%'','||ts||','||te||',''Asia/Bangkok'',''device'',''majdomo_loop'',''ble_sdk'',''p6'',97)';
  execute 'insert into public.blood_pressure_records('||c||'systolic,diastolic,method) values ('||v||'''blood_pressure'',''mmHg'','||ts||','||te||',''Asia/Bangkok'',''manual'',''manual'',''manual'',''p7'',120,78,''cuff'')';
  execute 'insert into public.body_metrics('||c||'value) values ('||v||'''weight'',''kg'','||ts||','||te||',''Asia/Bangkok'',''manual'',''manual'',''manual'',''p8'',65.5)';
  execute 'insert into public.other_vital_records('||c||'value) values ('||v||'''respiratory_rate'',''brpm'','||ts||','||te||',''Asia/Bangkok'',''platform'',''apple_health'',''healthkit'',''p9'',14)';
  execute 'insert into public.recovery_records('||c||'value,formula_version,contributors,inputs_complete,derived_from) values ('||v||'''recovery_score'',''score'','||ts||','||te||',''Asia/Bangkok'',''computed'',''loop_health'',''internal'',''p10'',70,''v0'',''{}'',true,array[gen_random_uuid()])';
  execute 'insert into public.score_records('||c||'value,formula_version,contributors,inputs_complete,derived_from) values ('||v||'''sleep_score'',''score'','||ts||','||te||',''Asia/Bangkok'',''computed'',''loop_health'',''internal'',''p11'',85,''v0'',''{}'',false,array[gen_random_uuid()])';
  execute 'insert into public.score_records('||c||'value,formula_version,contributors,inputs_complete,derived_from) values ('||v||'''health_score'',''score'','||ts||','||te||',''Asia/Bangkok'',''computed'',''loop_health'',''internal'',''p12'',74,''v0'',''{}'',true,array[gen_random_uuid()])';
  execute 'insert into public.body_metrics('||c||'value,derived_from) values ('||v||'''lean_mass'',''kg'','||ts||','||te||',''Asia/Bangkok'',''computed'',''loop_health'',''internal'',''p13'',52.4,array[gen_random_uuid()])';
  execute 'insert into public.body_metrics('||c||'value,derived_from) values ('||v||'''fat_mass'',''kg'','||ts||','||te||',''Asia/Bangkok'',''computed'',''loop_health'',''internal'',''p14'',13.1,array[gen_random_uuid()])';
end $$;
select t.expect('ระเบียนที่ถูกต้องบันทึกได้ครบทุกตารางที่ทดสอบในขั้นนี้', (select
  (select count(*) from public.hrv_records)=2 and (select count(*) from public.ecg_records)=1 and (select count(*) from public.sleep_records)=1
  and (select count(*) from public.activity_records)=1 and (select count(*) from public.workout_records)=1 and (select count(*) from public.spo2_records)=1
  and (select count(*) from public.blood_pressure_records)=1 and (select count(*) from public.body_metrics)=3 and (select count(*) from public.score_records)=2
  and (select count(*) from public.other_vital_records)=1 and (select count(*) from public.recovery_records)=1));
insert into public.sleep_stage_segments(id,sleep_record_id,user_id,stage,started_at,ended_at)
  select gen_random_uuid(), id, user_id, 'deep', measured_at, measured_at + interval '40 min' from public.sleep_records;
select t.expect_error('ค่าที่คำนวณแต่ไม่บอกระเบียนต้นทางถูกปฏิเสธ', $q$insert into public.recovery_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,formula_version,contributors,inputs_complete) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','recovery_score',70,'score',now(),'Asia/Bangkok','computed','loop_health','internal','r9','v0','{}',true)$q$, 'computed_has_source');
select t.expect_error('ผูกระเบียนกับเครื่องของผู้ใช้อื่นไม่ได้', $q$insert into public.spo2_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d2','spo2',97,'%',now(),'Asia/Bangkok','device','majdomo_loop','ble_sdk','s2')$q$, 'foreign key');
select t.expect_error('ผูกช่วงการนอนกับระเบียนของผู้ใช้อื่นไม่ได้', $q$insert into public.sleep_stage_segments(id,sleep_record_id,user_id,stage,started_at,ended_at) select gen_random_uuid(), id, '00000000-0000-7000-8000-00000000000b', 'rem', measured_at+interval '1 hour', measured_at+interval '2 hours' from public.sleep_records$q$, 'foreign key');
select t.expect_error('ลบแถวอุปกรณ์ที่ยังมีประวัติไม่ได้', $q$delete from public.devices where id='00000000-0000-7000-8000-0000000000d1'$q$, 'foreign key');
select t.expect_error('Health Score จากข้อมูลไม่ครบถูกปฏิเสธ', $q$insert into public.score_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,formula_version,contributors,inputs_complete,derived_from) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','health_score',74,'score',now(),'Asia/Bangkok','computed','loop_health','internal','hs1','v0','{}',false,array[gen_random_uuid()])$q$, 'health_score_needs_all');
-- 1 กันซ้ำ
select t.expect_error('กุญแจซ้ำของผู้ใช้เดียวกันถูกปฏิเสธ', $q$insert into public.heart_rate_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d1','heart_rate',61,'bpm','2026-12-25 23:00+07','Asia/Bangkok','device','majdomo_loop','ble_sdk','k1')$q$, 'duplicate key');
-- 2 น้ำตาล
select t.expect_error('ค่าน้ำตาลจาก LOOP ถูกปฏิเสธ', $q$insert into public.blood_glucose_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,specimen) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d1','blood_glucose',95,'mg/dL',now(),'Asia/Bangkok','device','majdomo_loop','ble_sdk','g1','unknown')$q$, 'glucose_not_from_loop');
select t.expect_error('ค่าน้ำตาลที่ระบบคำนวณถูกปฏิเสธ', $q$insert into public.blood_glucose_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,specimen,derived_from) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','blood_glucose',95,'mg/dL',now(),'Asia/Bangkok','computed','loop_health','internal','g2','unknown',array[gen_random_uuid()])$q$, 'glucose_never_computed');
insert into public.blood_glucose_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,specimen) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','blood_glucose',95,'mg/dL',now(),'Asia/Bangkok','manual','manual','manual','g3','capillary_blood');
select t.expect('ค่าน้ำตาลที่ผู้ใช้กรอกเองบันทึกได้', (select count(*)=1 from public.blood_glucose_records));
-- 3 ECG
select t.expect_error('ECG ที่ระบบสร้างขึ้นถูกปฏิเสธ', $q$insert into public.ecg_records(id,user_id,data_type,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,sample_rate_hz,duration_seconds,derived_from) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','ecg','uV',now(),'Asia/Bangkok','computed','loop_health','internal','e1',250,30,array[gen_random_uuid()])$q$, 'ecg_only_from_real_sensor');
select t.expect_error('ข้อมูลจำลองถูกปฏิเสธ', $q$insert into public.spo2_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','spo2',97,'%',now(),'Asia/Bangkok','simulated','loop_health','internal','s1')$q$, 'no_simulated_in_production');
-- 4 HRV
select t.expect_error('HRV ที่ไม่ระบุวิธีถูกปฏิเสธ', $q$insert into public.hrv_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d1','hrv',45,'ms',now(),'Asia/Bangkok','device','majdomo_loop','ble_sdk','h1')$q$, 'method');
select t.expect_error('RR ดิบที่ไม่มีข้อมูล RR ถูกปฏิเสธ', $q$insert into public.hrv_records(id,user_id,device_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key,method) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','00000000-0000-7000-8000-0000000000d1','hrv',45,'ms',now(),'Asia/Bangkok','device','majdomo_loop','ble_sdk','h2','rr_series')$q$, 'hrv_shape');
-- 5 Strava
select t.expect_error('ข้อมูล Strava เข้าตารางสุขภาพไม่ได้', $q$insert into public.activity_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','distance',5000,'m',now(),'Asia/Bangkok','platform','strava','oauth_api','a1')$q$, 'strava_not_in_health_store');
select t.expect_error('แคช Strava เกิน 7 วันถูกปฏิเสธ', $q$insert into public.strava_activity_cache(user_id,strava_activity_id,payload,expires_at) values ('00000000-0000-7000-8000-00000000000a',1,'{}',now()+interval '8 days')$q$, 'cache_max_seven_days');
-- 6 สถานะความสามารถ
select t.expect_error('CONFIRMED ที่ไม่มีหลักฐานถูกปฏิเสธ', $q$insert into public.device_capabilities(device_id,user_id,capability,status) values ('00000000-0000-7000-8000-0000000000d1','00000000-0000-7000-8000-00000000000a','ecg','CONFIRMED')$q$, 'confirmed_needs_evidence');
-- 7 RLS
create function t.weight(id uuid, version int, kg numeric, deleted timestamptz default null, key text default 'w1') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', id, 'user_id', '00000000-0000-7000-8000-00000000000b', 'data_type', 'weight', 'value', kg, 'unit', 'kg',
    'measured_at', '2026-12-25T01:00:00Z', 'timezone', 'Asia/Bangkok', 'origin', 'manual', 'source_platform', 'manual', 'connection_method', 'manual',
    'source_version', version, 'dedupe_key', key, 'data_quality', 'unknown', 'validation_status', 'valid',
    'imported_at', '2026-12-25T01:00:00Z', 'created_at', '2026-12-25T01:00:00Z', 'updated_at', '2020-01-01T00:00:00Z', 'deleted_at', deleted));
$$;
grant usage on schema t to authenticated, anon; grant execute on all functions in schema t to authenticated, anon; grant insert, select on t.results to authenticated, anon; grant usage on sequence t.results_n_seq to authenticated, anon;
set role authenticated; set request.jwt.claim.sub='00000000-0000-7000-8000-00000000000a';
select t.expect('ผู้ใช้ A เห็นเฉพาะระเบียนของตน', (select count(*)=1 and bool_and(value=61) from public.heart_rate_records));
select t.expect_error('ผู้ใช้ A เขียนข้อมูลในนามผู้ใช้ B ไม่ได้', $q$insert into public.heart_rate_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000b','heart_rate',70,'bpm',now(),'Asia/Bangkok','manual','manual','manual','x1')$q$, 'row-level security');
select t.expect_error('แอปอ่าน token ไม่ได้', 'select * from private.oauth_tokens', 'permission denied');
insert into public.consents(id,user_id,purpose,policy_version,granted) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','cloud_sync','v1',true);
select t.expect_error('แก้ความยินยอมย้อนหลังไม่ได้', 'update public.consents set granted=false', 'permission denied');
do $$ declare a uuid:='00000000-0000-7000-8000-00000000000a'; c uuid:=gen_random_uuid(); begin
  insert into public.health_alerts(id,user_id,kind,rule,evidence,data_age_seconds) values (gen_random_uuid(),a,'low_battery','{}','{}',0);
  update public.health_alerts set read_at=now();
  insert into public.ai_reports(id,user_id,kind,period_start,period_end,content,evidence) values (gen_random_uuid(),a,'weekly','2026-12-20','2026-12-26','{}','{}');
  insert into public.health_insights(id,user_id,period_start,period_end,body,evidence,sample_size) values (gen_random_uuid(),a,'2026-12-20','2026-12-26','x','{}',7);
  insert into public.ai_conversations(id,user_id,title) values (c,a,'x');
  insert into public.ai_messages(id,conversation_id,user_id,role,content) values (gen_random_uuid(),c,a,'user','x'),(gen_random_uuid(),c,a,'assistant','y');
  insert into public.data_requests(id,user_id,kind,detail) values (gen_random_uuid(),a,'delete_type','{"types":["sleep"],"from":"2026-12-01"}');
  update public.user_preferences set display='{"theme":"dark"}', alert_rules='{"low_battery":{"on":true,"percent":20}}';
end $$;
select t.expect('แอปบันทึกการเตือน รายงาน บทวิเคราะห์ แชต และค่าที่ตั้งของตนได้', (select count(*)=1 and bool_and(read_at is not null) from public.health_alerts) and (select count(*)=1 from public.ai_reports) and (select count(*)=1 from public.health_insights) and (select count(*)=2 from public.ai_messages) and (select count(*)=1 from public.data_requests) and (select count(*)=1 and bool_and(display->>'theme'='dark') from public.user_preferences));
delete from public.ai_conversations;
select t.expect('ลบบทสนทนาแล้วข้อความในบทสนทนาหายด้วย', (select count(*)=0 from public.ai_messages));
select t.expect_error('เขียนการแจ้งเตือนในนามผู้ใช้ B ไม่ได้', $q$insert into public.health_alerts(id,user_id,kind,rule,evidence,data_age_seconds) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000b','low_battery','{}','{}',0)$q$, 'row-level security');
select t.expect_error('แอปเขียนแคช Strava เองไม่ได้', $q$insert into public.strava_activity_cache(user_id,strava_activity_id,payload) values ('00000000-0000-7000-8000-00000000000a',2,'{}')$q$, 'permission denied');
-- 8 รับระเบียนจากแอป (ผ่านสิทธิ์ผู้ใช้จริง)
delete from public.body_metrics;
select t.expect_error('ยังไม่ยินยอมส่งข้ามประเทศ เซิร์ฟเวอร์ไม่รับระเบียน', $q$select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e1', 1, 65))$q$, 'consent_required');
insert into public.consents(id,user_id,purpose,policy_version,granted) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','cross_border_transfer','v1',true);
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e1', 1, 65));
select t.expect('ระเบียนเป็นของผู้เรียกเสมอ แม้แอปจะใส่รหัสผู้ใช้อื่นมา และใช้เวลาของเซิร์ฟเวอร์',
  (select count(*)=1 and bool_and(user_id='00000000-0000-7000-8000-00000000000a' and updated_at=now()) from public.body_metrics));
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e2', 2, 64));
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e3', 1, 99));
select t.expect('รับเวอร์ชันใหม่และไม่รับเวอร์ชันเก่า', (select count(*)=1 and max(value)=64 and max(source_version)=2 from public.body_metrics));
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e1', 2, 64, now()));
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e4', 3, 64));
select t.expect('รายการที่ลบแล้วไม่กลับมาเมื่อเครื่องอื่นส่งค่าเดิม', (select count(*)=1 and bool_and(deleted_at is not null) from public.body_metrics));
select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e1', 2, 64));
select t.expect('ผู้ใช้เลิกทำการลบได้', (select count(*)=1 and bool_and(deleted_at is null) from public.body_metrics));
select t.expect_error('ส่งเข้าตารางอื่นผ่านฟังก์ชันรับระเบียนไม่ได้', $q$select public.save_records('consents', '[]')$q$, 'unknown_table');
select t.expect_error('แอปเขียน audit log เองไม่ได้', $q$select public.write_audit('app', 'x', null)$q$, 'permission denied');
select public.save_records('sleep_records', jsonb_build_array((t.weight('00000000-0000-7000-8000-0000000000f1', version, null, null, 'n1') -> 0) || jsonb_build_object(
  'data_type', 'sleep_session', 'unit', 'min', 'measured_end_at', '2026-12-25T07:00:00Z', 'has_stages', true, 'stages', jsonb_build_array(jsonb_build_object(
    'id', gen_random_uuid(), 'stage', stage, 'started_at', '2026-12-25T01:00:00Z', 'ended_at', '2026-12-25T02:00:00Z')))))
  from (values (1, 'light'), (2, 'deep')) as v (version, stage);
select t.expect('ช่วงการนอนถูกแทนที่ทั้งชุดเมื่อรับเวอร์ชันใหม่', (select count(*)=1 and max(g.stage)='deep' from public.sleep_stage_segments g join public.sleep_records r on r.id=g.sleep_record_id where r.dedupe_key='n1'));
insert into public.consents(id,user_id,purpose,policy_version,granted,recorded_at) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000a','cloud_sync','v1',false,now()+interval '1 second');
select t.expect_error('ถอนความยินยอมแล้วเซิร์ฟเวอร์หยุดรับทันที', $q$select public.save_records('body_metrics', t.weight('00000000-0000-7000-8000-0000000000e5', 1, 60, null, 'w2'))$q$, 'consent_required');
select public.erase_cloud_copy();
select t.expect('ลบสำเนาบนคลาวด์ได้โดยประวัติความยินยอมยังอยู่', (select count(*)=0 from public.body_metrics) and (select count(*)=0 from public.sleep_records)
  and (select count(*)=0 from public.devices) and (select count(*)=3 from public.consents));
reset role; reset request.jwt.claim.sub;
set role anon;
select t.expect_error('ผู้ที่ไม่ได้เข้าสู่ระบบอ่านไม่ได้', 'select * from public.heart_rate_records', 'permission denied');
reset role;
-- 8b เข้าสู่ระบบสองขั้น (ผู้ใช้ B)
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000b','totp','unverified',now(),now());
set role authenticated; set request.jwt.claim.sub='00000000-0000-7000-8000-00000000000b'; set request.jwt.claims='{"aal":"aal1"}';
select t.expect('ยังตั้งสองขั้นไม่เสร็จ ใช้งานได้ตามปกติ', (select count(*)=1 from public.heart_rate_records));
reset role; update auth.mfa_factors set status='verified'; set role authenticated;
select t.expect('เปิดสองขั้นแล้วแต่ยังไม่ผ่านขั้นที่สอง อ่านไม่ได้', (select count(*)=0 from public.heart_rate_records) and (select count(*)=0 from public.users));
select t.expect_error('เปิดสองขั้นแล้วแต่ยังไม่ผ่านขั้นที่สอง เขียนไม่ได้', $q$insert into public.heart_rate_records(id,user_id,data_type,value,unit,measured_at,timezone,origin,source_platform,connection_method,dedupe_key) values (gen_random_uuid(),'00000000-0000-7000-8000-00000000000b','heart_rate',70,'bpm',now(),'Asia/Bangkok','manual','manual','manual','m1')$q$, 'row-level security');
set request.jwt.claims='{"aal":"aal2"}';
select t.expect('ผ่านขั้นที่สองแล้วอ่านได้', (select count(*)=1 from public.heart_rate_records));
reset role; reset request.jwt.claim.sub; reset request.jwt.claims;
-- 9 ลบบัญชี
insert into private.audit_logs(actor,action,subject_user_id) values ('system','account_deleted','00000000-0000-7000-8000-00000000000a');
delete from auth.users where id='00000000-0000-7000-8000-00000000000a';
do $$ declare r record; n bigint; total bigint := 0; begin
  for r in select table_name from information_schema.columns where table_schema='public' and column_name='user_id' loop
    execute format('select count(*) from public.%I where user_id = %L', r.table_name, '00000000-0000-7000-8000-00000000000a') into n;
    total := total + n;
  end loop;
  insert into t.results(name,ok,detail) values ('ลบบัญชีแล้วไม่เหลือแถวของผู้ใช้ในตารางใดเลย', total = 0, total::text);
end $$;
select t.expect('ข้อมูลผู้ใช้ B ไม่ถูกกระทบ และ audit log ยังอยู่', (select count(*)=1 from public.heart_rate_records) and (select count(*)=1 from private.audit_logs where actor='system' and subject_user_id='00000000-0000-7000-8000-00000000000a'));
-- 10 ความครบถ้วนของโครงสร้าง
select t.expect('ทุกตารางใน public เปิด RLS', (select bool_and(relrowsecurity and relforcerowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r'));
select t.expect('ทุก foreign key มีดัชนีนำหน้า', not exists(
  select 1 from pg_constraint c where c.contype='f' and c.connamespace in ('public'::regnamespace,'private'::regnamespace)
   and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1] )),
  coalesce((select string_agg(c.conrelid::regclass||'.'||c.conname, ', ') from pg_constraint c where c.contype='f' and c.connamespace in ('public'::regnamespace,'private'::regnamespace) and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1])),''));

set local search_path = public, extensions;
select plan((select count(*)::int from t.results));
select ok(r.ok, r.name || case when r.ok then '' else ' (' || r.detail || ')' end) from t.results r order by n;
select * from finish();
rollback;

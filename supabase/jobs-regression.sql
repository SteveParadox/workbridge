-- Execute in a disposable Supabase project after workbridge.sql and jobs.sql.
-- All fixture writes are rolled back. No production data is needed.
begin;
do $$
declare
  op uuid := gen_random_uuid();
  edit_op uuid := gen_random_uuid();
  close_op uuid := gen_random_uuid();
  payload jsonb := '{"title":"Regression test vacancy","employer":"","location":"Port Harcourt","employment_type":"Full-time","salary":"","description":"Synthetic test role.","requirements":"","deadline":""}'::jsonb;
  saved record;
  applied uuid;
  details jsonb;
  bucket text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
begin
  if has_function_privilege('anon','public.workbridge_save_job(uuid,integer,uuid,jsonb,text)','execute') or
     has_function_privilege('authenticated','public.workbridge_submit_job(text,jsonb,text,text,text,text)','execute') then
    raise exception 'RPC privileges too broad';
  end if;
  select * into saved from public.workbridge_save_job(null,null,op,payload,'draft');
  if saved.id <> op or saved.version <> 1 then raise exception 'create failed'; end if;
  select * into saved from public.workbridge_save_job(null,null,op,payload,'draft');
  if saved.version <> 1 then raise exception 'retry created revision'; end if;
  begin
    perform public.workbridge_save_job(null,null,op,payload,'published');
    raise exception 'expected conflict';
  exception when raise_exception then
    if sqlerrm <> 'job_conflict' then raise; end if;
  end;
  details := jsonb_build_object('jobId',op::text,'jobVersion','1','position','Forged title','email','test@example.invalid');
  begin
    perform public.workbridge_submit_job('application',details,'test.pdf','application/pdf','dGVzdA==',bucket);
    raise exception 'draft accepted';
  exception when raise_exception then
    if sqlerrm <> 'job_unavailable' then raise; end if;
  end;
  select * into saved from public.workbridge_save_job(op,1,edit_op,payload,'published');
  if saved.version <> 2 then raise exception 'publish failed'; end if;
  select * into saved from public.workbridge_save_job(op,1,edit_op,payload,'published');
  if saved.version <> 2 then raise exception 'edit retry not idempotent'; end if;
  begin
    perform public.workbridge_submit_job('application',details,'test.pdf','application/pdf','dGVzdA==',bucket);
    raise exception 'stale application accepted';
  exception when raise_exception then
    if sqlerrm <> 'job_changed' then raise; end if;
  end;
  details := jsonb_set(details,'{jobVersion}','"2"'::jsonb);
  applied := public.workbridge_submit_job('application',details,'test.pdf','application/pdf','dGVzdA==',bucket);
  if not exists(select 1 from public.workbridge_submissions s where s.id=applied and s.details->>'position'='Regression test vacancy') then
    raise exception 'job title not canonical';
  end if;
  select * into saved from public.workbridge_save_job(op,2,close_op,payload,'closed');
  if saved.status <> 'closed' or saved.version <> 3 then raise exception 'close failed'; end if;
  begin
    perform public.workbridge_submit_job('application',details,'test.pdf','application/pdf','dGVzdA==',bucket);
    raise exception 'closed job accepted';
  exception when raise_exception then
    if sqlerrm <> 'job_unavailable' then raise; end if;
  end;
  begin
    perform public.workbridge_save_job(op,2,gen_random_uuid(),payload,'published');
    raise exception 'stale edit accepted';
  exception when raise_exception then
    if sqlerrm <> 'job_conflict' then raise; end if;
  end;
  begin
    perform public.workbridge_save_job(null,null,gen_random_uuid(),jsonb_set(payload,'{deadline}',to_jsonb(((clock_timestamp() at time zone 'Africa/Lagos')::date - 1)::text)),'published');
    raise exception 'expired job published';
  exception when raise_exception then
    if sqlerrm <> 'job_expired' then raise; end if;
  end;
end;
$$;
rollback;

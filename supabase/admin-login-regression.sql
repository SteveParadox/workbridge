-- Disposable database only. All fixture changes roll back.
begin;
truncate public.workbridge_login_guard;
do $$
declare
  a text := repeat('a',64);
  b text := repeat('b',64);
  r jsonb;
  first_attempt uuid;
  last_attempt uuid;
  i integer;
begin
  if has_function_privilege('anon','public.workbridge_login_reserve(text)','EXECUTE')
    or has_function_privilege('authenticated','public.workbridge_login_success(text,uuid)','EXECUTE')
    or has_table_privilege('anon','public.workbridge_login_guard','SELECT')
    or not has_function_privilege('service_role','public.workbridge_login_reserve(text)','EXECUTE')
    then raise exception 'incorrect grants'; end if;
  for i in 1..5 loop
    r := public.workbridge_login_reserve(a);
    if r->>'allowed' <> 'true' then raise exception 'early refusal'; end if;
    if i=1 then first_attempt := (r->>'attempt')::uuid; end if;
    last_attempt := (r->>'attempt')::uuid;
  end loop;
  if public.workbridge_login_reserve(a)->>'allowed' <> 'false' then raise exception 'lockout not enforced'; end if;
  if public.workbridge_login_success(a,first_attempt) then raise exception 'stale success reset lock'; end if;
  if public.workbridge_login_reserve(b)->>'allowed' <> 'true' then raise exception 'unrelated client locked'; end if;
  if not public.workbridge_login_success(a,last_attempt) then raise exception 'success reset failed'; end if;
  for i in 6..10 loop
    r := public.workbridge_login_reserve(a);
    if r->>'allowed' <> 'true' then raise exception 'early rate refusal'; end if;
    perform public.workbridge_login_success(a,(r->>'attempt')::uuid);
  end loop;
  if public.workbridge_login_reserve(a)->>'allowed' <> 'false' then raise exception 'success bypassed rate cap'; end if;
  update public.workbridge_login_guard set rate_events=array_fill(clock_timestamp()-interval '11 minutes',array[10]), rate_start=clock_timestamp()-interval '11 minutes',
    locked_until=clock_timestamp()-interval '1 second',failures=5 where bucket=a;
  if public.workbridge_login_reserve(a)->>'allowed' <> 'true' then raise exception 'expired lock not released'; end if;
  -- A 10-minute window is rolling, not aligned to the oldest event.
  update public.workbridge_login_guard set rate_events=array[clock_timestamp()-interval '11 minutes'] ||
    array_fill(clock_timestamp()-interval '9 minutes',array[9]), hits=10,
    failure_events=array[]::timestamptz[], failures=0, locked_until=null where bucket=a;
  r := public.workbridge_login_reserve(a);
  if r->>'allowed' <> 'true' then raise exception 'one expired event did not free capacity'; end if;
  perform public.workbridge_login_success(a,(r->>'attempt')::uuid);
  if public.workbridge_login_reserve(a)->>'allowed' <> 'false' then raise exception 'rolling window reset too many events'; end if;
  -- Denials cannot extend the existing lock, and failure windows roll.
  update public.workbridge_login_guard set rate_events=array[]::timestamptz[],hits=0,
    failure_events=array[clock_timestamp()-interval '16 minutes'] ||
      array_fill(clock_timestamp()-interval '14 minutes',array[4]),failures=5,locked_until=null where bucket=b;
  r := public.workbridge_login_reserve(b);
  if r->>'allowed' <> 'true' then raise exception 'expired failure not pruned'; end if;
  if public.workbridge_login_reserve(b)->>'allowed' <> 'false' then raise exception 'rolling failure limit bypass'; end if;
  update public.workbridge_login_guard set hits=60,rate_events=array_fill(clock_timestamp(),array[60]) where bucket='global';
  if public.workbridge_login_reserve(repeat('c',64))->>'allowed' <> 'false' then raise exception 'global limit bypass'; end if;
  if exists(select 1 from public.workbridge_login_guard where bucket=repeat('c',64)) then raise exception 'blocked global request allocated state'; end if;
end;
$$;
rollback;

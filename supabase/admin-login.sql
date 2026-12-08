-- Apply before deploying the admin login protection. Safe to rerun.
begin;
create table if not exists public.workbridge_login_guard (
  bucket text primary key check (bucket = 'global' or bucket ~ '^[0-9a-f]{64}$'),
  rate_start timestamptz not null,
  hits integer not null default 0 check (hits between 0 and 60),
  failure_start timestamptz not null,
  failures integer not null default 0 check (failures between 0 and 5),
  locked_until timestamptz,
  last_attempt uuid,
  touched_at timestamptz not null
);
alter table public.workbridge_login_guard enable row level security;
revoke all on public.workbridge_login_guard from public, anon, authenticated;
grant select, insert, update, delete on public.workbridge_login_guard to service_role;
create index if not exists workbridge_login_guard_touched on public.workbridge_login_guard(touched_at);

-- Reserve before contacting Auth. Pending attempts count conservatively as
-- unsuccessful until a verified administrator login completes. Global row
-- first, then client row: all concurrent reservations serialize.
create or replace function public.workbridge_login_reserve(p_bucket text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  g public.workbridge_login_guard%rowtype;
  c public.workbridge_login_guard%rowtype;
  t timestamptz;
  attempt uuid;
  retry integer;
begin
  if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' then raise exception 'invalid_bucket'; end if;
  t := clock_timestamp();
  insert into public.workbridge_login_guard(bucket,rate_start,failure_start,touched_at)
    values('global',t,t,t) on conflict (bucket) do nothing;
  select * into g from public.workbridge_login_guard where bucket='global' for update;
  t := clock_timestamp();
  if g.rate_start + interval '10 minutes' <= t then
    g.rate_start := t; g.hits := 0;
  end if;
  if g.hits >= 60 then
    retry := greatest(1,ceil(extract(epoch from g.rate_start + interval '10 minutes' - t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  -- Cleanup is bounded and only runs when there is global capacity.
  delete from public.workbridge_login_guard where bucket in (
    select bucket from public.workbridge_login_guard
    where bucket <> 'global' and touched_at < t - interval '24 hours'
      and (locked_until is null or locked_until <= t)
    order by touched_at limit 100
  );
  insert into public.workbridge_login_guard(bucket,rate_start,failure_start,touched_at)
    values(p_bucket,t,t,t) on conflict (bucket) do nothing;
  select * into c from public.workbridge_login_guard where bucket=p_bucket for update;
  t := clock_timestamp();
  if c.locked_until > t then
    retry := greatest(1,ceil(extract(epoch from c.locked_until - t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  if c.locked_until is not null or c.failure_start + interval '15 minutes' <= t then
    c.failure_start := t; c.failures := 0; c.locked_until := null;
  end if;
  if c.rate_start + interval '10 minutes' <= t then
    c.rate_start := t; c.hits := 0;
  end if;
  if c.hits >= 10 then
    retry := greatest(1,ceil(extract(epoch from c.rate_start + interval '10 minutes' - t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  attempt := gen_random_uuid();
  c.failures := c.failures + 1;
  if c.failures >= 5 then c.locked_until := t + interval '15 minutes'; end if;
  update public.workbridge_login_guard set rate_start=g.rate_start,hits=g.hits+1,touched_at=t where bucket='global';
  update public.workbridge_login_guard set rate_start=c.rate_start,hits=c.hits+1,
    failure_start=c.failure_start,failures=c.failures,locked_until=c.locked_until,
    last_attempt=attempt,touched_at=t where bucket=p_bucket;
  return jsonb_build_object('allowed',true,'attempt',attempt);
end;
$$;

-- Only a successful, independently verified admin login calls this.
-- A stale success cannot erase newer attempts. All-attempt quotas remain.
create or replace function public.workbridge_login_success(p_bucket text,p_attempt uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' or p_attempt is null then raise exception 'invalid_attempt'; end if;
  update public.workbridge_login_guard set failures=0,locked_until=null,
    failure_start=clock_timestamp(),last_attempt=null,touched_at=clock_timestamp()
    where bucket=p_bucket and last_attempt=p_attempt;
  return found;
end;
$$;
revoke all on function public.workbridge_login_reserve(text) from public, anon, authenticated;
revoke all on function public.workbridge_login_success(text,uuid) from public, anon, authenticated;
grant execute on function public.workbridge_login_reserve(text) to service_role;
grant execute on function public.workbridge_login_success(text,uuid) to service_role;
commit;
notify pgrst,'reload schema';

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

-- Add bounded rolling histories; preserve active counters from the earlier
-- PR version if the migration was already applied. Old counters have only
-- a start time, so conservatively treat active entries as recent.
alter table public.workbridge_login_guard add column if not exists rate_events timestamptz[];
alter table public.workbridge_login_guard add column if not exists failure_events timestamptz[];
update public.workbridge_login_guard set rate_events = case
  when rate_start > clock_timestamp()-interval '10 minutes' then array_fill(clock_timestamp(),array[hits])
  else array[]::timestamptz[] end
where rate_events is null;
update public.workbridge_login_guard set failure_events = case
  when locked_until > clock_timestamp() or failure_start > clock_timestamp()-interval '15 minutes'
  then array_fill(clock_timestamp(),array[failures]) else array[]::timestamptz[] end
where failure_events is null;
alter table public.workbridge_login_guard alter column rate_events set default array[]::timestamptz[];
alter table public.workbridge_login_guard alter column rate_events set not null;
alter table public.workbridge_login_guard alter column failure_events set default array[]::timestamptz[];
alter table public.workbridge_login_guard alter column failure_events set not null;

-- Reserve before contacting Auth. Global row first, then client row.
-- Exact rolling windows eliminate double bursts around fixed boundaries.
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
  select coalesce(array_agg(e order by e),array[]::timestamptz[]) into g.rate_events
    from unnest(g.rate_events) as u(e) where e > t-interval '10 minutes';
  if cardinality(g.rate_events) >= 60 then
    retry := greatest(1,ceil(extract(epoch from g.rate_events[1]+interval '10 minutes'-t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  -- Never wait for an unrelated completion merely to prune old records.
  delete from public.workbridge_login_guard where bucket in (
    select bucket from public.workbridge_login_guard
    where bucket <> 'global' and bucket <> p_bucket and touched_at < t - interval '24 hours'
      and (locked_until is null or locked_until <= t)
    order by touched_at limit 100 for update skip locked
  );
  insert into public.workbridge_login_guard(bucket,rate_start,failure_start,touched_at)
    values(p_bucket,t,t,t) on conflict (bucket) do nothing;
  select * into c from public.workbridge_login_guard where bucket=p_bucket for update;
  t := clock_timestamp();
  -- Refresh the clock after both row locks have been acquired.
  select coalesce(array_agg(e order by e),array[]::timestamptz[]) into g.rate_events
    from unnest(g.rate_events) as u(e) where e > t-interval '10 minutes';
  select coalesce(array_agg(e order by e),array[]::timestamptz[]) into c.rate_events
    from unnest(c.rate_events) as u(e) where e > t-interval '10 minutes';
  if c.locked_until > t then
    retry := greatest(1,ceil(extract(epoch from c.locked_until-t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  if c.locked_until is not null then
    c.failure_events := array[]::timestamptz[]; c.locked_until := null;
  else
    select coalesce(array_agg(e order by e),array[]::timestamptz[]) into c.failure_events
      from unnest(c.failure_events) as u(e) where e > t-interval '15 minutes';
  end if;
  if cardinality(c.rate_events) >= 10 then
    retry := greatest(1,ceil(extract(epoch from c.rate_events[1]+interval '10 minutes'-t))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry);
  end if;
  -- Guard inconsistent old rows or backwards clock movement conservatively.
  if cardinality(g.rate_events) >= 60 or cardinality(c.failure_events) >= 5 then
    return jsonb_build_object('allowed',false,'retry_after',900);
  end if;
  attempt := gen_random_uuid();
  g.rate_events := array_append(g.rate_events,t);
  c.rate_events := array_append(c.rate_events,t);
  c.failure_events := array_append(c.failure_events,t);
  if cardinality(c.failure_events) >= 5 then c.locked_until := t+interval '15 minutes'; end if;
  update public.workbridge_login_guard set rate_events=g.rate_events,
    rate_start=g.rate_events[1],hits=cardinality(g.rate_events),touched_at=t where bucket='global';
  update public.workbridge_login_guard set rate_events=c.rate_events,
    rate_start=c.rate_events[1],hits=cardinality(c.rate_events),
    failure_events=c.failure_events,failure_start=c.failure_events[1],
    failures=cardinality(c.failure_events),locked_until=c.locked_until,
    last_attempt=attempt,touched_at=t where bucket=p_bucket;
  return jsonb_build_object('allowed',true,'attempt',attempt);
end;
$$;

-- A stale success cannot erase later reservations, and no success resets
-- the independent all-attempt rolling quotas.
create or replace function public.workbridge_login_success(p_bucket text,p_attempt uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' or p_attempt is null then raise exception 'invalid_attempt'; end if;
  update public.workbridge_login_guard set failures=0,locked_until=null,
    failure_events=array[]::timestamptz[],failure_start=clock_timestamp(),
    last_attempt=null,touched_at=clock_timestamp()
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
